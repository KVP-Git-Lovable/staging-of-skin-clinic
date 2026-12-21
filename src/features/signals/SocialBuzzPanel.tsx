import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Bookmark, BookmarkCheck, Copy, ExternalLink, Loader2, MapPin, Megaphone, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getRunBuzz, runSocialBuzz, setBuzzState } from "./api";
import type { BuzzRow, BuzzScope, Platform, Reliability } from "./types";

const EXAMPLES = [
  "Skin and hair concerns that celebrities and doctors are talking about on social media",
  "Acne, pigmentation and hair-fall conversations reported in the news",
  "Sun protection and monsoon skin problems people are posting about",
];
const RELIABILITY_STYLE: Record<Reliability, string> = {
  high: "bg-emerald-100 text-emerald-800 border-emerald-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};
const REGION_LABEL = { mangalore: "Mangalore", udupi: "Udupi", karnataka: "Karnataka", south_india: "South India", india: "India-wide" } as const;
const PLATFORM_LABEL: Record<Platform, string> = { instagram: "Instagram", linkedin: "LinkedIn", facebook: "Facebook", x: "X (Twitter)", youtube: "YouTube", whatsapp: "WhatsApp", none: "No platform named" };

function BuzzCard({ b, onChanged }: { b: BuzzRow; onChanged: () => void }) {
  const state = useMutation({ mutationFn: (next: "new" | "saved" | "dismissed") => setBuzzState(b.id, next), onSuccess: onChanged, onError: (e: Error) => toast.error(e.message) });
  const publishers = [...new Set(b.sources.map((s) => s.domain))].join(", ");
  const copyText = [b.topic, b.platform !== "none" && `Source: ${PLATFORM_LABEL[b.platform]}, as reported by ${publishers}`, b.why_now, b.campaign_angle && `Angle: ${b.campaign_angle}`, ...b.sources.map((x) => x.link)].filter(Boolean).join("\n");
  return (
    <Card className={b.state === "dismissed" ? "opacity-50" : ""}>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
              #{b.rank}
              <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{REGION_LABEL[b.region]}</span>
              <span>{b.mentions} article{b.mentions === 1 ? "" : "s"} · {b.outlets} outlet{b.outlets === 1 ? "" : "s"}</span>
            </p>
            <h3 className="text-base font-semibold leading-snug">{b.topic}</h3>
            <p className="text-sm">
              <Badge variant="secondary" className="mr-2">{b.source === "direct" ? `Direct post on ${PLATFORM_LABEL[b.platform]}` : b.platform === "none" ? "No platform named" : `Source: ${PLATFORM_LABEL[b.platform]}`}</Badge>
              {b.platform !== "none" && b.source !== "direct" && <span className="text-muted-foreground">as reported by {publishers}</span>}
            </p>
            {b.figure_role && <p className="text-xs text-muted-foreground">About: {b.figure_role}</p>}
          </div>
          <Badge variant="outline" className={RELIABILITY_STYLE[b.reliability]} title={b.reliability_reason ?? ""}>
            <ShieldCheck className="mr-1 h-3 w-3" />{b.reliability[0].toUpperCase() + b.reliability.slice(1)} · {b.score}
          </Badge>
        </div>
        {b.why_now && <p className="text-sm"><span className="font-medium">Why now: </span>{b.why_now}</p>}
        {b.campaign_angle && <p className="text-sm"><span className="font-medium">Campaign angle: </span>{b.campaign_angle}</p>}
        {b.examples.map((q) => <blockquote key={q} className="border-l-2 border-primary/40 pl-3 text-sm italic text-muted-foreground">“{q}”</blockquote>)}
        {b.quote_withheld && <p className="text-xs text-muted-foreground">Some quotes are withheld because they name a person. Open the article to read it.</p>}
        <p className="text-xs text-muted-foreground">{b.source === "direct" ? "Public post from a business page, found by web search. No platform page was opened and personal accounts are skipped." : "Reported by news; not checked on the platform."} {b.reliability_reason ? `Reliability: ${b.reliability_reason}.` : ""}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {b.sources.map((x) => (
            <a key={x.link} href={x.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <ExternalLink className="h-3 w-3" />{x.domain}{x.published ? ` · ${format(new Date(x.published), "d MMM yyyy")}` : ""}
            </a>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant={b.state === "saved" ? "secondary" : "outline"} onClick={() => state.mutate(b.state === "saved" ? "new" : "saved")} disabled={state.isPending}>
            {b.state === "saved" ? <BookmarkCheck className="mr-1 h-3.5 w-3.5" /> : <Bookmark className="mr-1 h-3.5 w-3.5" />}{b.state === "saved" ? "Saved" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => state.mutate(b.state === "dismissed" ? "new" : "dismissed")} disabled={state.isPending}>
            <X className="mr-1 h-3.5 w-3.5" />{b.state === "dismissed" ? "Restore" : "Dismiss"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(copyText); toast.success("Copied"); }}><Copy className="mr-1 h-3.5 w-3.5" />Copy</Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SocialBuzzPanel() {
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState("");
  // This clinic copy looks at skin concerns only.
  const scope: BuzzScope = "skin";
  const [days, setDays] = useState("30");
  const [platform, setPlatform] = useState("all");
  const [runId, setRunId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const current = useQuery({ queryKey: ["signal-buzz", runId], queryFn: () => getRunBuzz(runId!), enabled: !!runId });
  const run = useMutation({
    mutationFn: () => runSocialBuzz({ prompt: prompt.trim(), scope, days: Number(days) }),
    onSuccess: (r) => { setRunId(r.run_id); setNotes(r.notes ?? []); },
    onError: (e: Error) => toast.error(e.message),
  });
  const [source, setSource] = useState("all");
  const shown = useMemo(() => (current.data ?? []).filter((b) => (platform === "all" || b.platform === platform) && (source === "all" || (b.source ?? "news") === source)), [current.data, platform, source]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight md:text-2xl"><Megaphone className="h-6 w-6 text-primary" /> Social buzz, as reported by news</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Finds skin and hair concern stories where a published article says a post was made on Instagram, LinkedIn, Facebook and similar
          platforms, and tags that platform as the source. It reads news sites only. It never visits the platforms, and it does not collect names,
          handles, phone numbers or emails. Requests to find individuals are refused.
        </p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">What do you want to know?</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1200} placeholder={EXAMPLES[0]} />
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => <button key={ex} type="button" onClick={() => setPrompt(ex)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted">{ex}</button>)}
          </div>
          <div className="max-w-xs">
            <div className="space-y-1">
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
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => run.mutate()} disabled={run.isPending}>
              {run.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Megaphone className="mr-2 h-4 w-4" />}
              {run.isPending ? "Reading the news…" : "Find social buzz"}
            </Button>
            {run.isPending && <span className="text-xs text-muted-foreground">Usually under a minute.</span>}
          </div>
        </CardContent>
      </Card>
      {notes.length > 0 && <Card className="border-dashed"><CardContent className="space-y-1 py-3 text-xs text-muted-foreground">{notes.map((n) => <p key={n}>{n}</p>)}</CardContent></Card>}
      {runId && (
        <div className="flex flex-wrap gap-3">
        <div className="max-w-xs space-y-1">
          <Label className="text-xs">Source</Label>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger className="h-9 w-48"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="news">Reported by news</SelectItem><SelectItem value="direct">Direct public posts</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="max-w-xs space-y-1">
          <Label className="text-xs">Show platform</Label>
          <Select value={platform} onValueChange={setPlatform}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              {(Object.keys(PLATFORM_LABEL) as Platform[]).map((p) => <SelectItem key={p} value={p}>{PLATFORM_LABEL[p]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        </div>
      )}
      {runId && (current.isLoading
        ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 w-full" />)}</div>
        : !shown.length ? <p className="py-10 text-center text-sm text-muted-foreground">No verified items for this search.</p>
        : <div className="space-y-3">{shown.map((b) => <BuzzCard key={b.id} b={b} onChanged={() => qc.invalidateQueries({ queryKey: ["signal-buzz"] })} />)}</div>)}
    </div>
  );
}
