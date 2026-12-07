import { useMemo, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { blankBlog } from "./blogs";
import { daysAway, fmtDate, isActive, nextOccurrence } from "./occasions";
import { suggestIdeas } from "./site-learn";
import { guessType, similarBlog, similarity } from "./topics";
import type { BlogAgentApi } from "./store";

type Filter = "all" | "Draft" | "In Review" | "Approved" | "Ready" | "Published" | "Existing";

export default function HomeView({ api, onOpen }: { api: BlogAgentApi; onOpen: (id: string) => void }) {
  const { blogs, occasions, settings } = api.state;
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<string | null>(null);
  const [custom, setCustom] = useState("");

  const drafts = blogs.filter((b) => b.status === "Draft");
  const active = useMemo(() => occasions.filter((o) => isActive(o)), [occasions]);
  const list = blogs.filter((b) => filter === "all" || b.status === filter).slice().reverse();
  // Ideas come from the AI, using the business profile and the chosen topic type.
  // Suggested ideas are kept in the shared settings, so every computer sees the same list.
  const aiIdeas = settings.ideas ?? {};
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [ideaErr, setIdeaErr] = useState("");
  const key = type ?? "_any";
  const typeName = type ? (settings.types.find((t) => t.id === type)?.name ?? "") : "any of the business's topic types";
  const ideas = (aiIdeas[key] ?? []).filter((t, i, a) => !similarBlog(t, blogs) && a.findIndex((u) => similarity(u, t) >= 0.6) === i);
  const moreIdeas = async () => {
    setIdeaBusy(true);
    setIdeaErr("");
    try {
      const got = await suggestIdeas({
        type: typeName,
        name: settings.profile?.name ?? "",
        summary: [settings.profile?.summary, settings.profile?.facts].filter(Boolean).join(" "),
        audience: settings.profile?.audience ?? "",
        existingTitles: [...blogs.map((b) => b.title), ...ideas, ...(settings.profile?.seen ?? []).slice(-40)],
      });
      const have = settings.ideas?.[key] ?? [];
      api.updateSettings({ ideas: { ...(settings.ideas ?? {}), [key]: [...have, ...got.filter((g) => !have.includes(g))].slice(-40) } });
    } catch (e) {
      setIdeaErr(e instanceof Error ? e.message : "Ideas could not be made.");
    } finally {
      setIdeaBusy(false);
    }
  };
  // Ideas are only asked for when the person presses the button. Nothing is generated automatically.
  const dup = custom.trim().length >= 4 ? similarBlog(custom, blogs) : null;

  const create = (title: string, t: string | null) => {
    const clean = title.trim();
    if (!clean) return;
    const guessed = t ?? guessType(clean, settings.types);
    const b = blankBlog(clean, guessed);
    api.addBlog(b);
    setOpen(false);
    setCustom("");
    setType(null);
    onOpen(b.id);
  };

  return (
    <div className="space-y-6">
      {!settings.profile?.name && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="no-profile">
          Tell the agent about your business first. Open <b>Settings</b>, fill in the Business profile or use "Learn from my website". Until then the writer has no facts to work from.
        </div>
      )}
      {api.mode === "shared" && api.localDrafts > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
          <span>{api.localDrafts} draft{api.localDrafts > 1 ? "s" : ""} saved in this browser are waiting to be copied to the shared database (nothing is duplicated).</span>
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              const n = await api.moveLocalToShared();
              toast({ title: n ? `Moved ${n} draft${n > 1 ? "s" : ""}` : "Nothing was moved" });
            }}
          >
            Try again
          </Button>
        </div>
      )}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-base">What to do next</CardTitle>
            <CardDescription>
              {api.mode === "shared" ? "Blogs are saved in the shared database." : "Blogs are saved in this browser for now."} Nothing is published to the website.
            </CardDescription>
          </div>
          <Button type="button" className="gap-2" onClick={() => setOpen(true)}>
            <Sparkles className="h-4 w-4" /> Write a new blog
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {active.slice(0, 2).map((o) => {
            const n = nextOccurrence(o)!;
            return (
              <div key={o.id} className="rounded-md border p-3 text-sm">
                <b>{o.name} is coming</b>
                <p className="mt-1 text-muted-foreground">{fmtDate(n.start)}, in {Math.max(daysAway(n.start), 0)} days. Good for {o.fit}.</p>
                <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => create(o.name, o.name.toLowerCase().includes("wedding") ? "bridal" : "festive")}>
                  Write for {o.name}
                </Button>
              </div>
            );
          })}
          {drafts.length > 0 && (
            <div className="rounded-md border p-3 text-sm">
              <b>{drafts.length} draft{drafts.length > 1 ? "s" : ""} waiting</b>
              <p className="mt-1 text-muted-foreground">Open one, run the checks and mark it ready.</p>
              <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => onOpen(drafts[drafts.length - 1].id)}>
                Continue the latest
              </Button>
            </div>
          )}
          {active.length === 0 && drafts.length === 0 && (
            <div className="rounded-md border p-3 text-sm text-muted-foreground md:col-span-3">
              Nothing is due. Write a blog on any topic type, or check the Calendar for what is coming.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <CardTitle className="text-base">Your blogs</CardTitle>
          <div className="flex flex-wrap gap-1">
            {(["all", "Draft", "In Review", "Approved", "Ready", "Published", "Existing"] as Filter[]).map((f) => (
              <Button key={f} type="button" size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "Existing" ? "On website" : f === "Draft" ? "Drafts" : f}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {list.length === 0 && <p className="py-3 text-sm text-muted-foreground">No blogs here yet.</p>}
          {list.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="font-medium">{b.title}</div>
                <div className="text-xs text-muted-foreground">
                  {settings.types.find((t) => t.id === b.type)?.name ?? b.type}
                  {b.date ? ` · planned ${fmtDate(b.date)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={["Ready", "Approved", "Published"].includes(b.status) ? "default" : "secondary"}>{b.status === "Existing" ? "On website" : b.status}</Badge>
                {b.existing ? (
                  <span className="text-xs text-muted-foreground">Existing blog</span>
                ) : (
                  <>
                    <Button type="button" size="sm" onClick={() => onOpen(b.id)}>Open</Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" size="sm" variant="ghost">Delete</Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete this blog?</AlertDialogTitle>
                          <AlertDialogDescription>"{b.title || "Untitled"}" will be deleted for everyone. This cannot be undone.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep it</AlertDialogCancel>
                          <AlertDialogAction onClick={() => api.removeBlog(b.id)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Write a new blog</DialogTitle>
            <DialogDescription>Pick a topic type and an idea, or type your own. Topics you already have are left out.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label>Topic type</Label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant={type === null ? "default" : "outline"} onClick={() => setType(null)}>Suggested for you</Button>
              {settings.types.filter((t) => t.on).map((t) => (
                <Button key={t.id} type="button" size="sm" variant={type === t.id ? "default" : "outline"} onClick={() => setType(t.id)}>{t.name}</Button>
              ))}
            </div>
            <Label>Pick an idea</Label>
            <div className="flex flex-col gap-2">
              {settings.types.length === 0 && <p className="text-sm text-muted-foreground">No topic types yet. In Settings, fill in the Business profile and use "Learn from my website", or type your own topic below.</p>}
              {settings.types.length > 0 && ideas.length === 0 && !ideaBusy && !ideaErr && <p className="text-sm text-muted-foreground">No ideas yet. Press Suggest ideas, or type your own topic below.</p>}
              {ideaBusy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Thinking of ideas…</p>}
              {ideaErr && <p className="text-sm text-destructive" role="alert">{ideaErr}</p>}
              {ideas.map((i) => (
                <Button key={i} type="button" variant="outline" className="h-auto justify-start whitespace-normal py-2 text-left" onClick={() => setCustom(i)}>
                  {i}
                </Button>
              ))}
            </div>
            {settings.types.length > 0 && (
              <Button type="button" size="sm" variant="ghost" className="gap-1" disabled={ideaBusy} onClick={moreIdeas}>
                <Sparkles className="h-4 w-4" /> {ideas.length ? "More ideas" : "Suggest ideas"}
              </Button>
            )}
            <div className="space-y-1">
              <Label htmlFor="ba-custom">Or type your own topic</Label>
              <Input id="ba-custom" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Type the title of the blog" />
              {dup && <p className="text-xs text-amber-700">You already have a blog like this: "{dup.title}". You can still continue.</p>}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" disabled={!custom.trim()} onClick={() => create(custom, type)}>Create blog</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
