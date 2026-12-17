import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Blog } from "./types";

/** Why the Blog Agent button chose this topic. Only shown for blogs it wrote. */
export function WhyThisTopic({ blog }: { blog: Blog }) {
  const r = blog.research;
  if (!r) return null;
  return (
    <Card data-testid="why-topic">
      <CardHeader>
        <CardTitle className="text-base">Why the Blog Agent chose this topic</CardTitle>
        <CardDescription>{r.estimated ? "These scores are estimates. There is no live web search yet." : "Scores from the research step."} Score {r.total} out of 100.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm md:grid-cols-2">
        {(["trend", "fit", "ease", "goal"] as const).map((k) => (
          <div key={k} className="rounded-md border p-2">
            <div className="font-medium capitalize">{k}: {r[k]}</div>
            <div className="text-xs text-muted-foreground">{r.reasons[k] || "No reason given."}</div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/**
 * The safety and fact checks stored on a draft: the fixed rules the Blog Agent button ran, and the
 * AI reviewer's findings. A person can mark a reviewer finding as checked when the wording is true.
 */
export function SafetyChecks({ blog, onAccept }: { blog: Blog; onAccept?: (index: number) => void }) {
  if (!blog.checks?.length) return null;
  return (
    <Card data-testid="safety-checks">
      <CardHeader>
        <CardTitle className="text-base">Safety and fact checks</CardTitle>
        <CardDescription>The fixed rules are plain code, not AI. Lines that start with "AI reviewer" come from the second AI reader; change the wording, or mark a line as checked if it is true.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {blog.checks.map((c, i) => (
          <div key={`${i}:${c.text}`} className="flex items-start gap-2">
            <Badge variant={c.level === "good" || c.ok ? "secondary" : "outline"} className={c.ok ? "" : c.level === "bad" ? "border-destructive text-destructive" : c.level === "warn" ? "border-amber-500 text-amber-700" : ""}>
              {c.ok ? "Checked by a person" : c.level === "good" ? "Passed" : c.level === "bad" ? "Must fix" : "Needs a person"}
            </Badge>
            <span className="flex-1">{c.text}</span>
            {c.source === "reviewer" && c.level === "bad" && !c.ok && onAccept && (
              <Button type="button" size="sm" variant="outline" onClick={() => onAccept(i)}>This is true, mark as checked</Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
