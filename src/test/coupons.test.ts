import { describe, expect, it } from "vitest";
import {
  appliesSummary, discountSummary, draftRules, draftToRow, duplicateDraft, emptyDraft, generateCode, normalizeCode,
  shownStatus, usageSummary, validateDraft, validitySummary, type Coupon, type CouponDraft,
} from "../lib/coupons";

const ok = (patch: Partial<CouponDraft> = {}): CouponDraft => ({ ...emptyDraft(), code: "BDAY10", name: "Birthday 10", discount_value: "10", ...patch });

describe("validating the coupon form", () => {
  it("accepts a plain percentage coupon", () => expect(validateDraft(ok())).toEqual({}));
  it("needs a code, a name and a discount", () => {
    const e = validateDraft(emptyDraft());
    expect(Object.keys(e).sort()).toEqual(["code", "discount_value", "name"]);
  });
  it("normalises and checks the code", () => {
    expect(normalizeCode("  bday 10 ")).toBe("BDAY10");
    expect(validateDraft(ok({ code: "ab" })).code).toBeTruthy();
    expect(validateDraft(ok({ code: "bad code!" })).code).toBeTruthy();
    expect(validateDraft(ok({ code: "new-year_25" }))).toEqual({});
  });
  it("keeps a percentage between 0 and 100 and a cap above zero", () => {
    expect(validateDraft(ok({ discount_value: "101" })).discount_value).toBeTruthy();
    expect(validateDraft(ok({ discount_value: "0" })).discount_value).toBeTruthy();
    expect(validateDraft(ok({ discount_type: "fixed", discount_value: "500" }))).toEqual({});
    expect(validateDraft(ok({ max_discount: "0" })).max_discount).toBeTruthy();
    expect(validateDraft(ok({ max_discount: "400" }))).toEqual({});
  });
  it("needs something chosen when the coupon covers selected items or listed patients", () => {
    expect(validateDraft(ok({ applies_to: "selected" })).applies_to).toBeTruthy();
    expect(validateDraft(ok({ applies_to: "selected", categories: ["General"] }))).toEqual({});
    expect(validateDraft(ok({ patient_scope: "listed" })).patient_scope).toBeTruthy();
  });
  it("checks dates and limits", () => {
    expect(validateDraft(ok({ valid_from: "2026-12-10", valid_to: "2026-12-01" })).valid_to).toBeTruthy();
    expect(validateDraft(ok({ valid_from: "2026-12-03", valid_to: "2026-12-03" }))).toEqual({});
    expect(validateDraft(ok({ max_total_uses: "0" })).max_total_uses).toBeTruthy();
    expect(validateDraft(ok({ max_total_uses: "2.5" })).max_total_uses).toBeTruthy();
    expect(validateDraft(ok({ max_uses_per_patient: "1", max_total_uses: "100" }))).toEqual({});
  });
});

describe("what is saved and previewed", () => {
  it("writes empty optional fields as nothing, and drops settings that do not apply", () => {
    const row = draftToRow(ok({ discount_type: "fixed", max_discount: "300", applies_to: "all", service_ids: ["x"], categories: ["y"], patient_ids: ["p"] }), "draft");
    expect(row).toMatchObject({ code: "BDAY10", discount_type: "fixed", max_discount: null, service_ids: [], categories: [], patient_ids: [], valid_from: null, max_total_uses: null, min_bill_amount: 0, status: "draft" });
  });
  it("keeps the product switch only for all-services coupons", () => {
    expect(draftToRow(ok({ include_products: true }), "active").include_products).toBe(true);
    expect(draftToRow(ok({ applies_to: "selected", service_ids: ["s"], include_products: true }), "active").include_products).toBe(false);
  });
  it("hands the database the rules it expects for the preview", () => {
    expect(draftRules(ok({ max_discount: "400", min_bill_amount: "1000" }))).toEqual({
      discount_type: "percent", discount_value: 10, max_discount: 400, min_bill_amount: 1000,
      applies_to: "all", service_ids: [], categories: [], include_products: false,
    });
  });
  it("duplicates the rules but asks for a new code", () => {
    const c = { ...ok(), } as unknown as CouponDraft;
    const coupon = { id: "1", code: "OLD", name: "Old", description: null, discount_type: "percent", discount_value: 10, max_discount: null, min_bill_amount: 0, applies_to: "all", service_ids: [], categories: [], include_products: false, payment_types: [], patient_scope: "anyone", patient_ids: [], valid_from: null, valid_to: null, max_total_uses: null, max_uses_per_patient: null, status: "active", campaign: null, created_at: "", updated_at: "" } as Coupon;
    const dup = duplicateDraft(coupon);
    expect(dup.code).toBe("");
    expect(dup.name).toBe("Old (copy)");
    expect(dup.discount_value).toBe("10");
    expect(c).toBeTruthy();
  });
  it("generates readable codes", () => {
    const code = generateCode("bday", () => 0.5);
    expect(code).toMatch(/^BDAY-[A-Z2-9]{6}$/);
    expect(code.slice(5)).not.toMatch(/[01OI]/);
    expect(validateDraft(ok({ code }))).toEqual({});
  });
});

describe("what staff see", () => {
  const base = { status: "active" as const, valid_from: null, valid_to: null, max_total_uses: null };
  it("works out the status", () => {
    expect(shownStatus({ ...base, status: "draft" }, "2026-12-30", 0)).toBe("Draft");
    expect(shownStatus({ ...base, status: "inactive" }, "2026-12-30", 0)).toBe("Inactive");
    expect(shownStatus({ ...base, valid_from: "2026-12-31" }, "2026-12-30", 0)).toBe("Scheduled");
    expect(shownStatus({ ...base, valid_to: "2026-12-29" }, "2026-12-30", 0)).toBe("Expired");
    expect(shownStatus({ ...base, valid_to: "2026-12-30" }, "2026-12-30", 0)).toBe("Active");
    expect(shownStatus({ ...base, max_total_uses: 3 }, "2026-12-30", 3)).toBe("Used up");
    expect(shownStatus({ ...base, max_total_uses: 3 }, "2026-12-30", 2)).toBe("Active");
  });
  it("describes discounts, dates, usage and scope", () => {
    expect(discountSummary({ discount_type: "percent", discount_value: 10, max_discount: null })).toBe("10% off");
    expect(discountSummary({ discount_type: "percent", discount_value: 10, max_discount: 500 })).toBe("10% off, up to ₹500");
    expect(discountSummary({ discount_type: "fixed", discount_value: 1500, max_discount: null })).toBe("₹1,500 off");
    expect(validitySummary({ valid_from: "2026-12-03", valid_to: "2027-01-03" })).toBe("3 Dec 2026 to 3 Jan 2027");
    expect(validitySummary({ valid_from: null, valid_to: null })).toBe("No dates");
    expect(usageSummary(2, 10)).toBe("2 of 10 used");
    expect(usageSummary(2, null)).toBe("2 used");
    const names = new Map([["a", "HYDRAFACIAL"], ["b", "BOTOX"], ["c", "PEEL A"]]);
    expect(appliesSummary({ applies_to: "all", service_ids: [], categories: [], include_products: false })).toBe("All services");
    expect(appliesSummary({ applies_to: "selected", service_ids: ["a"], categories: [], include_products: false }, names)).toBe("HYDRAFACIAL");
    expect(appliesSummary({ applies_to: "selected", service_ids: ["a", "b", "c"], categories: [], include_products: false }, names)).toBe("HYDRAFACIAL, BOTOX +1 more");
  });
});
