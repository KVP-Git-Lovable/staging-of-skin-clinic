import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchRuns } from "./api";
import { inr } from "./cost";
import type { BlogAgentApi } from "./store";
import TopicTable from "./TopicTable";
import type { AgentRun } from "./types";

/** Every click of the Blog Agent button, shared by everyone with access: steps, topics, drafts and the estimated cost. */
export default function RunsView({ api, onPreview }: { api: BlogAgentApi; onPreview: (id: string) => void }) {
  const [runs, setRuns] = useState<AgentRun[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = async () => {
    setRuns(null);
    const r = await fetchRuns(40);
    if (r.error) setErr(r.error.message ?? "The run log could not be loaded.");
    else {
      setErr("");
      setRuns(r.runs ?? []);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  if (err)
    return (
      <Card>
        <CardContent className="space-y-2 pt-6 text-sm" role="alert">
          <p className="font-medium text-destructive">The run log could not be loaded.</p>
          <p className="text-muted-foreground">{err}. If the Blog Agent database update has not been applied yet, apply it first. Runs still work without it, they are just not listed here.</p>
          <Button type="button" size="sm" variant="outline" onClick={load}>Try again</Button>
        </CardContent>
      </Card>
    );
  if (!runs)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading runs…</p>
    );
  return (
    <Card data-testid="runs-view">
      <CardHeader>
        <CardTitle className="text-base">Runs</CardTitle>
        <CardDescription>Every click of the Blog Agent button. Costs are estimates from Google's published rates, not the amount billed.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!runs.length && <p className="text-sm text-muted-foreground">No runs yet. Press the Blog Agent button on Home.</p>}
        {runs.map((r) => (
          <div key={r.id} className="rounded-md border">
            <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left text-sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
              <span>
                {new Date(r.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {r.mode === "quick" ? "Quick" : "Deep"} · {r.draftIds.length} draft{r.draftIds.length === 1 ? "" : "s"}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{(r.usage.tokensIn + r.usage.tokensOut).toLocaleString()} tokens · {r.usage.images} pictures · {inr(r.usage.estimateInr)}</span>
                <Badge variant={r.status === "done" ? "secondary" : "outline"}>{r.status === "done" ? "Finished" : r.status === "stopped" ? "Stopped" : r.status === "failed" ? "Failed" : "Running"}</Badge>
              </span>
            </button>
            {open === r.id && (
              <div className="space-y-3 border-t p-3">
                {r.error && <p className="text-sm text-destructive">{r.error}</p>}
                <ol className="grid gap-1 text-sm">
                  {r.steps.map((s, i) => (
                    <li key={i}><b>{s.label}</b> <span className="text-xs text-muted-foreground">{s.note}</span></li>
                  ))}
                </ol>
                <TopicTable topics={r.topics} />
                <div className="flex flex-wrap gap-2">
                  {r.draftIds.map((id) => {
                    const b = api.state.blogs.find((x) => x.id === id);
                    return b ? <Button key={id} type="button" size="sm" variant="outline" onClick={() => onPreview(id)}>{b.title}</Button> : <span key={id} className="text-xs text-muted-foreground">A draft that was deleted</span>;
                  })}
                </div>
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
