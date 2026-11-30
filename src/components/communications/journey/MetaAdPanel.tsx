import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { JourneyMetaLink, MetaAdSetOption } from "@/hooks/useJourneyMeta";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/comms/dateTimeLocal";
import type { JourneyNode, JourneyNodeData } from "@/lib/comms/journeyGraph";
import { AD_BUDGET_MODES, adBudgetModeOf, resolveAdBudget, totalSharePct } from "@/lib/comms/metaAdBudget";
import { AD_SCHEDULE_MODES, adScheduleModeOf, resolveAdSchedule } from "@/lib/comms/metaAdSchedule";

export interface MetaPanelContext {
  adSets: MetaAdSetOption[];
  links: Record<string, JourneyMetaLink>;
  sharing: Record<string, string[]>;
  error: Error | null;
  journey: { start_date?: string | null; end_date?: string | null; budget_cap?: number | null };
  nodes: JourneyNode[];
  /** Saves the canvas and applies this linked step's dates and budget on Meta. */
  onApply?: (nodeId: string) => void;
  applying?: boolean;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (iso: string | null | undefined) => (iso ? format(new Date(iso), "d MMM yyyy, h:mm a") : "—");
const note = "text-[11px] text-muted-foreground";
const bad = "text-[11px] text-destructive";
const warn = "text-[11px] text-warning";

export function MetaAdPanel({
  node, readOnly, onChange, meta,
}: {
  node: JourneyNode;
  readOnly: boolean;
  onChange: (data: Partial<JourneyNodeData>) => void;
  meta: MetaPanelContext;
}) {
  const d = node.data;
  const link = meta.links[node.id];
  const adSet = meta.adSets.find((a) => a.id === d.ad_set_id);
  const scheduleMode = adScheduleModeOf(d);
  const plan = resolveAdSchedule(d, meta.journey);
  const budgetMode = adBudgetModeOf(d);
  const endForBudget = plan.end ?? adSet?.end_at ?? null;
  const budget = resolveAdBudget(d, meta.journey.budget_cap, endForBudget);
  const shares = totalSharePct(meta.nodes);
  const others = adSet ? meta.sharing[adSet.id] ?? [] : [];
  const changesMeta = scheduleMode !== "none" || budgetMode !== "none";

  return (
    <div className="space-y-3">
      <div>
        <Label>Ad set</Label>
        <Select
          value={d.ad_set_id ?? ""}
          disabled={readOnly || !!link}
          onValueChange={(v) => {
            const a = meta.adSets.find((x) => x.id === v);
            onChange({ ad_set_id: v, ad_set_name: a?.name, campaign_name: a?.campaign_name ?? undefined, audience_replace_confirmed: false });
          }}
        >
          <SelectTrigger className="mt-1.5" aria-label="Ad set"><SelectValue placeholder="Choose a published ad set" /></SelectTrigger>
          <SelectContent>
            {meta.adSets.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}{a.campaign_name ? ` — ${a.campaign_name}` : ""}</SelectItem>)}
          </SelectContent>
        </Select>
        {meta.error && <p className={bad}>Could not load Meta ad sets: {meta.error.message}</p>}
        {!meta.error && meta.adSets.length === 0 && (
          <p className={bad}>
            No ad sets are ready. Publish an ad set with a customer-list audience on <Link className="underline" to="/communications/meta/ad-sets">Meta › Ad Sets</Link> first.
          </p>
        )}
      </div>
      <p className={note}>Each patient reaching this step is added, hashed, to a Meta audience for this step. Excluded and opted-out patients are never uploaded.</p>

