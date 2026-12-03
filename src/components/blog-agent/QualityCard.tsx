import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Info, Undo2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { qualityItems } from "./quality";
import type { AgentSettings, Blog } from "./types";

/** "Writing checks": free checks for typing slips, spelling style and thin sections. No AI, no credits. */
export default function QualityCard({ blog, settings, onChange }: { blog: Blog; settings: AgentSettings; onChange: (b: Blog) => void }) {
  const items = useMemo(() => qualityItems(blog, settings), [blog, settings]);
  const before = useRef<Blog | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const fixable = items.filter((i) => i.fix);
  const reds = items.filter((i) => i.level === "red").length;

  const apply = (fixes: Array<(b: Blog) => Blog>, what: string) => {
    before.current = blog;
    setCanUndo(true);
    onChange(fixes.reduce((b, f) => f(b), blog));
    toast({ title: what, description: "Press Undo last fix if you do not like it." });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Writing checks</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {canUndo && (
              <Button type="button" size="sm" variant="ghost" className="gap-1" onClick={() => { if (before.current) onChange(before.current); before.current = null; setCanUndo(false); }}>
                <Undo2 className="h-4 w-4" /> Undo last fix
              </Button>
            )}
            {fixable.length > 0 && (
              <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => apply(fixable.map((i) => i.fix!), `Fixed ${fixable.length} thing${fixable.length > 1 ? "s" : ""}`)}>
                <Wrench className="h-4 w-4" /> Fix all that can be fixed ({fixable.length})
              </Button>
            )}
          </div>
        </div>
        <CardDescription>Free checks, no AI credits. They catch typing slips, American spellings, very long sentences and left-over placeholder text.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {items.length === 0 ? (
          <div className="flex items-center gap-2 text-green-700"><Check className="h-4 w-4" /> No writing problems found.</div>
        ) : (
          <>
            {reds > 0 && <p className="text-xs text-destructive">Red items should be fixed before you send the blog on.</p>}
            {items.map((i) => (
              <div key={i.id} className={`flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 ${i.level === "red" ? "border-destructive/60" : ""}`} data-testid="quality-item">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  {i.level === "red" ? <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-destructive" /> : <Info className="mt-0.5 h-4 w-4 flex-none text-amber-600" />}
                  <div className="min-w-0">
                    <div className="font-medium">{i.title}</div>
                    <div className="break-words text-xs text-muted-foreground">{i.detail}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={i.level === "red" ? "destructive" : "secondary"}>{i.level === "red" ? "Fix" : "Tip"}</Badge>
                  {i.fix && (
                    <Button type="button" size="sm" variant="outline" onClick={() => apply([i.fix!], "Fixed")}>Fix it</Button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
