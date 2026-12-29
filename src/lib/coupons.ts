/**
 * Coupon codes: the admin-side rules and what the screen shows about them.
 *
 * The discount itself is worked out by the database (public.coupon_calc / coupon_quote), never here:
 * the billing screen and the admin preview both ask it, so there is one set of arithmetic. This file
 * only holds the shape of a coupon, the checks a form needs before saving, and the plain-language
 * summaries.
 */

export type DiscountType = "percent" | "fixed";
export type AppliesTo = "all" | "selected";
export type PatientScope = "anyone" | "listed" | "birthday_window";
export type CouponStatus = "draft" | "active" | "inactive";
export type CodeMode = "shared" | "personal";
export const PAYMENT_TYPES = ["One-time", "Staged", "Recurring"] as const;

export type Coupon = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discount_type: DiscountType;
  discount_value: number;
  max_discount: number | null;
  min_bill_amount: number;
  applies_to: AppliesTo;
  service_ids: string[];
  categories: string[];
  include_products: boolean;
  payment_types: string[];
  patient_scope: PatientScope;
  patient_ids: string[];
  valid_from: string | null;
  valid_to: string | null;
  max_total_uses: number | null;
  max_uses_per_patient: number | null;
  status: CouponStatus;
  campaign: string | null;
  code_mode: CodeMode;
  created_at: string;
  updated_at: string;
};

/** What the form edits. Numbers stay as text while typing so "" is not turned into 0. */
export type CouponDraft = {
  code: string;
  name: string;
  description: string;
  campaign: string;
  discount_type: DiscountType;
  discount_value: string;
  max_discount: string;
  min_bill_amount: string;
  applies_to: AppliesTo;
  service_ids: string[];
  categories: string[];
  include_products: boolean;
  payment_types: string[];
  patient_scope: PatientScope;
  patient_ids: string[];
  valid_from: string;
  valid_to: string;
  max_total_uses: string;
  max_uses_per_patient: string;
  code_mode: CodeMode;
};

export const emptyDraft = (): CouponDraft => ({
  code: "", name: "", description: "", campaign: "",
  discount_type: "percent", discount_value: "", max_discount: "", min_bill_amount: "",
  applies_to: "all", service_ids: [], categories: [], include_products: false, payment_types: [],
  patient_scope: "anyone", patient_ids: [],
  valid_from: "", valid_to: "", max_total_uses: "", max_uses_per_patient: "",
  code_mode: "shared",
});

export const draftFromCoupon = (c: Coupon): CouponDraft => ({
  code: c.code, name: c.name, description: c.description ?? "", campaign: c.campaign ?? "",
  discount_type: c.discount_type, discount_value: String(c.discount_value),
  max_discount: c.max_discount == null ? "" : String(c.max_discount),
  min_bill_amount: c.min_bill_amount ? String(c.min_bill_amount) : "",
  applies_to: c.applies_to, service_ids: [...c.service_ids], categories: [...c.categories],
  include_products: c.include_products, payment_types: [...c.payment_types],
  patient_scope: c.patient_scope, patient_ids: [...c.patient_ids],
  valid_from: c.valid_from ?? "", valid_to: c.valid_to ?? "",
  max_total_uses: c.max_total_uses == null ? "" : String(c.max_total_uses),
  max_uses_per_patient: c.max_uses_per_patient == null ? "" : String(c.max_uses_per_patient),
  code_mode: c.code_mode ?? "shared",
});

/** A copy for "Duplicate": same rules, new code needed, always starts as a draft. */
export const duplicateDraft = (c: Coupon): CouponDraft => ({ ...draftFromCoupon(c), code: "", name: `${c.name} (copy)` });

export const normalizeCode = (s: string): string => s.trim().toUpperCase().replace(/\s+/g, "");
export const CODE_RE = /^[A-Z0-9_-]{3,30}$/;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to read out over the phone
export function generateCode(prefix = "", random: () => number = Math.random): string {
  const p = normalizeCode(prefix).slice(0, 12);
  let tail = "";
  for (let i = 0; i < 6; i++) tail += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return p ? `${p}-${tail}` : tail;
}

const num = (s: string): number | null => (s.trim() === "" ? null : Number(s));
const wholeNumber = (n: number | null) => n !== null && Number.isInteger(n) && n > 0;