      {d.ad_set_id && (
        <>
          <div className="space-y-2 rounded-md border p-2.5">
            <Label className="text-xs">Ad schedule</Label>
            <Select value={scheduleMode} disabled={readOnly} onValueChange={(v) => onChange({ schedule_mode: v as JourneyNodeData["schedule_mode"] })}>
              <SelectTrigger className="h-9" aria-label="Ad schedule"><SelectValue /></SelectTrigger>
              <SelectContent>{AD_SCHEDULE_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
            <p className={note}>{AD_SCHEDULE_MODES.find((m) => m.value === scheduleMode)?.hint}</p>
            {scheduleMode === "custom" && (
              <div className="space-y-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Start</Label>
                  <Input type="datetime-local" className="h-9" disabled={readOnly} value={toDateTimeLocal(d.ad_start_at)} onChange={(e) => onChange({ ad_start_at: fromDateTimeLocal(e.target.value) })} />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">End</Label>
                  <Input type="datetime-local" className="h-9" disabled={readOnly} value={toDateTimeLocal(d.ad_end_at)} onChange={(e) => onChange({ ad_end_at: fromDateTimeLocal(e.target.value) })} />
                </div>
              </div>
            )}
            {adSet && <p className={note}>On Meta now: {when(adSet.start_at)} → {adSet.end_at ? when(adSet.end_at) : "no end"}</p>}
            {scheduleMode !== "none" && (plan.start || plan.end) && plan.errors.length === 0 && (
              <p className="text-[11px]">Will set: {plan.start ? when(plan.start) : "start unchanged"} → {plan.end ? when(plan.end) : "end unchanged"}</p>
            )}
            {plan.errors.map((m) => <p key={m} className={bad}>{m}</p>)}
            {plan.warnings.map((m) => <p key={m} className={warn}>{m}</p>)}
          </div>

          <div className="space-y-2 rounded-md border p-2.5">
            <Label className="text-xs">Ad budget</Label>
            <Select
              value={budgetMode}
              disabled={readOnly}
              onValueChange={(v) => onChange({ budget_mode: v as JourneyNodeData["budget_mode"], ...(v === "share" && d.budget_share_pct === undefined ? { budget_share_pct: 100 } : {}) })}
            >
              <SelectTrigger className="h-9" aria-label="Ad budget"><SelectValue /></SelectTrigger>
              <SelectContent>{AD_BUDGET_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
            <p className={note}>{AD_BUDGET_MODES.find((m) => m.value === budgetMode)?.hint}</p>
            {budgetMode === "share" && (
              <div>
                <Label className="text-[11px] text-muted-foreground">Share of journey budget (%) — cap {meta.journey.budget_cap ? rupees(Number(meta.journey.budget_cap)) : "not set"}</Label>
                <Input type="number" min={1} max={100} step="any" className="h-9" disabled={readOnly} value={d.budget_share_pct ?? ""} onChange={(e) => onChange({ budget_share_pct: e.target.value === "" ? "" : Number(e.target.value) })} />
              </div>
            )}
            {budgetMode === "custom" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px] text-muted-foreground">Amount (₹)</Label>
                  <Input type="number" min={0} step="any" className="h-9" disabled={readOnly} value={d.budget_custom_amount ?? ""} onChange={(e) => onChange({ budget_custom_amount: e.target.value === "" ? "" : Number(e.target.value) })} />
                </div>
                <div>
                  <Label className="text-[11px] text-muted-foreground">Type</Label>
                  <Select value={d.budget_custom_type === "lifetime" ? "lifetime" : "daily"} disabled={readOnly} onValueChange={(v) => onChange({ budget_custom_type: v as "daily" | "lifetime" })}>
                    <SelectTrigger className="h-9" aria-label="Budget type"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="daily">Daily</SelectItem><SelectItem value="lifetime">Lifetime</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
            )}
            {budget.apply && budget.errors.length === 0 && budget.amount !== null && (
              <p className="text-[11px]">Will set: {rupees(budget.amount)} {budget.type}{budget.type === "lifetime" && endForBudget ? ` until ${when(endForBudget)}` : " per day"}</p>
            )}
            {budget.errors.map((m) => <p key={m} className={bad}>{m}</p>)}
            {budget.warnings.map((m) => <p key={m} className={warn}>{m}</p>)}
            {shares > 100 && <p className={warn}>The Meta Ad steps in this journey add up to {shares}% of the budget.</p>}
            <p className={note}>Not applied when the campaign holds the budget or the ad account is not billed in rupees; the reason is shown here.</p>
          </div>

          {others.length > 0 && <p className="rounded-md bg-warning/10 px-2.5 py-2 text-[11px] text-warning">This ad set is also used by: {others.join(", ")}. Changing or pausing it affects those journeys too.</p>}
          <p className={note}>Pausing this journey pauses this ad set on Meta; resuming resumes it only if the journey paused it.</p>

          {link ? (
            <div className="space-y-1 rounded-md border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
              <p>Linked: {link.pushed_count} patient{link.pushed_count === 1 ? "" : "s"} added to the audience. To use another ad set, delete this step and add a new one.</p>
              {link.applied_at && <p className="text-success">Applied {when(link.applied_at)}{link.applied_budget !== null ? ` · ${rupees(Number(link.applied_budget))} ${link.applied_budget_type}` : ""}{link.spend_amount !== null ? ` · spent ${rupees(Number(link.spend_amount))}` : ""}</p>}
              {link.last_error && <p className="text-destructive">Meta: {link.last_error}</p>}
            </div>
          ) : (
            <label className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-[11px]">
              <Checkbox className="mt-0.5" disabled={readOnly} checked={!!d.audience_replace_confirmed} onCheckedChange={(v) => onChange({ audience_replace_confirmed: v === true })} />
              <span>
                {adSet?.audience_name ? `This will replace “${adSet.audience_name}” (${adSet.audience_row_count ?? 0} contacts) on this ad set` : "This will replace this ad set's current audience"} with patients from this journey as they arrive. I understand and want to proceed.
              </span>
            </label>
          )}

          {link && changesMeta && meta.onApply && (
            <Button size="sm" variant="outline" className="w-full" disabled={meta.applying || plan.errors.length > 0 || budget.errors.length > 0} onClick={() => meta.onApply!(node.id)}>
              {meta.applying && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Apply to Meta now
            </Button>
          )}
          {!link && changesMeta && <p className={note}>The dates and budget are applied on Meta when the journey is activated.</p>}
        </>
      )}
    </div>
  );
}
