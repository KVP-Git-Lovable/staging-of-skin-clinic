/**
 * Coupons on the billing screen.
 *
 * The database decides whether a code is valid and what it is worth (public.coupon_quote). This file only
 * shapes what the bill sends it and puts the answer back onto the bill's lines. A line is named by the
 * same key the invoice summary uses ("s-<index>" for a service, "p-<index>" for a product) so a discount
 * lands on the row it belongs to.
 */

export type CouponLine = { key: string; kind: "service" | "product"; price: number; qty: number; service_id: string | null };

export type AppliedCoupon = {
  coupon_id: string;
  /** Set when the code typed was a patient's personal code. */
  code_id?: string | null;
  code: string;
  name: string;
  discount_amount: number;
  eligible_subtotal: number;
  /** `line` is the 0-based position in the lines that were sent. */
  line_discounts: { line: number; discount: number }[];
};

type ServiceInput = { name: string; price: number | string; service_id?: string };
type ProductInput = { product_id: string; quantity: number; unit_price: number };

/**
 * The lines a coupon is judged on: every service with a name and a price, every product with an id and an
 * amount. Same rule as the invoice summary, so a row on screen is a line in the quote.
 */
export function buildCouponLines(services: ServiceInput[], products: ProductInput[], othersValue: string): CouponLine[] {
  const out: CouponLine[] = [];
  services.forEach((s, i) => {
    const price = Number(s.price) || 0;
    if (!String(s.name || "").trim() || !price) return;
    out.push({ key: `s-${i}`, kind: "service", price, qty: 1, service_id: s.service_id && s.service_id !== othersValue ? s.service_id : null });
  });
  products.forEach((p, i) => {
    if (!p.product_id || !(p.quantity * p.unit_price)) return;
    out.push({ key: `p-${i}`, kind: "product", price: Number(p.unit_price) || 0, qty: Number(p.quantity) || 1, service_id: null });
  });
  return out;
}

/** What is sent to the database: no keys, just what it needs. */
export const couponLinesPayload = (lines: CouponLine[]) =>
  lines.map((l) => ({ kind: l.kind, price: l.price, qty: l.qty, service_id: l.service_id }));

/** The discount on each row, by the row's key. */
export function discountsByKey(lines: CouponLine[], lineDiscounts: { line: number; discount: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of lineDiscounts) {
    const key = lines[d.line]?.key;
    if (key && Number(d.discount) > 0) out[key] = (out[key] ?? 0) + Number(d.discount);
  }
  return out;
}

/** Changes whenever the answer could: the code, the patient, the payment type or any priced line. */
export const quoteSignature = (code: string, patientId: string, paymentType: string, lines: CouponLine[]): string =>
  JSON.stringify([code, patientId, paymentType, lines.map((l) => [l.key, l.kind, l.price, l.qty, l.service_id])]);

/** A saved invoice's per-line discounts, keyed the way the summary keys its rows (services, then products). */
export function seedDiscountsFromLines(lineItems: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(lineItems)) return out;
  let s = 0, p = 0;
  for (const raw of lineItems as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object") continue;
    const isProduct = raw.kind === "product";
    if (!isProduct && !String(raw.name ?? "").trim()) continue; // the edit form drops unnamed services too
    const key = isProduct ? `p-${p++}` : `s-${s++}`;
    const d = Number(raw.discount);
    if (d > 0) out[key] = d;
  }
  return out;
}

export const sumDiscounts = (d: Record<string, number>): number =>
  Math.round(Object.values(d).reduce((a, b) => a + b, 0) * 100) / 100;

/** Two amounts that came from the same rules agree to the paisa. */
export const sameAmount = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;