/** Every problem with the form, keyed by field. An empty object means it can be saved. */
export function validateDraft(d: CouponDraft): Record<string, string> {
  const e: Record<string, string> = {};
  const code = normalizeCode(d.code);
  if (!code) e.code = "Enter a code, or press Generate.";
  else if (!CODE_RE.test(code)) e.code = "Use 3 to 30 letters, numbers, - or _.";
  if (!d.name.trim()) e.name = "Give the coupon a name staff will recognise.";

  const value = num(d.discount_value);
  if (value === null || !(value > 0)) e.discount_value = "Enter the discount.";
  else if (d.discount_type === "percent" && value > 100) e.discount_value = "A percentage cannot be more than 100.";
  const cap = num(d.max_discount);
  if (cap !== null && !(cap > 0)) e.max_discount = "The cap must be more than zero, or empty for no cap.";
  const min = num(d.min_bill_amount);
  if (min !== null && !(min >= 0)) e.min_bill_amount = "The minimum bill cannot be negative.";

  if (d.applies_to === "selected" && d.service_ids.length === 0 && d.categories.length === 0) {
    e.applies_to = "Choose at least one service or category.";
  }
  if (d.patient_scope === "listed" && d.patient_ids.length === 0) e.patient_scope = "Add at least one patient.";

  if (d.valid_from && d.valid_to && d.valid_from > d.valid_to) e.valid_to = "The end date is before the start date.";
  const total = num(d.max_total_uses);
  if (total !== null && !wholeNumber(total)) e.max_total_uses = "Use a whole number above zero, or leave empty for no limit.";
  const per = num(d.max_uses_per_patient);
  if (per !== null && !wholeNumber(per)) e.max_uses_per_patient = "Use a whole number above zero, or leave empty for no limit.";
  return e;
}

/** The row to write. Call only after validateDraft returned nothing. */
export function draftToRow(d: CouponDraft, status: CouponStatus) {
  const value = Number(d.discount_value);
  return {
    code: normalizeCode(d.code),
    name: d.name.trim(),
    description: d.description.trim() || null,
    campaign: d.campaign.trim() || null,
    discount_type: d.discount_type,
    discount_value: value,
    max_discount: d.discount_type === "percent" ? num(d.max_discount) : null,
    min_bill_amount: num(d.min_bill_amount) ?? 0,
    applies_to: d.applies_to,
    service_ids: d.applies_to === "selected" ? d.service_ids : [],
    categories: d.applies_to === "selected" ? d.categories : [],
    include_products: d.applies_to === "all" ? d.include_products : false,
    payment_types: d.payment_types,
    patient_scope: d.patient_scope,
    patient_ids: d.patient_scope === "listed" ? d.patient_ids : [],
    valid_from: d.valid_from || null,
    valid_to: d.valid_to || null,
    max_total_uses: num(d.max_total_uses),
    // A personal code is bound to one patient and used once, so a per-patient limit means nothing there.
    max_uses_per_patient: d.code_mode === "personal" ? null : num(d.max_uses_per_patient),
    code_mode: d.code_mode,
    status,
  };
}

/** The rules the database's coupon_calc understands, from an unsaved form (used by the preview). */
export function draftRules(d: CouponDraft) {
  const row = draftToRow(d, "draft");
  return {
    discount_type: row.discount_type, discount_value: row.discount_value, max_discount: row.max_discount,
    min_bill_amount: row.min_bill_amount, applies_to: row.applies_to, service_ids: row.service_ids,
    categories: row.categories, include_products: row.include_products,
  };
}

export type ShownStatus = "Draft" | "Scheduled" | "Active" | "Expired" | "Used up" | "Inactive";

/** What staff see. `today` is the India date as YYYY-MM-DD; `used` is the number of uses not given back. */
export function shownStatus(c: Pick<Coupon, "status" | "valid_from" | "valid_to" | "max_total_uses">, today: string, used: number): ShownStatus {
  if (c.status === "draft") return "Draft";
  if (c.status === "inactive") return "Inactive";
  if (c.valid_to && today > c.valid_to) return "Expired";
  if (c.valid_from && today < c.valid_from) return "Scheduled";
  if (c.max_total_uses != null && used >= c.max_total_uses) return "Used up";
  return "Active";
}

