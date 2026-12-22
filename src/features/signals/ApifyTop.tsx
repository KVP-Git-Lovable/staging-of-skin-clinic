import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { checkApify, labelIntents } from "./api";

const SHORT = { facebook: "FB", instagram: "Insta", web: "Web" } as const;

/** The best five from Apify, shown above the region groups. */
export default function ApifyTop({ runId, note, rowClass }: { runId?: string; note?: string; rowClass: string }) {
  const result = useQuery({
    queryKey: ["find-apify", runId], queryFn: () => checkApify(runId!), enabled: !!runId, retry: 3,
    refetchInterval: (q) => (q.state.data?.status === "running" ? 8000 : false),
  });
  const items = result.data?.items ?? [];
  const intents = useQuery({
    queryKey: ["find-intents", "apify", runId, items.length],
    queryFn: () => labelIntents(items.map((i) => ({ key: i.key, section: "apify", title: i.business, detail: i.detail }))),
    enabled: items.length > 0, staleTime: Infinity,
  });
  if (!runId && !note) return null;
  const problem = note ?? result.data?.error ?? (result.error as Error | null)?.message;
  const busy = !!runId && !problem && (result.isLoading || result.data?.status === "running");
  return (
    <section className="space-y-2" data-testid="apify-top">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary" />Top 5 from Apify{items.length ? <span className="text-xs font-normal text-muted-foreground">{items.length}</span> : null}</h3>
      {busy ? <p className="flex items-center gap-2 pl-6 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Reading business websites and their public posts. This can take a few minutes.</p>
        : problem ? <p className="pl-6 text-xs text-muted-foreground">{problem}</p>
        : !items.length ? <p className="pl-6 text-xs text-muted-foreground">Nothing found. {result.data?.notes?.join(" ")}</p> : (
          <div className="ml-6 overflow-x-auto" role="table">
            <div role="row" className={`${rowClass} border-b text-xs font-medium uppercase tracking-wide text-muted-foreground`}>
              <span role="columnheader">Section</span><span role="columnheader">Signal</span><span role="columnheader">Intent</span><span role="columnheader">Details</span>
              <span role="columnheader">Score</span><span role="columnheader">Source</span><span role="columnheader" />
            </div>
            {items.map((i) => (
              <div key={i.key} role="row" className={`${rowClass} items-start text-sm hover:bg-muted/40`}>
                <span role="cell"><Badge variant="secondary" className="whitespace-nowrap px-2 font-normal">{SHORT[i.platform]}</Badge></span>
                <span role="cell" className="font-medium leading-snug">{i.business}</span>
                <span role="cell" className="font-medium text-primary">{intents.data?.[i.key] ?? (intents.isLoading ? "…" : "–")}</span>
                <span role="cell" className="text-muted-foreground">{i.detail}</span>
                <span role="cell">{i.score}</span>
                <span role="cell" className="min-w-0 truncate"><a href={i.link} target="_blank" rel="noopener noreferrer" title={i.link} className="inline-flex max-w-full items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3 shrink-0" /><span className="truncate">{i.domain}</span></a></span>
                <span role="cell" />
              </div>
            ))}
          </div>
        )}
    </section>
  );
}
