import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Copy, Download, ExternalLink, Loader2, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { consentRequestText } from "../../../supabase/functions/_shared/signals-core";
import { findLeads, leadCandidates, listLeads, removeLead, setLeadStatus } from "./api";
import type { LeadRow, LeadStatus } from "./types";

const STATUS_LABEL: Record<LeadStatus, string> = { not_contacted: "Not contacted", consent_requested: "Consent requested", consented: "Consented", declined: "Declined", unsubscribed: "Unsubscribed" };
const STATUS_STYLE: Record<LeadStatus, string> = {
  not_contacted: "bg-slate-100 text-slate-700 border-slate-200", consent_requested: "bg-amber-100 text-amber-800 border-amber-200",
  consented: "bg-emerald-100 text-emerald-800 border-emerald-200", declined: "bg-red-100 text-red-800 border-red-200", unsubscribed: "bg-red-100 text-red-800 border-red-200",
};
const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

function exportConsented(rows: LeadRow[]) {
  const ok = rows.filter((l) => l.status === "consented");
  if (!ok.length) { toast.error("No consented leads to export yet."); return; }
  const head = ["Name", "Role", "Company", "Email", "Phone", "Source", "Consent given"];
  const body = ok.map((l) => [l.name, l.role, l.company, l.email ?? "", l.phone ?? "", l.source_url ?? "", l.consent_at ?? ""].map(csvCell).join(","));
  const url = URL.createObjectURL(new Blob(["﻿" + [head.map(csvCell).join(","), ...body].join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `consented-signal-leads-${format(new Date(), "yyyy-MM-dd")}.csv`; a.click(); URL.revokeObjectURL(url);
}

function LeadCard({ l, onChanged }: { l: LeadRow; onChanged: () => void }) {
  const status = useMutation({ mutationFn: (s: LeadStatus) => setLeadStatus(l.id, s), onSuccess: onChanged, onError: (e: Error) => toast.error(e.message) });
  const remove = useMutation({ mutationFn: () => removeLead(l.id), onSuccess: () => { toast.success("Removed and added to the do-not-contact list"); onChanged(); }, onError: (e: Error) => toast.error(e.message) });
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-semibold leading-snug">{l.name}</h3>
            <p className="text-sm text-muted-foreground">{l.role}, {l.company}</p>
          </div>
          <Badge variant="outline" className={STATUS_STYLE[l.status]}>{STATUS_LABEL[l.status]}</Badge>
        </div>
        <p className="text-sm">{[l.email, l.phone].filter(Boolean).join(" · ") || <span className="text-muted-foreground">No published business contact found</span>}</p>
        <p className="text-xs text-muted-foreground">
          Why this lead exists: “{l.source_sentence}”{l.reported_platform ? ` (reported as posted on ${l.reported_platform})` : ""}.{" "}
          {l.source_url && <a href={l.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3" />{l.source_site ?? "source"}</a>}
          {" "}Deleted automatically on {format(new Date(l.retain_until), "d MMM yyyy")} unless consent is recorded.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Select value={l.status} onValueChange={(v) => status.mutate(v as LeadStatus)} disabled={status.isPending}>
            <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(STATUS_LABEL) as LeadStatus[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(consentRequestText(l, "Our team")); toast.success("Permission request copied. Send it yourself, then mark it as requested."); }}>
            <Copy className="mr-1 h-3.5 w-3.5" />Copy permission request
          </Button>
          <Button size="sm" variant="ghost" onClick={() => remove.mutate()} disabled={remove.isPending}><Trash2 className="mr-1 h-3.5 w-3.5" />Remove and never contact</Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LeadsPanel() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<string[]>([]);
  const leads = useQuery({ queryKey: ["signal-leads"], queryFn: listLeads });
  const refresh = () => qc.invalidateQueries({ queryKey: ["signal-leads"] });
  const find = useMutation({
    mutationFn: async () => {
      const c = await leadCandidates();
      if (!c.signal_ids.length && !c.market_ids.length) throw new Error("No signals with a named person and role, and no businesses with a listed team, yet. Run Find Signals or the market map first.");
      return findLeads(c);
    },
    onSuccess: (r) => { setNotes(r.notes ?? []); const s = r.stats as { created?: number }; toast.success(`${s.created ?? 0} new signal lead${s.created === 1 ? "" : "s"}`); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = leads.data ?? [];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight md:text-2xl"><UserCheck className="h-6 w-6 text-primary" /> Signal leads, consent first</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Turns signals into leads: a person named in a professional role, plus the business email or phone their organisation publishes on its own website.
          Details come from public articles and company sites, never from social media pages. Nobody is contacted from here: copy the permission request,
          send it yourself, and record the answer. Only consented leads can be exported. Private individuals and anything about someone&apos;s health are never stored.
        </p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Find leads from your latest signals</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button onClick={() => find.mutate()} disabled={find.isPending}>
            {find.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserCheck className="mr-2 h-4 w-4" />}
            {find.isPending ? "Reading company websites…" : "Find leads"}
          </Button>
          <Button variant="outline" onClick={() => exportConsented(rows)}><Download className="mr-1 h-4 w-4" />Export consented ({rows.filter((l) => l.status === "consented").length})</Button>
          {find.isPending && <span className="text-xs text-muted-foreground">Up to two minutes.</span>}
        </CardContent>
      </Card>
      {notes.length > 0 && <Card className="border-dashed"><CardContent className="space-y-1 py-3 text-xs text-muted-foreground">{notes.map((n) => <p key={n}>{n}</p>)}</CardContent></Card>}
      {leads.isLoading ? <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-28 w-full" />)}</div>
        : !rows.length ? <p className="py-10 text-center text-sm text-muted-foreground">No signal leads yet.</p>
        : <div className="space-y-3">{rows.map((l) => <LeadCard key={l.id} l={l} onChanged={refresh} />)}</div>}
    </div>
  );
}