export const indiaToday = (now: Date = new Date()): string => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const rupees = (n: number) => `₹${Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function discountSummary(c: Pick<Coupon, "discount_type" | "discount_value" | "max_discount">): string {
  if (c.discount_type === "fixed") return `${rupees(Number(c.discount_value))} off`;
  const base = `${Number(c.discount_value)}% off`;
  return c.max_discount ? `${base}, up to ${rupees(Number(c.max_discount))}` : base;
}

const dmy = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
export function validitySummary(c: Pick<Coupon, "valid_from" | "valid_to">): string {
  if (c.valid_from && c.valid_to) return `${dmy(c.valid_from)} to ${dmy(c.valid_to)}`;
  if (c.valid_from) return `From ${dmy(c.valid_from)}`;
  if (c.valid_to) return `Until ${dmy(c.valid_to)}`;
  return "No dates";
}

export function appliesSummary(c: Pick<Coupon, "applies_to" | "service_ids" | "categories" | "include_products">, serviceNames: Map<string, string> = new Map()): string {
  if (c.applies_to === "all") return c.include_products ? "All services and products" : "All services";
  const names = c.service_ids.map((id) => serviceNames.get(id)).filter(Boolean) as string[];
  const parts = [...names, ...c.categories.map((x) => `${x} (category)`)];
  if (parts.length === 0) return "Selected items";
  return parts.length > 2 ? `${parts.slice(0, 2).join(", ")} +${parts.length - 2} more` : parts.join(", ");
}

export const usageSummary = (used: number, limit: number | null): string => (limit == null ? `${used} used` : `${used} of ${limit} used`);

/** Fields that cannot change once a coupon has been used (the database refuses it too). */
export const LOCKED_AFTER_USE = ["code", "discount_type", "discount_value", "max_discount"] as const;

// ── Personal codes: one code per patient, made in bulk from a campaign coupon ───────────────────────

export type CouponCodeRow = {
  id: string; coupon_id: string; code: string; patient_id: string;
  valid_from: string | null; valid_to: string | null; status: "active" | "revoked"; sent_at: string | null; created_at: string;
};

export type Audience =
  | { kind: "all" }
  | { kind: "birthday_month"; month: number }
  | { kind: "phones"; phones: string[] }
  | { kind: "patients"; ids: string[] };

export type Expiry = { mode: "birthday_window" } | { mode: "fixed"; from: string; to: string } | { mode: "campaign" };

/** Phone numbers pasted in any layout (commas, spaces, new lines, +91, dashes) as unique 10-digit numbers. */
export function parsePhones(text: string): string[] {
  const out = new Set<string>();
  for (const part of text.split(/[\n,;\t]+/)) {
    const digits = part.replace(/\D/g, "");
    if (digits.length >= 10) out.add(digits.slice(-10));
  }
  return [...out];
}

export type CodeShown = "Ready" | "Not started" | "Expired" | "Used" | "Cancelled";

/** What staff see for one personal code. `today` is the India date; `campaign` supplies dates the code lacks. */
export function codeShownStatus(
  code: Pick<CouponCodeRow, "status" | "valid_from" | "valid_to">, used: boolean, today: string,
  campaign: Pick<Coupon, "valid_from" | "valid_to">,
): CodeShown {
  if (code.status === "revoked") return "Cancelled";
  if (used) return "Used";
  const own = code.valid_from !== null || code.valid_to !== null;
  const from = own ? code.valid_from : campaign.valid_from;
  const to = own ? code.valid_to : campaign.valid_to;
  if (to && today > to) return "Expired";
  if (from && today < from) return "Not started";
  return "Ready";
}

const csvCell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export type CodeExportRow = { code: string; patient: string; phone: string; valid_from: string | null; valid_to: string | null; status: string };
/** The list to hand to whoever sends the messages. */
export function codesToCsv(rows: CodeExportRow[]): string {
  const head = ["Code", "Patient", "Phone", "Valid from", "Valid until", "Status"];
  const lines = rows.map((r) => [r.code, r.patient, r.phone, r.valid_from ?? "", r.valid_to ?? "", r.status].map(csvCell).join(","));
  return [head.join(","), ...lines].join("\n");
}

export type GenerateResult = {
  ok: boolean; message?: string; dry_run?: boolean; matched?: number; eligible?: number; created?: number;
  skipped_no_phone?: number; skipped_no_date_of_birth?: number; skipped_already_has_code?: number;
};

/** One plain sentence about a dry run or a real run. */
export function generationSummary(r: GenerateResult): string {
  if (!r.ok) return r.message ?? "The codes could not be made.";
  const skipped: string[] = [];
  if (r.skipped_no_phone) skipped.push(`${r.skipped_no_phone} without a phone number`);
  if (r.skipped_no_date_of_birth) skipped.push(`${r.skipped_no_date_of_birth} without a date of birth`);
  if (r.skipped_already_has_code) skipped.push(`${r.skipped_already_has_code} who already have a code`);
  const tail = skipped.length ? ` Left out: ${skipped.join(", ")}.` : "";
  return r.dry_run
    ? `${r.eligible ?? 0} of ${r.matched ?? 0} matching patients would get a code.${tail}`
    : `Made ${r.created ?? 0} codes for ${r.matched ?? 0} matching patients.${tail}`;
}
