import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertCircle, CheckCircle2, ExternalLink, Loader2, MapPin, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { labelIntents } from "./api";
import ApifyTop from "./ApifyTop";
import { FIND_CONFIG, groupByTier, loadItems, type FindItem, type FindState, type Section } from "./findSignals";

const RELIABILITY_STYLE = { high: "bg-emerald-100 text-emerald-800 border-emerald-200", medium: "bg-amber-100 text-amber-800 border-amber-200", low: "bg-slate-100 text-slate-700 border-slate-200" } as const;
// Excel-style rows without a grid: one shared column template for the header and every row.
const ROW = "grid min-w-[860px] grid-cols-[64px_minmax(0,1.4fr)_150px_minmax(0,1.5fr)_110px_minmax(0,1fr)_52px] gap-x-4 px-2 py-2";
const SHORT: Record<Section, string> = { news: "News", skin: "Trends", buzz: "Buzz", market: "Map" };
const SECTIONS: Section[] = ["news", "skin", "buzz", "market"];

export default function AllSignalsPanel({ state, onOpen, onHide }: { state: FindState; onOpen: (s: Section) => void; onHide: () => void }) {
  const finished = !Object.values(state.status).includes("running");
  const items = useQuery({ queryKey: ["find-signals", state.runs, state.at, finished], queryFn: () => loadItems(state.runs), enabled: state.open && finished });
  const intents = useQuery({
    queryKey: ["find-intents", (items.data ?? []).map((i) => i.key).join(",")],
    queryFn: () => labelIntents((items.data ?? []).map((i: FindItem) => ({ key: i.key, section: i.section, title: i.title, detail: i.detail }))),
    enabled: !!items.data?.length, staleTime: Infinity,
  });
  const groups = useMemo(() => groupByTier(items.data ?? []), [items.data]);
  if (!state.open) return null;
  return (
    <Card data-testid="all-signals">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-base">All signals{state.at ? <span className="ml-2 text-xs font-normal text-muted-foreground">{format(new Date(state.at), "d MMM, h:mm a")}</span> : null}</CardTitle>
        <Button size="sm" variant="ghost" onClick={onHide}>Hide</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {SECTIONS.map((s) => (
            <span key={s} className="inline-flex items-center gap-1 rounded-full border px-2 py-1" title={state.errors[s] ?? ""}>
              {state.status[s] === "running" ? <Loader2 className="h-3 w-3 animate-spin" /> : state.status[s] === "failed" ? <AlertCircle className="h-3 w-3 text-destructive" /> : <CheckCircle2 className="h-3 w-3 text-emerald-600" />}
              {FIND_CONFIG.labels[s]}{state.status[s] === "failed" ? `: ${state.errors[s] ?? "failed"}` : ""}
            </span>
          ))}
        </div>
        <ApifyTop runId={state.runs.apify} note={state.apifyNote} rowClass={ROW} />
        {!finished || items.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div> : groups.map((g) => (
          <section key={g.tier} className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" />{g.label}<span className="text-xs font-normal text-muted-foreground">{g.items.length}</span></h3>
            {!g.items.length ? <p className="pl-6 text-xs text-muted-foreground">Nothing found.</p> : (
              <div className="ml-6 overflow-x-auto" role="table">
                <div role="row" className={`${ROW} border-b text-xs font-medium uppercase tracking-wide text-muted-foreground`}>
                  <span role="columnheader">Section</span><span role="columnheader">Signal</span><span role="columnheader">Intent</span><span role="columnheader">Details</span>
                  <span role="columnheader">Reliability</span><span role="columnheader">Source</span><span role="columnheader" />
                </div>
                {g.items.map((i) => (
                  <div key={i.key} role="row" className={`${ROW} items-start text-sm hover:bg-muted/40`}>
                    <span role="cell"><Badge variant="secondary" className="whitespace-nowrap px-2 font-normal" title={FIND_CONFIG.labels[i.section]}>{SHORT[i.section]}</Badge></span>
                    <span role="cell" className="font-medium leading-snug">{i.title}</span>
                    <span role="cell" className="font-medium text-primary">{intents.data?.[i.key] ?? (intents.isLoading ? "…" : "–")}</span>
                    <span role="cell" className="text-muted-foreground">{i.detail || "–"}</span>
                    <span role="cell">{i.reliability ? <Badge variant="outline" className={`whitespace-nowrap ${RELIABILITY_STYLE[i.reliability]}`}><ShieldCheck className="mr-1 h-3 w-3" />{i.reliability[0].toUpperCase() + i.reliability.slice(1)} · {i.score}</Badge> : <span className="text-muted-foreground">–</span>}</span>
                    <span role="cell" className="min-w-0 truncate">{i.link ? <a href={i.link} target="_blank" rel="noopener noreferrer" title={i.link} className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3 shrink-0" /><span className="truncate">{i.domain}</span></a> : "–"}</span>
                    <span role="cell"><button type="button" className="whitespace-nowrap text-primary hover:underline" onClick={() => onOpen(i.section)}>Open</button></span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
