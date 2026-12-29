import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase/migrations/20261230090000_coupons.sql", "utf8");

describe("coupons migration (phase 1)", () => {
  it("is additive: only new tables, nullable or defaulted invoice columns, nothing dropped", () => {
    expect(sql).toContain("create table if not exists public.coupons");
    expect(sql).toContain("create table if not exists public.coupon_redemptions");
    expect(sql).toContain("add column if not exists coupon_id uuid;");
    expect(sql).toContain("add column if not exists discount_amount numeric(12, 2) not null default 0;");
    expect(sql).not.toMatch(/drop (table|column)/i);
    expect(sql).not.toMatch(/alter table public\.invoices[^;]*references/i);
  });
  it("keeps clinic data staff-only and coupon management admin-only", () => {
    expect(sql).toContain("create policy signed_in_must_be_staff on public.coupons as restrictive");
    expect(sql).toContain("create policy signed_in_must_be_staff on public.coupon_redemptions as restrictive");
    expect(sql).toContain("is_admin_user()");
    expect(sql).toContain("revoke all on public.coupons from anon;");
  });
  it("has one place that works out the discount, and redemption locks the coupon", () => {
    expect(sql).toContain("function public.coupon_calc(");
    expect(sql).toContain("from public.coupons where id = p_coupon_id for update");
    expect(sql).toContain("v_disc := least(v_disc, v_sub);");
    expect(sql).toContain("-- Spread over the eligible lines");
  });
  it("checks the rules in a sensible order and returns plain reasons", () => {
    for (const code of ["not_found", "inactive", "not_started", "expired", "patient_required", "payment_type",
      "patient_not_eligible", "exhausted", "patient_limit", "no_eligible_items", "below_minimum"]) {
      expect(sql).toContain(`'${code}'`);
    }
    expect(sql.indexOf("'expired'")).toBeLessThan(sql.indexOf("'exhausted'"));
  });
});
