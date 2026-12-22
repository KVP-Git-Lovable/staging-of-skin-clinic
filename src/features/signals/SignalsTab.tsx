import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { Bookmark, BookmarkCheck, Copy, ExternalLink, Loader2, Radar, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getRunSignals, listRuns, listSaved, runSignals, setSignalState } from "./api";
import type { Reliability, SignalRow, SignalRunRow } from "./types";
import SkinTrendsPanel from "./SkinTrendsPanel";
import SocialBuzzPanel from "./SocialBuzzPanel";
import MarketMapPanel from "./MarketMapPanel";
import LeadsPanel from "./LeadsPanel";
import FindSignalsButton from "./FindSignalsButton";
import AllSignalsPanel from "./AllSignalsPanel";
import SourceOptions from "./SourceOptions";
import { loadFindState, type FindState } from "./findSignals";

const EXAMPLES = [
  "Dermatology and aesthetic clinic chains expanding in South India",
  "Skin-care and cosmetic brands in India launching new treatments or clinics",
  "Health-care companies in Karnataka announcing new skin or hair services",
];

const RELIABILITY_STYLE: Record<Reliability, string> = {
  high: "bg-emerald-100 text-emerald-800 border-emerald-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

function SignalCard({ s, onChanged }: { s: SignalRow; onChanged: () => void }) {
  const state = useMutation({
    mutationFn: (next: "new" | "saved" | "dismissed") => setSignalState(s.id, next),
    onSuccess: onChanged,
    onError: (e: Error) => toast.error(e.message),
  });
  const who = [s.person, s.designation].filter(Boolean).join(", ");
  const copyText = [s.headline, who && `Contact: ${who}`, s.company && `Company: ${s.company}`, s.region && `Region: ${s.region}`, `Signal: ${s.pain_point}`, `Evidence: "${s.evidence}"`, ...s.sources.map((x) => x.link)].filter(Boolean).join("\n");

  return (
    <Card className={s.state === "dismissed" ? "opacity-50" : ""}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">#{s.rank}{s.company ? ` · ${s.company}` : ""}{s.region ? ` · ${s.region}` : ""}</p>
            <h3 className="text-base font-semibold leading-snug">{s.headline}</h3>
            {who && <p className="text-sm text-muted-foreground">{who}</p>}
          </div>
          <Badge variant="outline" className={RELIABILITY_STYLE[s.reliability]} title={s.reliability_reason ?? ""}>
            <ShieldCheck className="mr-1 h-3 w-3" />{s.reliability[0].toUpperCase() + s.reliability.slice(1)} · {s.score}
          </Badge>
        </div>
        <p className="text-sm">{s.pain_point}</p>
        <blockquote className="border-l-2 border-primary/40 pl-3 text-sm italic text-muted-foreground">“{s.evidence}”</blockquote>
        {s.why_it_matters && <p className="text-sm"><span className="font-medium">Why it matters: </span>{s.why_it_matters}</p>}
        {s.reliability_reason && <p className="text-xs text-muted-foreground">Reliability: {s.reliability_reason}.</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {s.sources.map((x) => (
            <a key={x.link} href={x.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <ExternalLink className="h-3 w-3" />{x.domain}{x.published ? ` · ${format(new Date(x.published), "d MMM yyyy")}` : ""}
            </a>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant={s.state === "saved" ? "secondary" : "outline"} onClick={() => state.mutate(s.state === "saved" ? "new" : "saved")} disabled={state.isPending}>
            {s.state === "saved" ? <BookmarkCheck className="mr-1 h-3.5 w-3.5" /> : <Bookmark className="mr-1 h-3.5 w-3.5" />}{s.state === "saved" ? "Saved" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => state.mutate(s.state === "dismissed" ? "new" : "dismissed")} disabled={state.isPending}>
            <X className="mr-1 h-3.5 w-3.5" />{s.state === "dismissed" ? "Restore" : "Dismiss"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(copyText); toast.success("Copied"); }}>
            <Copy className="mr-1 h-3.5 w-3.5" />Copy
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function SignalList({ signals, loading, onChanged, empty }: { signals: SignalRow[]; loading: boolean; onChanged: () => void; empty: string }) {
  if (loading) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>;
  if (!signals.length) return <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return <div className="space-y-3">{signals.map((s) => <SignalCard key={s.id} s={s} onChanged={onChanged} />)}</div>;
}

function NewsSignals() {
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [days, setDays] = useState("auto");
  const [region, setRegion] = useState("");
  const [feeds, setFeeds] = useState("");
  const [runId, setRunId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [tab, setTab] = useState("search");

  const runs = useQuery({ queryKey: ["signal-runs"], queryFn: async () => (await listRuns()).filter((r) => !r.filters?.mode) });
  const current = useQuery({ queryKey: ["signal-run", runId], queryFn: () => getRunSignals(runId!), enabled: !!runId });
  const saved = useQuery({ queryKey: ["signals-saved"], queryFn: listSaved });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["signal-run"] }); qc.invalidateQueries({ queryKey: ["signals-saved"] }); };

  const run = useMutation({
    mutationFn: () => runSignals({
      prompt, region: region.trim() || undefined, days: days === "auto" ? undefined : Number(days),
      extra_feeds: feeds.split(/\s+/).map((f) => f.trim()).filter(Boolean),
    }),
    onSuccess: (r) => { setRunId(r.run_id); setNotes(r.notes ?? []); qc.invalidateQueries({ queryKey: ["signal-runs"] }); },
    onError: (e: Error) => { toast.error(e.message); qc.invalidateQueries({ queryKey: ["signal-runs"] }); },
  });

  const openRun = (r: SignalRunRow) => { setRunId(r.id); setNotes(r.stats?.notes ?? []); setPrompt(r.prompt); };
  const canRun = prompt.trim().length >= 8 && !run.isPending;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight md:text-2xl"><Radar className="h-6 w-6 text-primary" /> Triggers &amp; Signals</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Describe what you are looking for in plain words. This reads recent business news, pulls out the signals that match, checks every quote
          against the article, and shows the top 10 with a reliability score. It never sends or creates anything, and it does not collect
          private people&apos;s phone numbers, emails or social profiles.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="search">Search</TabsTrigger>
          <TabsTrigger value="saved">Saved{saved.data?.length ? ` (${saved.data.length})` : ""}</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="search" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">What are you looking for?</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1200} placeholder={EXAMPLES[0]} />
              <div className="flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => setPrompt(ex)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted">{ex}</button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Time window</Label>
                  <Select value={days} onValueChange={setDays}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Let the AI decide</SelectItem>
                      <SelectItem value="7">Last 7 days</SelectItem>
                      <SelectItem value="30">Last 30 days</SelectItem>
                      <SelectItem value="90">Last 90 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Region (optional)</Label>
                  <Input className="h-9" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="e.g. South India" maxLength={80} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Extra news feeds (optional, one link per line)</Label>
                  <Textarea rows={1} className="min-h-9" value={feeds} onChange={(e) => setFeeds(e.target.value)} placeholder="https://example.com/feed" />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Button onClick={() => run.mutate()} disabled={!canRun}>
                  {run.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Radar className="mr-2 h-4 w-4" />}
                  {run.isPending ? "Reading the news…" : "Find signals"}
                </Button>
                {run.isPending && <span className="text-xs text-muted-foreground">This usually takes under a minute: reading feeds, then articles, then checking quotes.</span>}
              </div>
            </CardContent>
          </Card>

          {notes.length > 0 && (
            <Card className="border-dashed"><CardContent className="space-y-1 py-3 text-xs text-muted-foreground">{notes.map((n) => <p key={n}>{n}</p>)}</CardContent></Card>
          )}
          {runId && <SignalList signals={current.data ?? []} loading={current.isLoading} onChanged={refresh} empty="No verified signals for this search." />}
        </TabsContent>

        <TabsContent value="saved" className="mt-4">
          <SignalList signals={saved.data ?? []} loading={saved.isLoading} onChanged={refresh} empty="Nothing saved yet. Use Save on a signal to keep it here." />
        </TabsContent>

        <TabsContent value="history" className="mt-4 space-y-2">
          {runs.isLoading ? <Skeleton className="h-24 w-full" /> : !(runs.data ?? []).length ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No searches yet.</p>
          ) : (runs.data ?? []).map((r) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.prompt}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })} · {r.status === "done" ? `${r.stats?.shown ?? 0} signals` : r.status === "failed" ? `failed: ${r.error ?? "error"}` : "running"}
                  </p>
                </div>
                {r.status === "done" && (
                  <Button size="sm" variant="outline" onClick={() => { openRun(r); setTab("search"); }}>View</Button>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function SignalsTab() {
  const [mode, setMode] = useState<"news" | "skin" | "buzz" | "market" | "leads">("skin");
  const [findState, setFindState] = useState<FindState>(() => loadFindState());
  return (
    <div className="space-y-4">
      <FindSignalsButton state={findState} onChange={setFindState} />
      <AllSignalsPanel state={findState} onOpen={setMode} onHide={() => setFindState((s) => ({ ...s, open: false }))} />
      <div className="inline-flex rounded-md border p-0.5 text-sm">
        {([["news", "News signals"], ["skin", "Skin trends"], ["buzz", "Social buzz"], ["market", "Skin market map"], ["leads", "Signal leads"]] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setMode(id)}
            className={`rounded px-3 py-1.5 ${mode === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>{label}</button>
        ))}
      </div>
      {mode === "news" ? <NewsSignals /> : mode === "skin" ? <SkinTrendsPanel /> : mode === "buzz" ? <SocialBuzzPanel /> : mode === "market" ? <MarketMapPanel /> : <LeadsPanel />}
      <SourceOptions />
    </div>
  );
}
