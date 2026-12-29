import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { codeShownStatus, codesToCsv, draftToRow, emptyDraft, generationSummary, parsePhones } from "../lib/coupons";
import { VARIABLE_GROUPS } from "../lib/comms/templateVariables";

describe("pasting phone numbers", () => {
  it("accepts any layout and keeps the last ten digits once", () => {
    expect(parsePhones("9876543210, +91 98765 43211\n098765-43210;9876543210")).toEqual(["9876543210", "9876543211"]);
  });
  it("ignores things that are not numbers", () => {
    expect(parsePhones("hello, 12345, ")).toEqual([]);
  });
});

describe("the status of one personal code", () => {
  const campaign = { valid_from: null, valid_to: null };
  const code = { status: "active" as const, valid_from: "2026-12-03", valid_to: "2027-01-03" };
  it("is Ready inside its own dates, whatever the campaign says", () => {
    expect(codeShownStatus(code, false, "2026-12-30", { valid_from: null, valid_to: "2026-12-01" })).toBe("Ready");
    expect(codeShownStatus(code, false, "2027-01-03", campaign)).toBe("Ready");
  });
  it("shows Not started, Expired, Used and Cancelled", () => {
    expect(codeShownStatus(code, false, "2026-12-02", campaign)).toBe("Not started");
    expect(codeShownStatus(code, false, "2027-01-04", campaign)).toBe("Expired");
    expect(codeShownStatus(code, true, "2026-12-30", campaign)).toBe("Used");
    expect(codeShownStatus({ ...code, status: "revoked" }, true, "2026-12-30", campaign)).toBe("Cancelled");
  });
  it("falls back to the campaign's dates when the code has none", () => {
    const open = { status: "active" as const, valid_from: null, valid_to: null };
    expect(codeShownStatus(open, false, "2026-12-30", { valid_from: null, valid_to: "2026-12-29" })).toBe("Expired");
    expect(codeShownStatus(open, false, "2026-12-30", campaign)).toBe("Ready");
  });
});

describe("the list handed to whoever sends the messages", () => {
  it("is a CSV with quoted names that contain commas", () => {
    const csv = codesToCsv([
      { code: "BDAY-ABC234", patient: "Rao, Meera", phone: "9876543210", valid_from: "2026-12-03", valid_to: "2027-01-03", status: "Ready" },
      { code: "BDAY-XYZ789", patient: "Asha", phone: "", valid_from: null, valid_to: null, status: "Used" },
    ]);
    expect(csv.split("\n")).toEqual([
      "Code,Patient,Phone,Valid from,Valid until,Status",
      'BDAY-ABC234,"Rao, Meera",9876543210,2026-12-03,2027-01-03,Ready',
      "BDAY-XYZ789,Asha,,,,Used",
    ]);
  });
  it("says in one sentence what a check or a run did", () => {
    expect(generationSummary({ ok: true, dry_run: true, matched: 40, eligible: 33, skipped_no_phone: 2, skipped_no_date_of_birth: 4, skipped_already_has_code: 1 }))
      .toBe("33 of 40 matching patients would get a code. Left out: 2 without a phone number, 4 without a date of birth, 1 who already have a code.");
    expect(generationSummary({ ok: true, dry_run: false, matched: 5, created: 5 })).toBe("Made 5 codes for 5 matching patients.");
    expect(generationSummary({ ok: false, message: "Choose a month." })).toBe("Choose a month.");
  });
});

describe("a personal-code campaign", () => {
  it("saves as personal and drops the per-patient limit", () => {
    const row = draftToRow({ ...emptyDraft(), code: "bday", name: "Birthday", discount_value: "10", code_mode: "personal", max_uses_per_patient: "3" }, "active");
    expect(row.code_mode).toBe("personal");
    expect(row.max_uses_per_patient).toBeNull();
  });
  it("is shared by default", () => expect(emptyDraft().code_mode).toBe("shared"));
});

describe("how it is wired", () => {
  const sql = readFileSync("supabase/migrations/20261230120000_coupon_personal_codes.sql", "utf8");
  it("lets a personal code be in use on one live invoice only, and checks ownership before dates", () => {
    expect(sql).toContain("create unique index if not exists coupon_redemptions_code_live_key");
    expect(sql.indexOf("'code_other_patient'")).toBeLessThan(sql.indexOf("'not_started'"));
    expect(sql).toContain("'personal_code_required'");
  });
  it("makes codes only for admins, with a count first, and never beyond 5,000 at a time", () => {
    expect(sql).toContain("if not public.is_admin_user() then");
    expect(sql).toContain("p_dry_run boolean default false");
    expect(sql).toContain("v_cap constant int := 5000;");
  });
  it("hands journeys the code, and sends nothing when a patient has none", () => {
    expect(VARIABLE_GROUPS.flatMap((g) => g.variables).map((v) => v.name)).toEqual(expect.arrayContaining(["coupon_code", "coupon_valid_until"]));
    const fn = readFileSync("supabase/functions/comms-process-journeys/index.ts", "utf8");
    expect(fn).toContain('rpc("coupon_code_for_patient"');
    expect(fn).toContain("This patient has no personal coupon code that can still be used");
    const send = readFileSync("supabase/functions/_shared/comms-whatsapp-send.ts", "utf8");
    expect(send).toContain('case "coupon_code":');
  });
  it("passes the personal code id when the bill is saved", () => {
    expect(readFileSync("src/pages/Billing.tsx", "utf8")).toContain("p_code_id: coupon.code_id ?? null");
  });
});
