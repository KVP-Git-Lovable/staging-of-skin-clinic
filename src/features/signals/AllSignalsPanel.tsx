import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertCircle, CheckCircle2, ExternalLink, Loader2, MapPin, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FIND_CONFIG, groupByTier, loadItems, type FindState, type Section } from "./findSignals";

const RELIABILITY_STYLE = { high: "bg-emerald-100 text-emerald-800 border-emerald-200", medium: "bg-amber-100 text-amber-800 border-amber-200", low: "bg-slate-100 text-slate-700 border-slate-200" } as const;
const SECTIONS: Section[] = ["news", "skin", "buzz", "market"];

export default function AllSignalsPanel({ state, onOpen, onHide }: { state: FindState; onOpen: (s: Section) => void; onHide: () => void }) {
  const finished = !Object.values(state.status).includes("running");
  const items = useQuery({ queryKey: ["find-signals", state.runs, state.at, finished], queryFn: () => loadItems(state.runs), enabled: state.open && finished });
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
        {!finished || items.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div> : groups.map((g) => (
          <section key={g.tier} className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-primary" />{g.label}<span className="text-xs font-normal text-muted-foreground">{g.items.length}</span></h3>
            {!g.items.length ? <p className="pl-6 text-xs text-muted-foreground">Nothing found.</p> : g.items.map((i) => (
              <div key={i.key} className="ml-6 rounded-md border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Badge variant="secondary" className="mb-1">{FIND_CONFIG.labels[i.section]}</Badge>
                    <p className="text-sm font-medium leading-snug">{i.title}</p>
                    {i.detail && <p className="text-xs text-muted-foreground">{i.detail}</p>}
                  </div>
                  {i.reliability && <Badge variant="outline" className={RELIABILITY_STYLE[i.reliability]}><ShieldCheck className="mr-1 h-3 w-3" />{i.reliability[0].toUpperCase() + i.reliability.slice(1)} · {i.score}</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3" />{i.domain}</a>}
                  <button type="button" className="text-primary hover:underline" onClick={() => onOpen(i.section)}>Open in {FIND_CONFIG.labels[i.section]}</button>
                </div>
              </div>
            ))}
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
