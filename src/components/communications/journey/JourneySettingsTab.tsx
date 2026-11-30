import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { Calendar, Loader2, RefreshCw, Send, Trash2, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useJourneyStaff } from "@/hooks/useJourneyStaff";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_AGENT_SETTINGS } from "@/lib/comms/agent";
import { movingPeriods } from "@/lib/comms/audiencePeriod";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/comms/dateTimeLocal";
import { approvalBadgeClass, approvalLabel, invokeJourneyActions, type Journey } from "@/lib/comms/journeys";
import { formatIst, summarizeSchedule } from "@/lib/comms/schedule";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (iso: string | null | undefined) => (iso ? format(new Date(iso), "d MMM yyyy, h:mm a") : "—");
const patientName = (p: { first_name: string | null; last_name: string | null } | null) => `${p?.first_name ?? ""} ${p?.last_name ?? ""}`.trim() || "—";

function useRefreshJourney(journeyId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["comms-journey", journeyId] });
    qc.invalidateQueries({ queryKey: ["comms-journeys"] });
    qc.invalidateQueries({ queryKey: ["comms-journey-approvals"] });
  };
}

/* ------------------------------- approval ------------------------------- */

function ApprovalCard({ journey, onSubmit, unsaved }: { journey: Journey; onSubmit: () => void; unsaved: boolean }) {
  const { staffProfile } = useAuth();
  const { nameOf } = useJourneyStaff();
  const refresh = useRefreshJourney(journey.id);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const a = journey.approval_status;
  const canSubmit = journey.status === "draft" && (a === "draft" || a === "rejected");
  // The same rule the server applies: only the assigned approver decides.
  const iApprove = a === "pending" && journey.approver_id === staffProfile?.id;

  const decide = useMutation({
    mutationFn: (action: "approve" | "reject") => invokeJourneyActions({ action, journey_id: journey.id, reason: reason.trim() }),
    onSuccess: (_r, action) => {
      toast.success(action === "approve" ? "Journey approved" : "Journey rejected");
      setRejecting(false);
      setReason("");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base">Approval</CardTitle>
        <Badge className={approvalBadgeClass[a]}>{approvalLabel[a]}</Badge>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {journey.approver_id && <p><span className="text-muted-foreground">Approver:</span> {nameOf(journey.approver_id)}</p>}
        {journey.submitted_at && <p><span className="text-muted-foreground">Submitted:</span> {when(journey.submitted_at)} by {nameOf(journey.submitted_by)}</p>}
        {journey.approval_notes && <p><span className="text-muted-foreground">Notes:</span> {journey.approval_notes}</p>}
        {a === "approved" && journey.approved_at && <p><span className="text-muted-foreground">Approved:</span> {when(journey.approved_at)}</p>}
        {a === "rejected" && journey.rejection_reason && <p className="text-destructive">Rejected: {journey.rejection_reason}</p>}
        {canSubmit && (
          <>
            <Button size="sm" onClick={onSubmit} disabled={unsaved}><Send className="mr-1.5 h-4 w-4" /> Submit for Approval</Button>
            {unsaved && <p className="text-xs text-muted-foreground">Save your canvas changes first.</p>}
          </>
        )}
        {a === "pending" && !iApprove && <p className="text-muted-foreground">Waiting for {nameOf(journey.approver_id) || "the approver"}.</p>}
        {iApprove && !rejecting && (
          <div className="flex gap-2">
            <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate("approve")}>Approve</Button>
            <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setRejecting(true)}>Reject</Button>
          </div>
        )}
        {iApprove && rejecting && (
          <div className="space-y-2">
            <Label htmlFor="reject-reason">Reason for rejecting</Label>
            <Textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" variant="destructive" disabled={!reason.trim() || decide.isPending} onClick={() => decide.mutate("reject")}>Confirm rejection</Button>
              <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* -------------------------- schedule and window -------------------------- */

function ScheduleCard({ journey, onEdit }: { journey: Journey; onEdit: () => void }) {
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Schedule</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {journey.schedule ? (
          <>
            <p>{summarizeSchedule(journey.schedule)}</p>
            <p><span className="text-muted-foreground">Next run:</span> {journey.schedule.next_run_at ? formatIst(new Date(journey.schedule.next_run_at)) : "None"}</p>
          </>
        ) : (
          <p className="text-muted-foreground">No schedule. Patients are enrolled as soon as the journey is activated.</p>
        )}
        <Button size="sm" variant="outline" onClick={onEdit}><Calendar className="mr-1.5 h-4 w-4" /> {journey.schedule ? "Edit or remove schedule" : "Add schedule"}</Button>
      </CardContent>
    </Card>
  );
}

function CampaignCard({ journey }: { journey: Journey }) {
  const refresh = useRefreshJourney(journey.id);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [cap, setCap] = useState("");
  const reset = () => {
    setStart(toDateTimeLocal(journey.start_date));
    setEnd(toDateTimeLocal(journey.end_date));
    setCap(journey.budget_cap === null || journey.budget_cap === undefined ? "" : String(journey.budget_cap));
  };
  useEffect(reset, [journey.start_date, journey.end_date, journey.budget_cap]);
  const locked = journey.status === "active" || journey.approval_status === "pending";
  const changed =
    start !== toDateTimeLocal(journey.start_date) || end !== toDateTimeLocal(journey.end_date) ||
    cap !== (journey.budget_cap === null || journey.budget_cap === undefined ? "" : String(journey.budget_cap));
  const problem =
    start && end && new Date(end) <= new Date(start) ? "End must be after the start."
    : cap !== "" && !(Number(cap) >= 0) ? "Budget cap cannot be negative." : null;

  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("comms_journeys")
        .update({ start_date: fromDateTimeLocal(start), end_date: fromDateTimeLocal(end), budget_cap: cap === "" ? null : Number(cap) })
        .eq("id", journey.id)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Only the journey's creator or a full-access user can change this");
    },
    onSuccess: () => {
      toast.success(journey.approval_status === "approved" ? "Saved — this journey needs approval again" : "Saved");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Campaign window and budget</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">Optional. Meta Ad steps can follow these dates and take a share of the budget.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label htmlFor="j-start">Start</Label><Input id="j-start" type="datetime-local" className="mt-1" disabled={locked} value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div><Label htmlFor="j-end">End</Label><Input id="j-end" type="datetime-local" className="mt-1" disabled={locked} value={end} onChange={(e) => setEnd(e.target.value)} /></div>
        </div>
        <div><Label htmlFor="j-cap">Budget cap (₹)</Label><Input id="j-cap" type="number" min={0} className="mt-1 sm:w-48" disabled={locked} value={cap} onChange={(e) => setCap(e.target.value)} /></div>
        {problem && <p className="text-destructive">{problem}</p>}
        {locked && <p className="text-xs text-muted-foreground">Pause the journey, or wait for the approval decision, to change these.</p>}
        <Button size="sm" disabled={locked || !changed || !!problem || save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save
        </Button>
      </CardContent>
    </Card>
  );
}

/* ------------------------------- audience ------------------------------- */

/** Who matches today, the moving date window of the audience views, and whether people can enter again. */
function AudienceCard({ journey }: { journey: Journey }) {
  const refresh = useRefreshJourney(journey.id);
  const segments = journey.audience_config?.segments ?? [];
  const viewIds = segments.map((s) => s.list_view_id);

  const { data: today, error: todayError } = useQuery({
    queryKey: ["comms-journey-audience-today", journey.id, viewIds],
    enabled: segments.length > 0,
    queryFn: () => invokeJourneyActions<{ total: number; excluded?: number; opted_out?: number }>({ action: "audience-preview", audience_config: journey.audience_config, journey_id: journey.id }),
  });
  const { data: periods = [] } = useQuery({
    queryKey: ["comms-journey-audience-periods", viewIds],
    enabled: viewIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("list_views").select("id, name, filters").in("id", viewIds);
      if (error) throw error;
      return (data ?? []).flatMap((v) => {
        const f = v.filters as unknown;
        const conditions = Array.isArray(f) ? f : ((f as { conditions?: unknown[] } | null)?.conditions ?? []);
        return movingPeriods(conditions as Parameters<typeof movingPeriods>[0]).map((p) => `${v.name} — ${p}`);
      });
    },
  });

  const reentry = journey.reentry ?? "never";
  const locked = journey.status === "active" || journey.approval_status === "pending";
  const save = useMutation({
    mutationFn: async (value: string) => {
      const { data, error } = await supabase.from("comms_journeys").update({ reentry: value }).eq("id", journey.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Only the journey's creator or a full-access user can change this");
    },
    onSuccess: () => {
      toast.success(journey.approval_status === "approved" ? "Saved — this journey needs approval again" : "Saved");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Audience today</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {segments.length === 0 ? (
          <p className="text-muted-foreground">No audience chosen yet. Use Edit on the journey.</p>
        ) : todayError ? (
          <p className="text-destructive">Could not count the audience: {(todayError as Error).message}</p>
        ) : (
          <p>
            <span className="text-lg font-semibold tabular-nums">{today ? today.total : "…"}</span> patient{today?.total === 1 ? "" : "s"} match today
            {today?.excluded ? `, ${today.excluded} excluded` : ""}{today?.opted_out ? `, ${today.opted_out} opted out` : ""}.
          </p>
        )}
        {periods.map((p) => <p key={p} className="text-xs text-muted-foreground">{p}</p>)}
        {journey.schedule && <p className="text-xs text-muted-foreground">Each scheduled run takes in whoever matches on that day. Activating does not enrol anyone straight away.</p>}
        <div>
          <Label>Patients can enter again</Label>
          <Select value={reentry} disabled={locked || save.isPending} onValueChange={(v) => save.mutate(v)}>
            <SelectTrigger className="mt-1 sm:w-56" aria-label="Patients can enter again"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="never">Never (once only)</SelectItem>
              <SelectItem value="yearly">Once a year (for example birthdays)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------ exclusions ------------------------------ */

type ExclusionRow = {
  id: string;
  patient_id: string;
  reason: string | null;
  excluded_at: string;
  patients: { first_name: string | null; last_name: string | null; phone: string | null } | null;
};

function ExclusionsCard({ journeyId }: { journeyId: string }) {
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [reason, setReason] = useState("");
  const key = ["comms-journey-exclusions", journeyId];

  const { data: rows = [], error } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comms_journey_exclusions")
        .select("id, patient_id, reason, excluded_at, patients(first_name, last_name, phone)")
        .eq("journey_id", journeyId)
        .order("excluded_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ExclusionRow[];
    },
  });

  // Commas and brackets would break the filter syntax, so they are dropped from the search.
  const q = term.trim().replace(/[,()%]/g, "");
  const { data: matches = [] } = useQuery({
    queryKey: ["comms-exclusion-search", q],
    enabled: q.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("id, first_name, last_name, phone")
        .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%`)
        .order("first_name")
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });
  const excluded = new Set(rows.map((r) => r.patient_id));

  const { data: optOuts } = useQuery({
    queryKey: ["comms-opt-out-count"],
    queryFn: async () => (await supabase.from("comms_whatsapp_opt_outs").select("phone_last10", { count: "exact", head: true })).count ?? 0,
  });

  const add = useMutation({
    mutationFn: async (patientId: string) => {
      const { error } = await supabase.from("comms_journey_exclusions").insert({ journey_id: journeyId, patient_id: patientId, reason: reason.trim() || null });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Patient excluded from this journey"); setTerm(""); setReason(""); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("comms_journey_exclusions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Exclusion removed"); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Excluded patients ({rows.length})</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">
          Excluded patients are not enrolled, messaged or added to an ad audience by this journey.{" "}
          {optOuts !== undefined && <>Separately, {optOuts} number{optOuts === 1 ? " has" : "s have"} <Link className="text-primary hover:underline" to="/communications/whatsapp/opt-outs">opted out of WhatsApp</Link> and are skipped by every journey.</>}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Search patient to exclude" placeholder="Search name or phone" value={term} onChange={(e) => setTerm(e.target.value)} />
          <Input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {q.length >= 2 && (
          <ul className="divide-y rounded-md border">
            {matches.length === 0 && <li className="p-2 text-muted-foreground">No patients found.</li>}
            {matches.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 p-2">
                <span className="min-w-0 truncate">{patientName(p)} <span className="text-muted-foreground">{p.phone}</span></span>
                <Button size="sm" variant="outline" disabled={excluded.has(p.id) || add.isPending} onClick={() => add.mutate(p.id)}>
                  <UserMinus className="mr-1 h-3.5 w-3.5" /> {excluded.has(p.id) ? "Excluded" : "Exclude"}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error ? (
          <p className="text-destructive">Could not load exclusions: {(error as Error).message}</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground">No one is excluded.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 p-2">
                <span className="min-w-0">
                  <span className="block truncate">{patientName(r.patients)} <span className="text-muted-foreground">{r.patients?.phone}</span></span>
                  <span className="block truncate text-xs text-muted-foreground">{r.reason || "No reason given"} · {when(r.excluded_at)}</span>
                </span>
                <Button size="icon" variant="ghost" aria-label={`Remove exclusion for ${patientName(r.patients)}`} disabled={remove.isPending} onClick={() => remove.mutate(r.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------------------- cost and activity --------------------------- */

function CostCard({ journey }: { journey: Journey }) {
  const hasAds = journey.canvas_data?.nodes?.some((n) => n.type === "meta_ad");
  const { data } = useQuery({
    queryKey: ["comms-journey-cost", journey.id],
    queryFn: async () => {
      const [sent, settings] = await Promise.all([
        supabase.from("comms_journey_message_log").select("id", { count: "exact", head: true })
          .eq("journey_id", journey.id).eq("channel", "whatsapp").not("status", "in", "(failed,undelivered,skipped,queued)"),
        supabase.from("comms_agent_settings").select("cost_per_message").limit(1).maybeSingle(),
      ]);
      if (sent.error) throw sent.error;
      return { sent: sent.count ?? 0, rate: Number(settings.data?.cost_per_message ?? DEFAULT_AGENT_SETTINGS.cost_per_message) };
    },
  });
  const spend = useMutation({
    mutationFn: () => invokeJourneyActions<{ spend_total: number; warning: string | null }>({ action: "meta-spend", journey_id: journey.id, force: true }),
    onSuccess: (r) => { if (r.warning) toast.error(r.warning); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Cost estimate</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p><span className="text-muted-foreground">Messages sent:</span> {data?.sent ?? "—"}</p>
        <p><span className="text-muted-foreground">WhatsApp estimate:</span> {data ? inr(data.sent * data.rate) : "—"} {data && <span className="text-xs text-muted-foreground">({inr(data.rate)} each, set in Agentic Marketing › Guardrails)</span>}</p>
        {hasAds && (
          <>
            <p><span className="text-muted-foreground">Meta spend on linked ad sets:</span> {spend.data ? inr(spend.data.spend_total) : "not loaded"}</p>
            <Button size="sm" variant="outline" disabled={spend.isPending} onClick={() => spend.mutate()}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${spend.isPending ? "animate-spin" : ""}`} /> Get Meta spend
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityCard({ journey }: { journey: Journey }) {
  const { nameOf } = useJourneyStaff();
  const { data: messages } = useQuery({
    queryKey: ["comms-journey-activity", journey.id],
    queryFn: async () => {
      const edge = (ascending: boolean) =>
        supabase.from("comms_journey_message_log").select("sent_at", { count: "exact" })
          .eq("journey_id", journey.id).eq("channel", "whatsapp").order("sent_at", { ascending }).limit(1);
      const [first, latest] = await Promise.all([edge(true), edge(false)]);
      if (first.error) throw first.error;
      return { first: first.data?.[0]?.sent_at ?? null, latest: latest.data?.[0]?.sent_at ?? null, total: first.count ?? 0 };
    },
  });

  const events: [string, string][] = [["Created", `${when(journey.created_at)}${journey.created_by ? ` by ${nameOf(journey.created_by)}` : ""}`]];
  if (journey.submitted_at) events.push(["Submitted for approval", when(journey.submitted_at)]);
  if (journey.approval_status === "approved" && journey.approved_at) events.push(["Approved", `${when(journey.approved_at)} by ${nameOf(journey.approver_id)}`]);
  if (journey.approval_status === "rejected") events.push(["Rejected", journey.rejection_reason || "No reason recorded"]);
  if (journey.start_date || journey.end_date) events.push(["Campaign window", `${when(journey.start_date)} → ${when(journey.end_date)}`]);
  if (messages?.first) events.push(["First message", when(messages.first)], ["Latest message", `${when(messages.latest)} (${messages.total} in total)`]);
  events.push(["Status now", journey.status]);

  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Activity</CardTitle></CardHeader>
      <CardContent>
        <dl className="space-y-2 text-sm">
          {events.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 border-l-2 border-primary/30 pl-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function JourneySettingsTab({
  journey, unsaved, onSubmit, onEditSchedule,
}: {
  journey: Journey;
  unsaved: boolean;
  onSubmit: () => void;
  onEditSchedule: () => void;
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ApprovalCard journey={journey} unsaved={unsaved} onSubmit={onSubmit} />
      <ScheduleCard journey={journey} onEdit={onEditSchedule} />
      <AudienceCard journey={journey} />
      <ExclusionsCard journeyId={journey.id} />
      <CampaignCard journey={journey} />
      <CostCard journey={journey} />
      <ActivityCard journey={journey} />
    </div>
  );
}
