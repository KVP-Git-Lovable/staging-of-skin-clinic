import { useState } from "react";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { suggestTopics } from "./site-learn";
import type { BlogAgentApi } from "./store";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "type";

/** Topic types: change, switch off or delete any of them, add your own, or ask the AI for more. */
export default function TopicTypesCard({ api }: { api: BlogAgentApi }) {
  const s = api.state.settings;
  const p = s.profile;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [removing, setRemoving] = useState<number | null>(null);

  const setType = (i: number, patch: Partial<(typeof s.types)[number]>) => api.updateSettings({ types: s.types.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const addTypes = (names: string[]) => {
    const have = new Set(s.types.map((t) => t.name.trim().toLowerCase()));
    const ids = new Set(s.types.map((t) => t.id));
    const added = names
      .map((n) => n.trim())
      .filter((n) => n && !have.has(n.toLowerCase()))
      .map((name) => {
        let id = `c-${slug(name)}`;
        while (ids.has(id)) id += "x";
        ids.add(id);
        have.add(name.toLowerCase());
        return { id, name, on: true, custom: true };
      });
    if (added.length) api.updateSettings({ types: [...s.types, ...added] });
    return added.length;
  };

  const more = async () => {
    setErr("");
    setBusy(true);
    try {
      const got = await suggestTopics({ name: p?.name ?? "", summary: [p?.summary, p?.facts].filter(Boolean).join(" "), audience: p?.audience ?? "", existingTypes: s.types.map((t) => t.name) });
      const n = addTypes(got.map((g) => g.name));
      toast({ title: n ? `Added ${n} topic${n === 1 ? "" : "s"}` : "No new topics", description: n ? "Delete any you do not want." : "Everything it thought of is already in your list." });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Topics could not be made.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-testid="topics">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">Topic types</CardTitle>
          <CardDescription>The kinds of blog you write. Change, switch off or delete any of them, or ask the AI for more.</CardDescription>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" className="gap-1 whitespace-nowrap" disabled={busy} onClick={more}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} More topics
          </Button>
          <Button type="button" size="sm" variant="outline" className="gap-1 whitespace-nowrap" onClick={() => api.updateSettings({ types: [...s.types, { id: `c${Date.now().toString(36)}`, name: "My topic type", on: true, custom: true }] })}>
            <Plus className="h-4 w-4" /> Add your own
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {err && <p className="text-sm text-destructive" role="alert">{err}</p>}
        {s.types.length === 0 && <p className="text-sm text-muted-foreground">No topics yet. Set up your business above, or press More topics.</p>}
        {s.types.map((t, i) => (
          <div key={t.id} className="flex items-center gap-3">
            <Input aria-label="Topic type name" value={t.name} onChange={(e) => setType(i, { name: e.target.value })} />
            <Switch checked={t.on} onCheckedChange={(v) => setType(i, { on: v })} aria-label={`Use ${t.name}`} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${t.name}`} onClick={() => setRemoving(i)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </CardContent>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the topic "{removing !== null ? s.types[removing]?.name : ""}"?</AlertDialogTitle>
            <AlertDialogDescription>Blogs already written under it are kept. It will no longer be offered when you write a new blog.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing !== null) api.updateSettings({ types: s.types.filter((_, j) => j !== removing) }); setRemoving(null); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
