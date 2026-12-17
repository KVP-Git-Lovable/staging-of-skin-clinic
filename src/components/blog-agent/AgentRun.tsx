import { Bot, CheckCircle2, Loader2, Square } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import "./agent-button.css";
import { inr } from "./cost";
import { DRAFTS_PER_RUN } from "./run";
import type { BlogAgentApi } from "./store";
import TopicTable from "./TopicTable";
import type { AgentRunApi } from "./use-agent-run";

const sel = "h-10 rounded-md border border-input bg-background px-3 text-sm";

/** The "Blog Agent" button: researches, picks topics, writes drafts with pictures, and saves them. Never publishes. */
export default function AgentRunCard({ api, agent, onOpen }: { api: BlogAgentApi; agent: AgentRunApi; onOpen: (id: string) => void }) {
  const { mode, setMode, cap, run, busy, note, start, stop, deepAdvice } = agent;
  const settings = api.state.settings;
  const hasProfile = !!settings.profile?.name?.trim();

  const blogOf = (id: string) => api.state.blogs.find((b) => b.id === id);
  const working = busy && run?.status === "running";

  return (
    <Card data-testid="agent-run">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4" /> Blog Agent</CardTitle>
        <CardDescription>
          One click: the agent reads your business profile, estimates which topics people are likely to search for now, picks {DRAFTS_PER_RUN} different ones, writes {DRAFTS_PER_RUN} drafts with pictures to review, and checks them. Nothing is published, and it only runs when you press the button.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!hasProfile && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
            Fill in your business profile first (Settings), so the agent knows your company.
          </p>
        )}
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <Label htmlFor="ar-mode">Mode</Label>
            <select id="ar-mode" className={sel} value={mode} disabled={busy} onChange={(e) => setMode(e.target.value as "quick" | "deep")}>
              <option value="quick">Quick (your website pictures only)</option>
              <option value="deep">Deep (AI pictures for general scenes)</option>
            </select>
          </div>
          <p className="min-w-[220px] flex-1 pb-2 text-sm text-muted-foreground" data-testid="cap-note">
            Spending cap: about ₹{cap} per run. You can change it in Settings.
          </p>
          <div className="flex gap-2">
            <span className={`ba-roll${busy || !hasProfile ? " is-off" : ""}`} data-testid="prepare-ring">
              <button
                type="button"
                disabled={busy || !hasProfile}
                onClick={start}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 px-8 py-3 text-base font-semibold text-white shadow-md transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Click to Prepare
              </button>
            </span>
            {busy && (
              <Button type="button" size="lg" variant="outline" className="gap-2" onClick={stop}>
                <Square className="h-4 w-4" /> Stop
              </Button>
            )}
          </div>
        </div>
        {deepAdvice && (
          <p
            className={deepAdvice.level === "warn" ? "rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" : "rounded-md border p-3 text-sm text-muted-foreground"}
            role={deepAdvice.level === "warn" ? "alert" : "status"}
            data-testid="deep-advice"
          >
            {deepAdvice.text}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          The cap is an estimate. The run stops starting paid steps once it is reached, and finished drafts are always kept.
          {mode === "deep" ? " Deep mode makes an AI picture for each general scene. Products, people and anything that must be real always use your own photos." : ""}
        </p>
        {note && <p className="text-sm text-muted-foreground" role="status">{note}</p>}

        {run && (
          <div className="space-y-4">
            <ol className="grid gap-2" aria-label="Progress">
              {run.steps.map((s, i) => {
                const inProgress = !s.note && working && i === run.steps.length - 1;
                return (
                  <li key={i} className="grid grid-cols-[22px_1fr] gap-2 rounded-md border p-2 text-sm">
                    {inProgress ? <Loader2 className="mt-0.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600" />}
                    <div>
                      <b>{s.label}</b>
                      {s.note && <div className="text-xs text-muted-foreground">{s.note}</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
            {run.error && <p className="text-sm text-destructive" role="alert">{run.error}</p>}
            <TopicTable topics={run.topics} />
            {run.draftIds.length > 0 && (
              <div className="space-y-2" data-testid="agent-result">
                <div className="text-sm font-medium">{run.status === "running" ? "Drafts so far" : "Drafts from this run"}</div>
                {run.draftIds.map((id) => {
                  const b = blogOf(id);
                  return (
                    <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
                      <span>{b?.title ?? "Draft"} {b && <Badge variant="outline" className="ml-2">{b.status}</Badge>}</span>
                      <Button type="button" size="sm" disabled={!b} onClick={() => onOpen(id)}>Open draft</Button>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground" data-testid="agent-usage">
              Used {run.usage.calls} AI calls, about {(run.usage.tokensIn + run.usage.tokensOut).toLocaleString()} tokens and {run.usage.images} pictures. Estimated cost {inr(run.usage.estimateInr)}. This is an estimate from Google's published rates, not the amount billed
              {run.usage.guessedCalls ? ` (${run.usage.guessedCalls} call${run.usage.guessedCalls > 1 ? "s" : ""} reported no token count and were priced at a typical size)` : ""}.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
