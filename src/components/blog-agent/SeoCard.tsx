import { useRef, useState } from "react";
import { Check, Loader2, Sparkles, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { fixWithAi } from "./ai";
import { improveBlog, type ImproveProgress } from "./improve";
import { seoItems, seoScore, wordCount } from "./seo";
import type { AgentSettings, Blog } from "./types";

const STEPS = ["Looking at what is missing", "Asking the AI to fix what is missing", "Checking again and fixing what is left", "Recalculating the score"];

/** The Search (SEO) box: score ring, what to do, and "Improve with AI" until the target is reached. */
export default function SeoCard({ blog, settings, onChange }: { blog: Blog; settings: AgentSettings; onChange: (b: Blog) => void }) {
  const items = seoItems(blog, settings);
  const score = seoScore(blog, settings);
  const [hide, setHide] = useState(false);
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState<ImproveProgress | null>(null);
  const [lastFix, setLastFix] = useState<string[]>([]);
  const snapshot = useRef<Blog | null>(null);

  const tone = score >= settings.targetScore ? { label: "Good", color: "#15803d" } : score >= 60 ? { label: "Fair", color: "#b45309" } : { label: "Needs work", color: "#b91c1c" };

  const run = async () => {
    setRunning(true);
    setProg({ round: 1, rounds: 3, step: STEPS[0], score, before: score });
    const start = blog;
    try {
      const out = await improveBlog(blog, settings, (b, failing) => fixWithAi(b, settings, failing), setProg);
      if (out.after !== out.before || out.log.length) {
        snapshot.current = start;
        onChange(out.blog);
      }
      setLastFix(out.log);
      if (out.aiError) {
        toast({
          title: out.log.length ? "Some fixes were made, but the AI step could not run" : "The AI step could not run",
          description: out.aiError,
          variant: "destructive",
        });
      } else if (out.after > out.before) {
        toast({ title: `Search score improved from ${out.before} to ${out.after}.`, description: out.after >= settings.targetScore ? "It reaches your target." : `Your target is ${settings.targetScore}. You can run it again, or fix the rest by hand.` });
      } else {
        toast({ title: "Nothing more could be improved automatically.", description: "Use the \"What to do\" column to fix the rest by hand." });
      }
    } finally {
      setRunning(false);
      setProg(null);
    }
  };

  const undo = () => {
    if (!snapshot.current) return;
    onChange(snapshot.current);
    snapshot.current = null;
    setLastFix([]);
    toast({ title: "Undid the last fix." });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">Search (SEO)</CardTitle>
        <div className="flex flex-wrap gap-2">
          {snapshot.current && (
            <Button type="button" size="sm" variant="outline" className="gap-1" onClick={undo}>
              <Undo2 className="h-4 w-4" /> Undo last fix
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => setHide((v) => !v)}>
            {hide ? "Show details" : "Hide details"}
          </Button>
          <Button type="button" size="sm" className="gap-2" disabled={running} onClick={run}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Improve with AI
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <div
            data-testid="seo-ring"
            className="grid h-[68px] w-[68px] flex-none place-items-center rounded-full"
            style={{ background: `conic-gradient(${tone.color} ${score * 3.6}deg, hsl(var(--muted)) 0)` }}
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-background text-xl font-semibold">{score}</span>
          </div>
          <div>
            <b>{tone.label}</b>
            <div className="text-sm text-muted-foreground">Target {settings.targetScore}. This is our own checklist, not Google's ranking.</div>
          </div>
        </div>

        {!hide && (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2">Check</th>
                  <th className="px-3 py-2">Points</th>
                  <th className="px-3 py-2">What to do</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className="border-t align-top">
                    <td className="px-3 py-2">{it.label}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {it.got} / {it.points}
                    </td>
                    <td className="px-3 py-2">
                      {it.ok ? (
                        <Badge variant="secondary" className="gap-1 text-green-700">
                          <Check className="h-3 w-3" /> Done
                        </Badge>
                      ) : (
                        it.tip
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{wordCount(blog)} words in total. "Improve with AI" uses a little AI credit each round, makes the smallest edits it can, and never adds prices or avoided words.</p>
        {lastFix.length > 0 && <p className="text-sm text-muted-foreground">Last fix: {lastFix.join(" ")}</p>}
      </CardContent>

      <Dialog open={running}>
        <DialogContent className="max-w-md" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Improving the blog…</DialogTitle>
            <DialogDescription>Search score: {prog?.score ?? score} (was {prog?.before ?? score}). Round {prog?.round ?? 1} of {prog?.rounds ?? 3}.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            {STEPS.map((s) => (
              <li key={s} className={`flex items-center gap-2 ${prog?.step === s ? "font-medium" : "text-muted-foreground"}`}>
                {prog?.step === s ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="h-4 w-4" />} {s}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
