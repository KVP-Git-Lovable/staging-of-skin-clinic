import { useState } from "react";
import { Building2, Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { analyseWebsite, type SiteResult } from "./site-learn";
import type { BlogAgentApi } from "./store";
import { suggestStrategy } from "./research";
import type { AgentSettings, BusinessProfile, IndustryKind, Occasion } from "./types";

const blank: BusinessProfile = { url: "", name: "", summary: "", audience: "", tone: "", facts: "", address: "", timings: "" };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "type";

/** Lines like "pendants | /collections/pendants | Pendants collection" <-> link terms. */
const linksToText = (l: BusinessProfile["links"]) => (l ?? []).map((x) => `${x.term} | ${x.to} | ${x.label}`).join("\n");
const textToLinks = (t: string): NonNullable<BusinessProfile["links"]> =>
  t.split("\n").map((r) => r.split("|").map((x) => x.trim())).filter((p) => p[0] && p[1]).map((p) => ({ term: p[0], to: p[1], label: p[2] || p[0] }));
const blogsToText = (l: BusinessProfile["knownBlogs"]) => (l ?? []).map((x) => (x.excerpt ? `${x.title} | ${x.excerpt}` : x.title)).join("\n");
const textToBlogs = (t: string): NonNullable<BusinessProfile["knownBlogs"]> =>
  t.split("\n").map((r) => r.trim()).filter(Boolean).map((r) => { const [title, ...rest] = r.split("|"); return { title: title.trim(), excerpt: rest.join("|").trim() }; });

/**
 * "Your business": the customer types a business name and a website address, and the AI does
 * the rest (what the business does, customers, tone, facts, topic types, link words, blogs already
 * on the site and calendar dates). Everything can still be edited below.
 */
export default function BusinessProfileCard({ api }: { api: BlogAgentApi }) {
  const s = api.state.settings;
  const p: BusinessProfile = { ...blank, ...(s.profile ?? {}) };
  const set = (patch: Partial<BusinessProfile>) => api.updateSettings({ profile: { ...p, ...patch } });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<SiteResult | null>(null);
  const [undo, setUndo] = useState<{ profile?: BusinessProfile; types: AgentSettings["types"]; occasions: Occasion[] } | null>(null);
  const [stratBusy, setStratBusy] = useState(false);
  const [linksText, setLinksText] = useState(() => linksToText(p.links));
  const [blogsText, setBlogsText] = useState(() => blogsToText(p.knownBlogs));

  const setUp = async () => {
    setErr("");
    setBusy(true);
    setUndo(null);
    try {
      const { blogs } = api.state;
      const r = await analyseWebsite({
        url: p.url.trim(),
        name: p.name.trim(),
        existingTitles: [...blogs.map((b) => b.title), ...(p.seen ?? []).slice(-60)],
        currentTypes: s.types.map((t) => t.name),
      });

      // Apply everything the AI found. Nothing you already wrote is replaced: empty boxes are filled,
      // and lists only get new items added.
      const before = { profile: s.profile, types: s.types, occasions: api.state.occasions };
      const mergeText = (cur: string | undefined, add: string) => (cur && cur.trim() ? cur : add);
      const linkSet = new Set((p.links ?? []).map((l) => l.term.toLowerCase()));
      const links = [...(p.links ?? []), ...r.links.filter((l) => !linkSet.has(l.term.toLowerCase()))];
      const blogSet = new Set((p.knownBlogs ?? []).map((b) => b.title.toLowerCase()));
      const knownBlogs = [...(p.knownBlogs ?? []), ...r.knownBlogs.filter((b) => !blogSet.has(b.title.toLowerCase()))];
      const have = new Set(s.types.map((t) => t.name.trim().toLowerCase()));
      const ids = new Set(s.types.map((t) => t.id));
      const newTypes = r.types
        .filter((t) => t.name.trim() && !have.has(t.name.trim().toLowerCase()))
        .map((t) => {
          let id = `s-${slug(t.name)}`;
          while (ids.has(id)) id += "x";
          ids.add(id);
          return { id, name: t.name.trim(), on: true, custom: true };
        });
      api.updateSettings({
        types: [...s.types, ...newTypes],
        profile: {
          ...p,
          summary: mergeText(p.summary, r.profile.summary),
          audience: mergeText(p.audience, r.profile.audience),
          tone: mergeText(p.tone, r.profile.tone),
          facts: mergeText(p.facts, r.profile.facts),
          address: mergeText(p.address, r.profile.address),
          timings: mergeText(p.timings, r.profile.timings),
          links,
          knownBlogs,
          // The look of the website is picked up by the AI every time, with nothing to set by hand.
          theme: r.theme ?? p.theme,
          layout: r.layout ?? p.layout,
          format: r.format ?? p.format,
        },
      });
      setLinksText(linksToText(links));
      setBlogsText(blogsToText(knownBlogs));
      const names = new Set(api.state.occasions.map((o) => o.name.toLowerCase()));
      const newOcc: Occasion[] = r.occasions
        .filter((o) => !names.has(o.name.toLowerCase()))
        .map((o, i) => ({ id: `ai-${Date.now().toString(36)}-${i}`, name: o.name, date: o.date, until: "", yearly: false, lead: 21, on: true, conf: "Please check", region: "", fit: o.fit }));
      if (newOcc.length) api.setOccasions((list) => [...list, ...newOcc]);
      setUndo(before);
      setRes(r);
      toast({ title: "Your business is set up", description: `${newTypes.length} topic types, ${links.length} link words, ${newOcc.length} calendar dates. Please check them.` });
    } catch (e) {
      setRes(null);
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const undoSetUp = () => {
    if (!undo) return;
    api.updateSettings({ types: undo.types, profile: undo.profile });
    api.setOccasions(() => undo.occasions);
    setLinksText(linksToText(undo.profile?.links));
    setBlogsText(blogsToText(undo.profile?.knownBlogs));
    setUndo(null);
    setRes(null);
    toast({ title: "Set-up undone" });
  };

  /** Asks the AI for the Blog Agent button's extra fields. It fills only what is still empty; a person confirms. */
  const suggest = async () => {
    setStratBusy(true);
    try {
      const r = await suggestStrategy({ name: p.name, summary: p.summary, audience: p.audience, facts: p.facts });
      set({ kind: p.kind ?? r.kind, goals: p.goals?.trim() ? p.goals : r.goals, neverSay: p.neverSay?.trim() ? p.neverSay : r.neverSay });
      toast({ title: "Suggestions added", description: "Please read them and change anything that is not right." });
    } catch (e) {
      toast({ title: "Could not suggest these", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally {
      setStratBusy(false);
    }
  };

  const first = !s.profile?.summary;
  return (
    <Card data-testid="business-profile">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4" /> Your business</CardTitle>
        <CardDescription>
          Type your business name and website address. The AI reads the website and sets up everything else: what you do, your customers, topic types, link words, the blogs you already have and calendar dates. Everything stays editable.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="bp-name">Business name</Label><Input id="bp-name" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Your business name" /></div>
          <div className="space-y-1"><Label htmlFor="bp-url">Website address</Label><Input id="bp-url" value={p.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.example.com" /></div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={setUp} disabled={busy || p.url.trim().length < 4 || !p.name.trim()}>
            {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Reading your website…</> : first ? "Set up with AI" : "Refresh from my website"}
          </Button>
          {undo && <Button type="button" variant="outline" size="sm" className="gap-1" onClick={undoSetUp}><Undo2 className="h-4 w-4" /> Undo set-up</Button>}
        </div>
        {err && <p className="text-sm text-destructive" role="alert">{err}</p>}

        <details className="rounded-md border p-3" open={!first} data-testid="business-details">
          <summary className="cursor-pointer text-sm font-medium">What the AI set up (check and change anything)</summary>
          <div className="mt-3 space-y-4">
            <div className="space-y-1"><Label htmlFor="bp-summary">What the business does</Label><Textarea id="bp-summary" rows={2} value={p.summary} onChange={(e) => set({ summary: e.target.value })} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="bp-aud">Customers</Label><Textarea id="bp-aud" rows={2} value={p.audience} onChange={(e) => set({ audience: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="bp-tone">Tone of voice</Label><Input id="bp-tone" value={p.tone} onChange={(e) => set({ tone: e.target.value })} /></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="bp-addr">Address (shown in the preview)</Label><Input id="bp-addr" value={p.address ?? ""} onChange={(e) => set({ address: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="bp-time">Timings</Label><Input id="bp-time" value={p.timings ?? ""} onChange={(e) => set({ timings: e.target.value })} /></div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bp-facts">Facts the writer may use, and rules it must follow</Label>
              <Textarea id="bp-facts" rows={4} value={p.facts ?? ""} onChange={(e) => set({ facts: e.target.value })} placeholder="What you sell or offer, and anything the writer must never claim. The AI will not go beyond this." />
            </div>
            <div className="space-y-3 rounded-md border p-3" data-testid="strategy">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium">For the Blog Agent button</div>
                <Button type="button" size="sm" variant="outline" disabled={stratBusy || !p.name.trim() || !p.summary.trim()} onClick={suggest}>
                  {stratBusy ? "Thinking…" : "Suggest these for me"}
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="bp-kind">Type of business (picks the safety rules)</Label>
                  <select id="bp-kind" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={p.kind ?? "general"} onChange={(e) => set({ kind: e.target.value as IndustryKind })}>
                    <option value="jewellery">Jewellery</option>
                    <option value="clinic">Clinic or health</option>
                    <option value="general">Other business</option>
                  </select>
                </div>
                <div className="space-y-1"><Label htmlFor="bp-goals">What the blog is for</Label><Input id="bp-goals" value={p.goals ?? ""} onChange={(e) => set({ goals: e.target.value })} placeholder="For example: more showroom visits" /></div>
              </div>
              <div className="space-y-1"><Label htmlFor="bp-comp">Competitors (names you want the agent to know)</Label><Input id="bp-comp" value={p.competitors ?? ""} onChange={(e) => set({ competitors: e.target.value })} placeholder="Only what you enter. The agent never guesses competitors." /></div>
              <div className="space-y-1"><Label htmlFor="bp-never">Never say or promise (separate with commas)</Label><Input id="bp-never" value={p.neverSay ?? ""} onChange={(e) => set({ neverSay: e.target.value })} placeholder="For example: lowest price, guaranteed returns" /></div>
              <p className="text-xs text-muted-foreground">The agent suggests; you confirm. These are used by the Blog Agent button only when you press it.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bp-links">Words that link to your pages (word | /page | label)</Label>
              <Textarea id="bp-links" rows={4} value={linksText} onChange={(e) => setLinksText(e.target.value)} onBlur={() => set({ links: textToLinks(linksText) })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bp-blogs">Blogs already on your website (one per line, so ideas never repeat them)</Label>
              <Textarea id="bp-blogs" rows={3} value={blogsText} onChange={(e) => setBlogsText(e.target.value)} onBlur={() => set({ knownBlogs: textToBlogs(blogsText) })} />
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
