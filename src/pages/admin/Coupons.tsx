import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Pencil, Plus, Search, Ticket, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatMoney } from "@/lib/currency";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  appliesSummary, discountSummary, draftFromCoupon, draftRules, draftToRow, duplicateDraft, emptyDraft, generateCode,
  indiaToday, PAYMENT_TYPES, shownStatus, usageSummary, validateDraft, validitySummary,
  type Coupon, type CouponDraft, type CouponStatus, type ShownStatus,
} from "@/lib/coupons";

// The coupon tables are newer than the generated database types, so the client is used untyped here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type ServiceRow = { id: string; name: string; category: string | null; price: number };
type Usage = { used: number; given: number };

const STATUS_STYLE: Record<ShownStatus, string> = {
  Active: "bg-success/10 text-success",
  Scheduled: "bg-primary/10 text-primary",
  Draft: "bg-muted text-muted-foreground",
  Inactive: "bg-muted text-muted-foreground",
  Expired: "bg-destructive/10 text-destructive",
  "Used up": "bg-warning/10 text-warning",
};

function useCoupons() {
  return useQuery({
    queryKey: ["admin-coupons"],
    queryFn: async () => {
      const { data, error } = await db.from("coupons").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      const { data: red, error: rerr } = await db.from("coupon_redemptions").select("coupon_id, discount_amount, released_at");
      if (rerr) throw rerr;
      const usage = new Map<string, Usage & { everUsed: boolean }>();
      for (const r of (red ?? []) as { coupon_id: string; discount_amount: number; released_at: string | null }[]) {
        const u = usage.get(r.coupon_id) ?? { used: 0, given: 0, everUsed: false };
        u.everUsed = true;
        if (!r.released_at) { u.used += 1; u.given += Number(r.discount_amount); }
        usage.set(r.coupon_id, u);
      }
      return { coupons: (data ?? []) as Coupon[], usage };
    },
  });
}

function useServices() {
  return useQuery({
    queryKey: ["coupon-services"],
    queryFn: async () => {
      const { data, error } = await db.from("services").select("id, name, category, price").order("name");
      if (error) throw error;
      return (data ?? []) as ServiceRow[];
    },
  });
}

