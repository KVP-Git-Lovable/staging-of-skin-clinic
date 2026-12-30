import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Coupons from "./Coupons";

/**
 * The admin coupons screen: the list shows what each coupon is worth and its state, a used coupon cannot be
 * deleted, the switch deactivates, and the form refuses a bad coupon before anything is saved. The discount
 * sums themselves are the database's and are checked there.
 */

const coupons = [
  { id: "c1", code: "BDAY10", name: "Birthday Hydrafacial", description: null, discount_type: "percent", discount_value: 10, max_discount: 500,
    min_bill_amount: 0, applies_to: "selected", service_ids: ["s1"], categories: [], include_products: false, payment_types: [],
    patient_scope: "birthday_window", patient_ids: [], valid_from: null, valid_to: null, max_total_uses: 100, max_uses_per_patient: 1,
    status: "active", campaign: "Birthday offer", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" },
  { id: "c2", code: "OLD200", name: "Old fixed", description: null, discount_type: "fixed", discount_value: 200, max_discount: null,
    min_bill_amount: 1000, applies_to: "all", service_ids: [], categories: [], include_products: false, payment_types: [],
    patient_scope: "anyone", patient_ids: [], valid_from: null, valid_to: "2020-01-01", max_total_uses: null, max_uses_per_patient: null,
    status: "active", campaign: null, created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z" },
];
const redemptions = [{ coupon_id: "c1", discount_amount: 350, released_at: null }];
const services = [{ id: "s1", name: "HYDRAFACIAL", category: "General", price: 3500 }];

const update = vi.fn((patch: unknown) => { void patch; return { eq: vi.fn(() => Promise.resolve({ error: null })) }; });
const insert = vi.fn((row: unknown) => { void row; return Promise.resolve({ error: null }); });
const table = (rows: unknown[]) => ({
  select: () => ({ order: () => Promise.resolve({ data: rows, error: null }), then: (r: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(r) }),
  update, insert, delete: vi.fn(),
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => table(t === "coupons" ? coupons : t === "coupon_redemptions" ? redemptions : t === "services" ? services : []),
    rpc: vi.fn(() => Promise.resolve({ data: { ok: true, eligible_subtotal: 3500, discount_amount: 350, line_discounts: [{ line: 0, discount: 350 }] }, error: null })),
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const renderPage = () =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Coupons /></QueryClientProvider>);

describe("Coupons admin screen", () => {
  beforeEach(() => { update.mockClear(); insert.mockClear(); });

  it("lists each coupon with its discount, use count and state", async () => {
    renderPage();
    expect(await screen.findByText("BDAY10")).toBeTruthy();
    expect(screen.getByText("10% off, up to ₹500")).toBeTruthy();
    expect(screen.getByText("1 of 100 used")).toBeTruthy();
    expect(screen.getByText("OLD200")).toBeTruthy();
    expect(screen.getByText("Expired")).toBeTruthy();
    expect(screen.getByText("Campaign: Birthday offer")).toBeTruthy();
  });

  it("will not delete a coupon that has been used, but will one that has not", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    const used = screen.getAllByTitle("Used coupons can only be deactivated");
    expect(used).toHaveLength(1);
    expect((used[0] as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTitle("Delete") as HTMLButtonElement).disabled).toBe(false);
  });

  it("deactivates from the switch", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getByLabelText("Deactivate BDAY10"));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ status: "inactive" }));
  });

  it("refuses to save an empty coupon and says what is missing", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getByText("New coupon"));
    fireEvent.click(await screen.findByText("Save and activate"));
    expect(await screen.findByText("Enter a code, or press Generate.")).toBeTruthy();
    expect(screen.getByText("Give the coupon a name staff will recognise.")).toBeTruthy();
    expect(screen.getByText("Enter the discount.")).toBeTruthy();
    expect(insert).not.toHaveBeenCalled();
  });

  it("saves a valid coupon as active", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getByText("New coupon"));
    fireEvent.change(await screen.findByPlaceholderText("BDAY10"), { target: { value: "new15" } });
    fireEvent.change(screen.getByPlaceholderText("Birthday Hydrafacial 10%"), { target: { value: "New year 15" } });
    const numberInputs = document.querySelectorAll('input[type="number"]');
    fireEvent.change(numberInputs[0], { target: { value: "15" } });
    fireEvent.click(screen.getByText("Save and activate"));
    await waitFor(() => expect(insert).toHaveBeenCalled());
    expect(insert.mock.calls[0][0]).toMatchObject({ code: "NEW15", name: "New year 15", discount_type: "percent", discount_value: 15, status: "active" });
  });

  it("locks the code and discount of a coupon that has been used", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    expect(await screen.findByText(/has been used, so its code and discount are locked/)).toBeTruthy();
    expect((screen.getByPlaceholderText("BDAY10") as HTMLInputElement).disabled).toBe(true);
  });

  it("keeps the birthday rule out of the main list, as a separate tick for a birthday offer", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getByText("New coupon"));
    await screen.findByText("Who can use it");
    expect(screen.getByText("Any patient")).toBeTruthy();
    expect(screen.getByText("Only the patients I list")).toBeTruthy();
    expect(screen.queryByText(/Only in the patient's birthday period/)).toBeNull();
    expect(screen.getByText(/Birthday offer: only in the patient's birthday period/)).toBeTruthy();
  });

  it("shows the birthday tick already ticked on a coupon that uses it", async () => {
    renderPage();
    await screen.findByText("BDAY10");
    fireEvent.click(screen.getAllByTitle("Edit")[0]);
    await screen.findByText("Who can use it");
    const tick = screen.getByText(/Birthday offer: only in the patient's birthday period/).closest("label")!.querySelector('button[role="checkbox"]');
    expect(tick?.getAttribute("aria-checked")).toBe("true");
  });
});
