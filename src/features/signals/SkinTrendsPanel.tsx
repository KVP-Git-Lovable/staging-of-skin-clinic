import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bookmark, BookmarkCheck, Copy, ExternalLink, Loader2, MapPin, ShieldCheck, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getRunTrends, runSkinTrends, setTrendState } from "./api";
import type { Direction, Reliability, Tone, TrendRow } from "./types";

const EXAMPLES = [
  "Which skin concerns are rising in Mangalore this month?",
  "What are people in Karnataka worried about for skin and hair this season?",
  "Fungal infections, acne and sun protection: what is trending on the coast?",
];
const RELIABILITY_STYLE: Record<Reliability, string> = {
  high: "bg-emerald-100 text-emerald-800 border-emerald-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};
const REGION_LABEL = { mangalore: "Mangalore", udupi: "Udupi", karnataka: "Karnataka", south_india: "South India", india: "India-wide" } as const;
const TONE_STYLE: Record<Tone, string> = { worried: "bg-amber-400", frustrated: "bg-rose-400", neutral: "bg-slate-300", positive: "bg-emerald-400" };
const DIRECTION: Record<Direction, { label: string; Icon: typeof ArrowUpRight; cls: string }> = {
  rising: { label: "Rising", Icon: ArrowUpRight, cls: "text-emerald-700" },
  steady: { label: "Steady", Icon: ArrowRight, cls: "text-slate-600" },
  falling: { label: "Falling", Icon: ArrowDownRight, cls: "text-rose-700" },
};

function ToneBar({ tone, total }: { tone: TrendRow["tone"]; total: number }) {
  if (!total) return null;
  return (
    <div className="space-y-1">
      <div className="flex h-2 overflow-hidden rounded-full bg-muted">
        {(Object.keys(TONE_STYLE) as Tone[]).map((t) => (tone[t] ? <div key={t} className={TONE_STYLE[t]} style={{ width: `${(tone[t] / total) * 100}%` }} title={`${t}: ${tone[t]}`} /> : null))}
      </div>
      <p className="text-xs text-muted-foreground">
        {(Object.keys(TONE_STYLE) as Tone[]).filter((t) => tone[t]).map((t) => `${tone[t]} ${t}`).join(" · ")} (tone of coverage)
      </p>
    </div>
  );
}

function TrendCard({ t, onChanged }: { t: TrendRow; onChanged: () => void }) {
  const state = useMutation({
    mutationFn: (next: "new" | "saved" | "dismissed") => setTrendState(t.id, next),
    onSuccess: onChanged,
    onError: (e: Error) => toast.error(e.message),
  });
  const d = DIRECTION[t.direction];
  const total = Object.values(t.tone ?? {}).reduce((a, b) => a + b, 0);
  const copyText = [t.topic, `${d.label} · ${t.mentions} mentions · ${REGION_LABEL[t.region]}`, t.why_now, t.campaign_angle && `Angle: ${t.campaign_angle}`, ...t.sources.map((x) => x.link)].filter(Boolean).join("\n");
  return (
    <Card className={t.state === "dismissed" ? "opacity-50" : ""}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              #{t.rank}
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{REGION_LABEL[t.region]}{t.local_mentions ? ` · ${t.local_mentions} local` : ""}</span>
              {t.mix && <span>{t.mix.news} news · {t.mix.blog} blog{t.mix.blog === 1 ? "" : "s"}</span>}
            </p>
            <h3 className="text-base font-semibold leading-snug">{t.topic}</h3>
            <p className={`inline-flex items-center gap-1 text-sm font-medium ${d.cls}`}><d.Icon className="h-4 w-4" />{d.label} · {t.mentions} mention{t.mentions === 1 ? "" : "s"}</p>
          </div>
          <Badge variant="outline" className={RELIABILITY_STYLE[t.reliability]} title={t.reliability_reason ?? ""}>
            <ShieldCheck className="mr-1 h-3 w-3" />{t.reliability[0].toUpperCase() + t.reliability.slice(1)} · {t.score}
          </Badge>
        </div>
        <ToneBar tone={t.tone} total={total} />
        {t.why_now && <p className="text-sm"><span className="font-medium">Why now: </span>{t.why_now}</p>}
        {t.campaign_angle && <p className="text-sm"><span className="font-medium">Campaign angle: </span>{t.campaign_angle}</p>}
        {t.examples.map((q) => <blockquote key={q} className="border-l-2 border-primary/40 pl-3 text-sm italic text-muted-foreground">“{q}”</blockquote>)}
        {t.reliability_reason && <p className="text-xs text-muted-foreground">Reliability: {t.reliability_reason}.</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {t.sources.map((x) => (
            <a key={x.link} href={x.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <ExternalLink className="h-3 w-3" />{x.domain}{x.published ? ` · ${format(new Date(x.published), "d MMM yyyy")}` : ""}
            </a>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant={t.state === "saved" ? "secondary" : "outline"} onClick={() => state.mutate(t.state === "saved" ? "new" : "saved")} disabled={state.isPending}>
            {t.state === "saved" ? <BookmarkCheck className="mr-1 h-3.5 w-3.5" /> : <Bookmark className="mr-1 h-3.5 w-3.5" />}{t.state === "saved" ? "Saved" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => state.mutate(t.state === "dismissed" ? "new" : "dismissed")} disabled={state.isPending}>
            <X className="mr-1 h-3.5 w-3.5" />{t.state === "dismissed" ? "Restore" : "Dismiss"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(copyText); toast.success("Copied"); }}><Copy className="mr-1 h-3.5 w-3.5" />Copy</Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SkinTrendsPanel() {
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState("");
  const [days, setDays] = useState("30");
  const [runId, setRunId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const current = useQuery({ queryKey: ["signal-trends", runId], queryFn: () => getRunTrends(runId!), enabled: !!runId });
  const run = useMutation({
    mutationFn: () => runSkinTrends({ prompt: prompt.trim(), days: Number(days) }),
    onSuccess: (r) => { setRunId(r.run_id); setNotes(r.notes ?? []); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight md:text-2xl"><Sparkles className="h-6 w-6 text-primary" /> Skin trends · Mangalore &amp; Karnataka</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Shows which skin and hair concerns are being talked about in local and health news, whether coverage is worried or positive, and what
          the season suggests. Results are counts of topics, never people: no names, handles or contact details are collected, and requests to
          find individuals are refused.
        </p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">What do you want to know?</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1200} placeholder={EXAMPLES[0]} />
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => <button key={ex} type="button" onClick={() => setPrompt(ex)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted">{ex}</button>)}
          </div>
          <div className="max-w-xs space-y-1">
            <Label className="text-xs">Time window</Label>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="14">Last 14 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="60">Last 60 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => run.mutate()} disabled={run.isPending}>
              {run.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {run.isPending ? "Reading coverage…" : "Find skin trends"}
            </Button>
            {run.isPending && <span className="text-xs text-muted-foreground">Usually under a minute.</span>}
          </div>
        </CardContent>
      </Card>
      {notes.length > 0 && <Card className="border-dashed"><CardContent className="space-y-1 py-3 text-xs text-muted-foreground">{notes.map((n) => <p key={n}>{n}</p>)}</CardContent></Card>}
      {runId && (current.isLoading
        ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>
        : !(current.data ?? []).length ? <p className="py-10 text-center text-sm text-muted-foreground">No verified skin trends for this search.</p>
        : <div className="space-y-3">{current.data!.map((t) => <TrendCard key={t.id} t={t} onChanged={() => qc.invalidateQueries({ queryKey: ["signal-trends"] })} />)}</div>)}
    </div>
  );
}