export default function Coupons() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useCoupons();
  const { data: services = [] } = useServices();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<{ id: string | null; draft: CouponDraft; locked: boolean; status: CouponStatus | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const today = indiaToday();
  const serviceNames = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);

  const rows = useMemo(() => {
    const list = data?.coupons ?? [];
    const q = query.trim().toLowerCase();
    return list
      .map((c) => ({ c, usage: data?.usage.get(c.id) ?? { used: 0, given: 0, everUsed: false } }))
      .map((r) => ({ ...r, shown: shownStatus(r.c, today, r.usage.used) }))
      .filter((r) => statusFilter === "all" || r.shown === statusFilter)
      .filter((r) => !q || [r.c.code, r.c.name, r.c.campaign ?? ""].some((s) => s.toLowerCase().includes(q)));
  }, [data, query, statusFilter, today]);

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: CouponStatus }) => {
      const { error } = await db.from("coupons").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-coupons"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("coupons").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Coupon deleted"); setDeleteTarget(null); qc.invalidateQueries({ queryKey: ["admin-coupons"] }); },
    onError: (e: Error) => toast.error(e.message.includes("violates foreign key") ? "This coupon has been used, so it can only be deactivated." : e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2"><Ticket className="h-6 w-6 text-primary" /> Coupons</h1>
          <p className="page-subtitle">Create discount codes for offers. Staff type the code on the billing screen and the discount is shown straight away.</p>
        </div>
        <Button onClick={() => setEditing({ id: null, draft: emptyDraft(), locked: false, status: null })}>
          <Plus className="mr-2 h-4 w-4" /> New coupon
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search code, name or campaign" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {(["Active", "Scheduled", "Draft", "Inactive", "Expired", "Used up"] as ShownStatus[]).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? <Skeleton className="m-4 h-40" /> : isError ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Coupons could not be loaded. Only admins can see this page.</p>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {(data?.coupons.length ?? 0) === 0 ? "No coupons yet. Press New coupon to create the first one." : "No coupons match these filters."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Coupon</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead>Applies to</TableHead>
                  <TableHead>Valid</TableHead>
                  <TableHead>Used</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>On</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ c, usage, shown }) => (
                  <TableRow key={c.id}>
                    <TableCell className="align-top">
                      <p className="font-mono text-sm font-semibold">{c.code}</p>
                      <p className="text-xs text-muted-foreground">{c.name}</p>
                      {c.campaign && <p className="text-xs text-muted-foreground">Campaign: {c.campaign}</p>}
                    </TableCell>
                    <TableCell className="align-top text-sm">
                      {discountSummary(c)}
                      {Number(c.min_bill_amount) > 0 && <p className="text-xs text-muted-foreground">Min bill {formatMoney(c.min_bill_amount)}</p>}
                    </TableCell>
                    <TableCell className="max-w-48 align-top text-sm">{appliesSummary(c, serviceNames)}</TableCell>
                    <TableCell className="whitespace-nowrap align-top text-sm">{validitySummary(c)}</TableCell>
                    <TableCell className="whitespace-nowrap align-top text-sm">
                      {usageSummary(usage.used, c.max_total_uses)}
                      {usage.given > 0 && <p className="text-xs text-muted-foreground">{formatMoney(usage.given)} given</p>}
                    </TableCell>
                    <TableCell className="align-top"><Badge className={STATUS_STYLE[shown]}>{shown}</Badge></TableCell>
                    <TableCell className="align-top">
                      <Switch
                        checked={c.status === "active"}
                        disabled={setStatus.isPending}
                        aria-label={`${c.status === "active" ? "Deactivate" : "Activate"} ${c.code}`}
                        onCheckedChange={(on) => setStatus.mutate({ id: c.id, status: on ? "active" : "inactive" })}
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="Edit" onClick={() => setEditing({ id: c.id, draft: draftFromCoupon(c), locked: usage.everUsed, status: c.status })}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" title="Duplicate" onClick={() => setEditing({ id: null, draft: duplicateDraft(c), locked: false, status: null })}><Copy className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" title={usage.everUsed ? "Used coupons can only be deactivated" : "Delete"} disabled={usage.everUsed} onClick={() => setDeleteTarget(c)}>
                          <Trash2 className={`h-4 w-4 ${usage.everUsed ? "" : "text-destructive"}`} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {editing && (
        <CouponEditor
          key={editing.id ?? "new"}
          id={editing.id}
          initial={editing.draft}
          locked={editing.locked}
          currentStatus={editing.status}
          services={services}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); qc.invalidateQueries({ queryKey: ["admin-coupons"] }); }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.code}?</AlertDialogTitle>
            <AlertDialogDescription>This coupon has never been used, so it can be removed. Used coupons are deactivated instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function CouponEditor({ id, initial, locked, currentStatus, services, onClose, onSaved }: {
  id: string | null; initial: CouponDraft; locked: boolean; currentStatus: CouponStatus | null; services: ServiceRow[]; onClose: () => void; onSaved: () => void;
}) {
  const [d, setD] = useState<CouponDraft>(initial);
  const [tried, setTried] = useState(false);
  const [serviceFilter, setServiceFilter] = useState("");
  const set = (patch: Partial<CouponDraft>) => setD((p) => ({ ...p, ...patch }));
  const errors = validateDraft(d);
  const show = (k: string) => (tried ? errors[k] : undefined);
  const categories = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean) as string[])].sort(), [services]);
  const shownServices = services.filter((s) => s.name.toLowerCase().includes(serviceFilter.trim().toLowerCase()));

  const save = useMutation({
    mutationFn: async (status: CouponStatus) => {
      const row = draftToRow(d, status);
      const res = id ? await db.from("coupons").update(row).eq("id", id) : await db.from("coupons").insert(row);
      if (res.error) {
        if (res.error.code === "23505") throw new Error("That code is already in use. Choose another.");
        throw new Error(res.error.message);
      }
    },
    onSuccess: (_v, status) => { toast.success(status === "active" ? "Coupon saved and active" : "Coupon saved"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const submit = (status: CouponStatus) => {
    setTried(true);
    if (Object.keys(errors).length) return toast.error("Fix the highlighted fields first.");
    save.mutate(status);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{id ? "Edit coupon" : "New coupon"}</DialogTitle>
          <DialogDescription>
            {locked ? "This coupon has been used, so its code and discount are locked. Everything else can still be changed." : "Set the rules, check them in the preview, then save."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-4">
            <Section title="Basics">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Code" error={show("code")} hint="Letters, numbers, - and _. Staff type this on the bill.">
                  <div className="flex gap-2">
                    <Input className="font-mono uppercase" value={d.code} disabled={locked} placeholder="BDAY10" onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
                    <Button type="button" variant="outline" disabled={locked} onClick={() => set({ code: generateCode("") })} title="Generate a code"><Wand2 className="h-4 w-4" /></Button>
                  </div>
                </Field>
                <Field label="Name" error={show("name")}>
                  <Input value={d.name} placeholder="Birthday Hydrafacial 10%" onChange={(e) => set({ name: e.target.value })} />
                </Field>
              </div>
              <Field label="Description (optional)"><Textarea rows={2} value={d.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              <Field label="Campaign (optional)" hint="For example the marketing offer this code belongs to.">
                <Input value={d.campaign} onChange={(e) => set({ campaign: e.target.value })} />
              </Field>
            </Section>

            <Section title="Discount">
              <RadioGroup value={d.discount_type} onValueChange={(v) => set({ discount_type: v as CouponDraft["discount_type"] })} className="flex gap-6">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="percent" disabled={locked} /> Percentage</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="fixed" disabled={locked} /> Fixed amount (₹)</label>
              </RadioGroup>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={d.discount_type === "percent" ? "Percent off" : "Amount off (₹)"} error={show("discount_value")}>
                  <Input type="number" min={0} value={d.discount_value} disabled={locked} onChange={(e) => set({ discount_value: e.target.value })} />
                </Field>
                {d.discount_type === "percent" && (
                  <Field label="Maximum discount (₹)" error={show("max_discount")} hint="Optional cap.">
                    <Input type="number" min={0} value={d.max_discount} disabled={locked} onChange={(e) => set({ max_discount: e.target.value })} />
                  </Field>
                )}
                <Field label="Minimum bill (₹)" error={show("min_bill_amount")} hint="Of the items the coupon covers, before GST.">
                  <Input type="number" min={0} value={d.min_bill_amount} onChange={(e) => set({ min_bill_amount: e.target.value })} />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">The discount comes off the covered items before GST, so GST is charged on the reduced price.</p>
            </Section>

            <Section title="Applies to">
              <RadioGroup value={d.applies_to} onValueChange={(v) => set({ applies_to: v as CouponDraft["applies_to"] })} className="flex gap-6">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="all" /> All services</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="selected" /> Selected services or categories</label>
              </RadioGroup>
              {d.applies_to === "all" ? (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={d.include_products} onCheckedChange={(v) => set({ include_products: v === true })} /> Also discount products (pharmacy items)
                </label>
              ) : (
                <div className="space-y-3">
                  {show("applies_to") && <p className="text-xs text-destructive">{errors.applies_to}</p>}
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Categories</p>
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => (
                        <button type="button" key={cat} onClick={() => set({ categories: toggle(d.categories, cat) })}
                          className={`rounded-full border px-3 py-1 text-xs ${d.categories.includes(cat) ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`}>
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Services ({d.service_ids.length} chosen)</p>
                    <Input placeholder="Filter services" value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} className="mb-2" />
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
                      {shownServices.map((s) => (
                        <label key={s.id} className="flex items-center gap-2 text-sm">
                          <Checkbox checked={d.service_ids.includes(s.id)} onCheckedChange={() => set({ service_ids: toggle(d.service_ids, s.id) })} />
                          <span className="flex-1">{s.name}</span>
                          <span className="text-xs text-muted-foreground">{formatMoney(s.price)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Payment types (none ticked means all)</p>
                <div className="flex flex-wrap gap-4">
                  {PAYMENT_TYPES.map((p) => (
                    <label key={p} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={d.payment_types.includes(p)} onCheckedChange={() => set({ payment_types: toggle(d.payment_types, p) })} /> {p}
                    </label>
                  ))}
                </div>
              </div>
            </Section>

            <Section title="Who can use it">
              <RadioGroup value={d.patient_scope} onValueChange={(v) => set({ patient_scope: v as CouponDraft["patient_scope"] })} className="space-y-2">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="anyone" /> Any patient</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="birthday_window" /> Only in the patient's birthday period (from the birthday to the same date next month)</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="listed" /> Only the patients I list</label>
              </RadioGroup>
              {d.patient_scope === "listed" && <PatientPicker ids={d.patient_ids} error={show("patient_scope")} onChange={(patient_ids) => set({ patient_ids })} />}
            </Section>

            <Section title="Dates and limits">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Valid from (optional)"><Input type="date" value={d.valid_from} onChange={(e) => set({ valid_from: e.target.value })} /></Field>
                <Field label="Valid until (optional)" error={show("valid_to")} hint="This day is included."><Input type="date" value={d.valid_to} onChange={(e) => set({ valid_to: e.target.value })} /></Field>
                <Field label="Total uses (optional)" error={show("max_total_uses")} hint="Empty means no limit.">
                  <Input type="number" min={1} value={d.max_total_uses} onChange={(e) => set({ max_total_uses: e.target.value })} />
                </Field>
                <Field label="Uses per patient (optional)" error={show("max_uses_per_patient")} hint="Empty means no limit.">
                  <Input type="number" min={1} value={d.max_uses_per_patient} onChange={(e) => set({ max_uses_per_patient: e.target.value })} />
                </Field>
              </div>
            </Section>
          </div>

          <Preview draft={d} services={services} />
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {currentStatus === "active" ? (
            <Button onClick={() => submit("active")} disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save changes
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => submit(currentStatus ?? "draft")} disabled={save.isPending}>
                {currentStatus ? "Save, keep it off" : "Save as draft"}
              </Button>
              <Button onClick={() => submit("active")} disabled={save.isPending}>
                {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save and activate
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Try the rules on a made-up bill. The database does the sums, the same function the billing screen will use. */
function Preview({ draft, services }: { draft: CouponDraft; services: ServiceRow[] }) {
  const [lines, setLines] = useState<{ service_id: string; qty: number }[]>([]);
  const [pick, setPick] = useState("");
  const [result, setResult] = useState<
    | { ok: true; eligible_subtotal: number; discount_amount: number; line_discounts: { line: number; discount: number }[] }
    | { ok: false; message: string }
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const rulesKey = JSON.stringify([draft.discount_type, draft.discount_value, draft.max_discount, draft.min_bill_amount, draft.applies_to, draft.service_ids, draft.categories, draft.include_products, lines]);
  const total = lines.reduce((s, l) => s + (byId.get(l.service_id)?.price ?? 0) * l.qty, 0);

  useEffect(() => {
    const value = Number(draft.discount_value);
    if (lines.length === 0 || !(value > 0)) { setResult(null); return; }
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(async () => {
      const payload = lines.map((l) => ({ kind: "service", price: byId.get(l.service_id)?.price ?? 0, qty: l.qty, service_id: l.service_id }));
      const { data, error } = await db.rpc("coupon_calc", { p_rules: draftRules(draft), p_lines: payload });
      if (cancelled) return;
      setBusy(false);
      setResult(error ? { ok: false, message: error.message } : data);
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey]);

  return (
    <aside className="space-y-3 rounded-lg border bg-muted/30 p-4 lg:sticky lg:top-0 lg:self-start">
      <h3 className="text-sm font-semibold">Preview on a sample bill</h3>
      <div className="flex gap-2">
        <Select value={pick} onValueChange={setPick}>
          <SelectTrigger className="flex-1"><SelectValue placeholder="Add a service" /></SelectTrigger>
          <SelectContent className="max-h-64">{services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="button" variant="outline" disabled={!pick} onClick={() => { setLines((l) => [...l, { service_id: pick, qty: 1 }]); setPick(""); }}>Add</Button>
      </div>
      {lines.length === 0 ? <p className="text-xs text-muted-foreground">Add services to see what the coupon gives.</p> : (
        <ul className="space-y-1 text-sm">
          {lines.map((l, i) => {
            const s = byId.get(l.service_id);
            const share = result && result.ok ? result.line_discounts.find((x) => x.line === i)?.discount : undefined;
            return (
              <li key={i} className="flex items-center gap-2">
                <span className="flex-1">{s?.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</span>
                <span>{formatMoney((s?.price ?? 0) * l.qty)}</span>
                {share ? <span className="text-xs text-success">−{formatMoney(share)}</span> : null}
                <button type="button" aria-label="Remove" onClick={() => setLines((x) => x.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5 text-muted-foreground" /></button>
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && (
        <div className="space-y-1 border-t pt-2 text-sm">
          <div className="flex justify-between"><span>Bill</span><span>{formatMoney(total)}</span></div>
          {busy ? <p className="text-xs text-muted-foreground">Working it out…</p> : result?.ok ? (
            <>
              <div className="flex justify-between text-xs text-muted-foreground"><span>Covered by the coupon</span><span>{formatMoney(result.eligible_subtotal)}</span></div>
              <div className="flex justify-between font-medium text-success"><span>Coupon discount</span><span>−{formatMoney(result.discount_amount)}</span></div>
              <div className="flex justify-between font-semibold"><span>Bill after discount</span><span>{formatMoney(total - result.discount_amount)}</span></div>
              <p className="text-xs text-muted-foreground">GST is then worked out on the reduced prices.</p>
            </>
          ) : result && "message" in result ? <p className="text-xs text-destructive">{result.message}</p> : <p className="text-xs text-muted-foreground">Enter the discount to see the result.</p>}
        </div>
      )}
    </aside>
  );
}

function PatientPicker({ ids, error, onChange }: { ids: string[]; error?: string; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState("");
  const names = useQuery({
    queryKey: ["coupon-patient-names", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await db.from("patients").select("id, first_name, last_name, phone").in("id", ids);
      return (data ?? []) as { id: string; first_name: string; last_name: string; phone: string | null }[];
    },
  });
  const found = useQuery({
    queryKey: ["coupon-patient-search", q],
    enabled: q.trim().length >= 2,
    queryFn: async () => {
      const t = q.trim().replace(/[%,()]/g, " ");
      const { data } = await db.from("patients").select("id, first_name, last_name, phone")
        .or(`first_name.ilike.%${t}%,last_name.ilike.%${t}%,phone.ilike.%${t}%`).limit(8);
      return (data ?? []) as { id: string; first_name: string; last_name: string; phone: string | null }[];
    },
  });
  return (
    <div className="space-y-2">
      <Input placeholder="Search patients by name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      {(found.data ?? []).length > 0 && (
        <ul className="rounded-md border">
          {(found.data ?? []).filter((p) => !ids.includes(p.id)).map((p) => (
            <li key={p.id}>
              <button type="button" className="flex w-full justify-between px-3 py-1.5 text-left text-sm hover:bg-muted" onClick={() => { onChange([...ids, p.id]); setQ(""); }}>
                <span>{p.first_name} {p.last_name}</span><span className="text-xs text-muted-foreground">{p.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => {
          const p = names.data?.find((x) => x.id === id);
          return (
            <Badge key={id} variant="outline" className="gap-1">
              {p ? `${p.first_name} ${p.last_name}` : "Patient"}
              <button type="button" aria-label="Remove patient" onClick={() => onChange(ids.filter((x) => x !== id))}><X className="h-3 w-3" /></button>
            </Badge>
          );
        })}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
