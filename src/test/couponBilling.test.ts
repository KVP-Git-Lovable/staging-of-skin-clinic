import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildCouponLines, couponLinesPayload, discountsByKey, quoteSignature, sameAmount, seedDiscountsFromLines, sumDiscounts,
} from "../lib/couponBilling";

const OTHERS = "__others__";
const services = [
  { name: "HYDRAFACIAL", price: 3500, service_id: "h" },
  { name: "", price: 0 },
  { name: "BOTOX", price: "2400", service_id: "b" },
  { name: "Custom thing", price: 500, service_id: OTHERS },
  { name: "Free item", price: 0, service_id: "f" },
];
const products = [{ product_id: "p1", quantity: 2, unit_price: 100 }, { product_id: "", quantity: 1, unit_price: 50 }];

describe("what a coupon is judged on", () => {
  const lines = buildCouponLines(services, products, OTHERS);
  it("takes the same lines the summary shows, keyed by their position on the form", () => {
    expect(lines.map((l) => l.key)).toEqual(["s-0", "s-2", "s-3", "p-0"]);
    expect(lines.map((l) => l.price * l.qty)).toEqual([3500, 2400, 500, 200]);
  });
  it("does not treat a typed-in 'Others' service as a catalogue service", () => {
    expect(lines.find((l) => l.key === "s-3")?.service_id).toBeNull();
    expect(lines.find((l) => l.key === "s-0")?.service_id).toBe("h");
  });
  it("sends the database only what it needs", () => {
    expect(couponLinesPayload(lines)[3]).toEqual({ kind: "product", price: 100, qty: 2, service_id: null });
  });
});

describe("putting the answer back onto the bill", () => {
  const lines = buildCouponLines(services, products, OTHERS);
  it("maps each discount to the row it belongs to", () => {
    const d = discountsByKey(lines, [{ line: 0, discount: 350 }, { line: 1, discount: 240 }, { line: 3, discount: 0 }]);
    expect(d).toEqual({ "s-0": 350, "s-2": 240 });
    expect(sumDiscounts(d)).toBe(590);
  });
  it("ignores a discount for a line that is no longer there", () => {
    expect(discountsByKey(lines, [{ line: 9, discount: 5 }])).toEqual({});
  });
  it("asks again when anything that could change the answer changes", () => {
    const a = quoteSignature("BDAY10", "pat", "One-time", lines);
    expect(quoteSignature("BDAY10", "pat", "One-time", lines)).toBe(a);
    expect(quoteSignature("BDAY10", "other", "One-time", lines)).not.toBe(a);
    expect(quoteSignature("BDAY10", "pat", "Recurring", lines)).not.toBe(a);
    expect(quoteSignature("BDAY10", "pat", "One-time", buildCouponLines([{ ...services[0], price: 3600 }], [], OTHERS))).not.toBe(a);
  });
  it("compares money to the paisa", () => {
    expect(sameAmount(590, 590.004)).toBe(true);
    expect(sameAmount(590, 590.01)).toBe(false);
  });
});

describe("an invoice that was saved with a coupon", () => {
  it("gets its per-line discounts back under the keys the summary uses", () => {
    const stored = [
      { kind: "service", name: "HYDRAFACIAL", price: 3500, discount: 350 },
      { kind: "service", name: "BOTOX", price: 2400 },
      { kind: "product", name: "Serum", price: 100, qty: 2, discount: 20 },
    ];
    expect(seedDiscountsFromLines(stored)).toEqual({ "s-0": 350, "p-0": 20 });
    expect(seedDiscountsFromLines(null)).toEqual({});
    expect(seedDiscountsFromLines([{ kind: "service", name: "  ", discount: 5 }, { kind: "service", name: "X", discount: 7 }])).toEqual({ "s-0": 7 });
  });
});

describe("wired into the billing screen", () => {
  const src = readFileSync("src/pages/Billing.tsx", "utf8");
  it("charges GST on the price after the coupon, line by line", () => {
    expect(src).toContain("const amount = gross - discount;");
    expect(src).toContain("const t = getServiceLineTax(s.name, amount, s.hsn);");
    expect(src).toContain("aggregateLineTax(serviceInputs, pharmaItems, 1, couponDiscounts)");
    expect(src).toContain("const grandTotal = combinedSubtotal - discountTotal + t.tax_amount;");
  });
  it("records the use before the invoice is saved, and gives it back if the save fails", () => {
    expect(src.indexOf('rpc("coupon_redeem"')).toBeLessThan(src.indexOf("...(coupon ? { id: newInvoiceId"));
    expect(src).toContain("if (coupon) await releaseCoupon();");
    expect(src).toContain("coupon_id: coupon.coupon_id, coupon_code: coupon.code, discount_amount: discountTotal");
  });
  it("is for one-time bills only, and refuses to reprice a bill that used one", () => {
    expect(src).toContain('if (coupon && paymentType !== "One-time") throw');
    expect(src).toContain("This invoice used a coupon, so its prices and items cannot be changed.");
  });
});
