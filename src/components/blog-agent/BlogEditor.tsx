import { useMemo, useState } from "react";
import { ArrowLeft, ArrowDown, ArrowUp, Check, Eye, Loader2, Plus, Save, Sparkles, Trash2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { reviewWithAi, writeSectionWithAi, writeWithAi } from "./ai";
import { openReviewFindings, readyGate, wasReviewed, withReview } from "./gate";
import { reviewerOn } from "./policy";
import { qualityItems } from "./quality";
import { blogText, safetyChecks } from "./safety";
import BlogPreview from "./BlogPreview";
import PicturePicker from "./PicturePicker";
import QualityCard from "./QualityCard";
import SeoCard from "./SeoCard";
import { generatePicture, saveBlogPicture } from "./picture-ai";
import { SafetyChecks, WhyThisTopic } from "./AgentNotes";
import PictureReview from "./PictureReview";
import { picturesToReview } from "./pictures";
import { rulesFor } from "./rules";
import { businessOf } from "./ai";
import { findLinks } from "./links";
import { readiness, seoItems, slugify, wordCount } from "./seo";
import { todayISO } from "./occasions";
import type { BlogAgentApi } from "./store";
import type { Blog } from "./types";

type Step = "write" | "check" | "publish";

export default function BlogEditor({ blog, api, onBack }: { blog: Blog; api: BlogAgentApi; onBack: () => void }) {
  const { settings } = api.state;
  const [step, setStep] = useState<Step>("write");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [pickFor, setPickFor] = useState<number | null>(null);
  const [makingAll, setMakingAll] = useState<string>("");
  const [secBusy, setSecBusy] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string>("");
  const set = (patch: Partial<Blog>) => api.updateBlog(blog.id, patch);
  const setSeo = (patch: Partial<Blog["seo"]>) => api.updateBlog(blog.id, (b) => ({ ...b, seo: { ...b.seo, ...patch } }));
  const items = useMemo(() => seoItems(blog, settings), [blog, settings]);
  const ready = useMemo(() => readiness(blog, settings), [blog, settings]);
  const links = useMemo(() => findLinks(blog, settings), [blog, settings]);
  const typeName = settings.types.find((t) => t.id === blog.type)?.name ?? blog.type;

  const runAi = async () => {
    if (!blog.title.trim()) {
      toast({ title: "Add a title first", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const d = await writeWithAi(blog, settings);
      // Pictures the person already chose stay; new ideas fill the other slots.
      const pics = d.pictures.length ? d.pictures.map((p, i) => (blog.pictures[i]?.src ? blog.pictures[i] : p)) : blog.pictures;
      api.updateBlog(blog.id, (b) => ({
        ...b,
        intro: d.intro,
        sections: d.sections,
        faq: d.faq,
        pictures: pics,
        seo: { ...b.seo, title: d.seo.title || b.seo.title, description: d.seo.description || b.seo.description },
      }));
      toast({ title: "Draft written", description: settings.autoPictures ? "Now choosing the pictures. You can change any of them." : "Read it, change anything, then open the Check step." });
      setBusy(false);
      if (settings.autoPictures) await fillPictures(pics);
    } catch (e) {
      toast({ title: "The AI writer is not available", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  /** Makes a picture with AI for every slot that has a description but no picture yet. */
  const fillPictures = async (pics: Blog["pictures"]) => {
    const todo = pics.map((p, i) => ({ p, i })).filter(({ p }) => !p.src && p.brief.trim().length >= 4).slice(0, 6);
    if (!todo.length) return 0;
    let made = 0;
    for (const { p, i } of todo) {
      setMakingAll(`Picture ${made + 1} of ${todo.length}…`);
      try {
        const r = await generatePicture(p.brief.trim(), blog.title, settings.picQuality, businessOf(settings));
        const { src } = await saveBlogPicture(r.image);
        api.updateBlog(blog.id, (b) => ({
          ...b,
          pictures: b.pictures.map((x, j) => (j === i && !x.src ? { ...x, src, source: "ai" as const, alt: x.alt.trim() ? x.alt : p.brief.trim().slice(0, 160) } : x)),
        }));
        made += 1;
      } catch (e) {
        toast({ title: "Stopped making pictures", description: `${e instanceof Error ? e.message : "Please try again."} You can choose or upload pictures yourself.`, variant: "destructive" });
        break;
      }
    }
    setMakingAll("");
    if (made) toast({ title: `Added ${made} picture${made > 1 ? "s" : ""}`, description: "Look at each one, and use Change picture to swap any of them." });
    return made;
  };

  const makeAllAi = async () => {
    const n = await fillPictures(blog.pictures);
    if (!n && !blog.pictures.some((p) => !p.src && p.brief.trim().length >= 4)) {
      toast({ title: "Nothing to make", description: "Add a short description of what a picture should show, in a slot that has no picture yet." });
    }
  };

  const needApproval = settings.approver === "manager" || rulesFor(settings.profile?.kind).needsApprover;
  const toReview = picturesToReview(blog);
  // The Ready check: one place decides whether this blog may be marked Ready or sent for approval.
  const gate = useMemo(
    () =>
      readyGate({
        problems: ready.problems,
        score: ready.score,
        targetScore: settings.targetScore,
        redWriting: qualityItems(blog, settings).filter((q) => q.level === "red").map((q) => q.title),
        safetyBad: safetyChecks(blog, settings.profile).filter((c) => c.level === "bad").map((c) => c.text),
        picturesToReview: toReview,
        reviewerOn: reviewerOn(settings),
        reviewed: wasReviewed(blog.checks),
        openFindings: openReviewFindings(blog.checks, blogText(blog)).length,
      }),
    [blog, settings, ready, toReview],
  );
  const [reviewing, setReviewing] = useState(false);
  const askReviewer = async () => {
    setReviewing(true);
    try {
      const findings = await reviewWithAi(blog, settings, api.state.blogs.map((x) => x.title));
      api.updateBlog(blog.id, { checks: withReview(blog.checks, findings) });
      const must = findings.filter((f) => f.level === "bad").length;
      toast({ title: must ? `The AI reviewer found ${must} thing${must > 1 ? "s" : ""} to look at` : "The AI reviewer found nothing unsupported", description: must ? "They are listed under Safety and fact checks." : undefined });
    } catch (e) {
      toast({ title: "The AI reviewer could not check this blog", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setReviewing(false);
    }
  };
  const acceptFinding = (index: number) => api.updateBlog(blog.id, { checks: (blog.checks ?? []).map((c, i) => (i === index ? { ...c, ok: true } : c)) });
  /** Checks the blog, then moves it on: straight to Ready, or to In Review when a manager approves first. */
  const markReady = () => {
    if (!gate.ok) {
      const first = gate.reasons[0];
      if (first.step !== "publish") setStep(first.step);
      toast({ title: gate.reasons.length > 1 ? `${gate.reasons.length} things to do before this is ready` : "One thing to do before this is ready", description: first.text, variant: "destructive" });
      return;
    }
    const checked = { ...blog.seo, score: ready.score, checkedAt: new Date().toISOString() };
    if (needApproval) {
      api.updateBlog(blog.id, { status: "In Review", seo: checked });
      toast({ title: "Sent for approval", description: "A manager can now approve it. Everyone with access sees it as In Review." });
    } else {
      api.updateBlog(blog.id, { status: "Ready", seo: checked });
      toast({ title: "Marked as ready", description: "It stays saved here. Publishing to the website is not connected yet." });
    }
    onBack();
  };
  const approve = () => {
    api.updateBlog(blog.id, { status: "Approved", approvedAt: new Date().toISOString() });
    toast({ title: "Approved", description: "It is saved as Approved for everyone." });
    onBack();
  };
  const [pubUrl, setPubUrl] = useState(blog.publishedUrl ?? "");
  const markPublished = () => {
    api.updateBlog(blog.id, { status: "Published", publishedAt: new Date().toISOString(), publishedUrl: pubUrl.trim() || undefined });
    toast({ title: "Marked as published", description: "This only records it here. The website is not connected, so nothing was sent." });
    onBack();
  };

  const stepBtn = (id: Step, n: number, label: string) => (
    <Button type="button" size="sm" variant={step === id ? "default" : "outline"} onClick={() => setStep(id)} className="gap-2">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-background/20 text-xs">{n}</span>
      {label}
    </Button>
  );

  /** "Save as draft": saves right now and keeps the blog as a draft. */
  const saveAsDraft = async () => {
    setSaving(true);
    const r = await api.saveBlogNow({ ...blog, status: "Draft", seo: { ...blog.seo, score: ready.score, checkedAt: new Date().toISOString() } });
    setSaving(false);
    if (r.ok && r.pending) {
      toast({ title: "Saved on this computer", description: r.message });
    } else if (r.ok) {
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      toast({ title: "Saved as draft", description: api.mode === "shared" ? "Everyone with access can see it on any computer." : "Saved in this browser only." });
    } else {
      toast({ title: "Could not save the draft", description: r.message ?? "Please try again.", variant: "destructive" });
    }
  };

  /** Writes (or rewrites) one section with AI. A blank heading lets the AI choose one. */
  const writeSection = async (i: number) => {
    setSecBusy(i);
    try {
      const cur = blog.sections[i];
      const r = await writeSectionWithAi({ ...blog, sections: blog.sections.filter((_, j) => j !== i) }, settings, cur?.h.trim() ?? "");
      api.updateBlog(blog.id, (b) => ({ ...b, sections: b.sections.map((x, j) => (j === i ? { h: x.h.trim() ? x.h : r.h, t: r.t } : x)) }));
      // The picture above this section (the first section's picture is the main picture).
      let pics = blog.pictures;
      const pb = r.picture?.brief?.trim() ?? "";
      if (settings.autoPictures && i > 0 && pb.length >= 4) {
        const slot = pics[i];
        if (!slot && i === pics.length) pics = [...pics, { brief: pb, alt: r.picture?.alt ?? "" }];
        else if (slot && !slot.src && !slot.brief.trim()) pics = pics.map((x, j) => (j === i ? { ...x, brief: pb, alt: x.alt || (r.picture?.alt ?? "") } : x));
        if (pics !== blog.pictures) api.updateBlog(blog.id, (b) => ({ ...b, pictures: pics }));
      }
      toast({ title: "Section written", description: "Read it and change anything you like." });
      setSecBusy(null);
      if (settings.autoPictures && pics !== blog.pictures) await fillPictures(pics);
    } catch (e) {
      toast({ title: "The AI writer is not available", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally {
      setSecBusy(null);
    }
  };

  /** Adds an empty section at the end and lets the AI fill it. */
  const addSectionWithAi = async () => {
    const i = blog.sections.length;
    api.updateBlog(blog.id, (b) => ({ ...b, sections: [...b.sections, { h: "", t: "" }] }));
    await writeSection(i);
  };

  /** Swaps a picture with the one next to it (up = earlier in the blog). */
  const movePic = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (!blog.pictures[i] || !blog.pictures[j]) return;
    const next = [...blog.pictures];
    [next[i], next[j]] = [next[j], next[i]];
    set({ pictures: next });
  };

  const setPic = (i: number, patch: Partial<Blog["pictures"][number]>) =>
    set({ pictures: blog.pictures.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  /** One picture slot. The choose / upload button sits above the picture, like in the design. */
  const picSlot = (i: number, label: string) => {
    const p = blog.pictures[i];
    if (!p) {
      if (i !== blog.pictures.length) return null;
      return (
        <div className="rounded-md border border-dashed p-3">
          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => { set({ pictures: [...blog.pictures, { brief: "", alt: "" }] }); setPickFor(i); }}>
            <Plus className="h-4 w-4" /> Add a picture here
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-2 rounded-md border bg-muted/30 p-3" data-testid={`pic-slot-${i}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">{label}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setPickFor(i)}>
              {p.src ? "Change picture" : "Choose or upload picture"}
            </Button>
            <Button type="button" variant="outline" size="icon" aria-label={`Move ${label} up (swap with the picture before it)`} title="Swap with the picture before" disabled={i === 0} onClick={() => movePic(i, -1)}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button type="button" variant="outline" size="icon" aria-label={`Move ${label} down (swap with the picture after it)`} title="Swap with the picture after" disabled={i >= blog.pictures.length - 1} onClick={() => movePic(i, 1)}>
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${label}`} onClick={() => set({ pictures: blog.pictures.filter((_, j) => j !== i) })}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div
          className="flex aspect-[16/7] w-full items-center justify-center rounded bg-muted bg-cover bg-center text-center text-xs text-muted-foreground"
          style={p.src ? { backgroundImage: `url("${p.src}")` } : undefined}
          role="img"
          aria-label={p.alt || p.brief || label}
        >
          {!p.src && "No picture yet"}
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <Input aria-label={`${label} brief`} value={p.brief} onChange={(e) => setPic(i, { brief: e.target.value })} placeholder="What it should show" />
          <Input aria-label={`${label} description`} value={p.alt} onChange={(e) => setPic(i, { alt: e.target.value })} placeholder="Description for screen readers" />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="gap-1 px-0">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold tracking-tight">{blog.title || "Untitled blog"}</h2>
          <Badge variant="secondary">{blog.status}</Badge>
          <Badge variant="outline">{typeName}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savedAt && <span className="text-xs text-muted-foreground" role="status">Saved at {savedAt}</span>}
          <Button type="button" size="sm" className="gap-2" disabled={saving} onClick={saveAsDraft}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save as draft
          </Button>
          <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => setPreview(true)}>
            <Eye className="h-4 w-4" /> Preview
          </Button>
        </div>
      </div>
      <BlogPreview blog={blog} settings={settings} allBlogs={api.state.blogs} open={preview} onOpenChange={setPreview} />
      <PicturePicker
        open={pickFor !== null}
        onOpenChange={(v) => !v && setPickFor(null)}
        settings={settings}
        brief={pickFor !== null ? (blog.pictures[pickFor]?.brief ?? "") : ""}
        blogTitle={blog.title}
        onPick={(p) => {
          const i = pickFor;
          if (i === null) return;
          set({ pictures: blog.pictures.map((x, j) => (j === i ? { ...x, review: x.review ? ("kept" as const) : undefined, suggest: undefined, src: p.src, source: p.source, alt: x.alt.trim() ? x.alt : (p.alt ?? x.alt), brief: x.brief.trim() ? x.brief : (p.brief ?? x.brief) } : x)) });
          toast({ title: "Picture changed" });
        }}
      />
      <div className="flex flex-wrap gap-2">
        {stepBtn("write", 1, "Write")}
        {stepBtn("check", 2, "Check")}
        {stepBtn("publish", 3, "Publish")}
      </div>

      {step === "write" && (
        <div className="space-y-4">
          <WhyThisTopic blog={blog} />
          <PictureReview blog={blog} api={api} onChoose={(i) => setPickFor(i)} />
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="text-base">The basics</CardTitle>
                <CardDescription>Write the blog yourself, or let the AI write a first draft you can change.</CardDescription>
              </div>
              {makingAll && <span className="mr-2 text-xs text-muted-foreground" role="status">Choosing pictures… {makingAll}</span>}
              <Button type="button" onClick={runAi} disabled={busy || !!makingAll} className="gap-2">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Write with AI
              </Button>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="ba-title">Title</Label>
                <Input id="ba-title" value={blog.title} onChange={(e) => set({ title: e.target.value, seo: { ...blog.seo, slug: blog.seo.slug || slugify(e.target.value) } })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ba-type">Topic type</Label>
                <select id="ba-type" value={blog.type} onChange={(e) => set({ type: e.target.value })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  {settings.types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ba-kw">Search phrase</Label>
                <Input id="ba-kw" value={blog.seo.keyword} onChange={(e) => setSeo({ keyword: e.target.value })} placeholder={(settings.phrases.split(",")[0] ?? "").trim() ? `for example: ${settings.phrases.split(",")[0].trim()}` : "the words people would search for"} />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="ba-intro">Introduction</Label>
                <Textarea id="ba-intro" rows={5} value={blog.intro} onChange={(e) => set({ intro: e.target.value })} placeholder="Two short paragraphs. Use the search phrase in the first one." />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Main picture (top of the blog)</Label>
                {picSlot(0, "Main picture")}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sections and pictures</CardTitle>
              <CardDescription>Use "- " at the start of a line for a bullet list. For a table, write one row per line with " | " between cells; the first line is the heading row. Words from your link list (Business profile) link to your pages by themselves.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {blog.sections.map((s, i) => (
                <div key={i} className="space-y-2">
                  {i > 0 && picSlot(i, `Picture above section ${i + 1}`)}
                  <div className="space-y-2 rounded-md border p-3">
                    <div className="flex items-center gap-2">
                      <Input aria-label={`Section ${i + 1} heading`} value={s.h} onChange={(e) => set({ sections: blog.sections.map((x, j) => (j === i ? { ...x, h: e.target.value } : x)) })} placeholder="Heading (leave empty and the AI will choose one)" />
                      <Button type="button" variant="outline" size="sm" className="gap-1 whitespace-nowrap" disabled={secBusy !== null || busy} onClick={() => writeSection(i)}>
                        {secBusy === i ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                        {s.t.trim() ? "Rewrite with AI" : "Write with AI"}
                      </Button>
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove section" onClick={() => set({ sections: blog.sections.filter((_, j) => j !== i) })}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Textarea aria-label={`Section ${i + 1} text`} rows={5} value={s.t} onChange={(e) => set({ sections: blog.sections.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)) })} />
                  </div>
                </div>
              ))}
              {blog.sections.length > 0 && picSlot(blog.sections.length, "Picture after the last section")}
              {blog.pictures.slice(blog.sections.length + 1).map((_, k) => {
                const i = blog.sections.length + 1 + k;
                return <div key={`extra-${i}`}>{picSlot(i, `Extra picture ${i + 1} (at the end)`)}</div>;
              })}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => set({ sections: [...blog.sections, { h: "", t: "" }] })}>
                  <Plus className="h-4 w-4" /> Add a section
                </Button>
                <Button type="button" variant="outline" size="sm" className="gap-1" disabled={secBusy !== null || busy} onClick={addSectionWithAi}>
                  <Sparkles className="h-4 w-4" /> Add a section and write it with AI
                </Button>
                {settings.pictures !== "web" && (
                  <Button type="button" size="sm" className="gap-2" disabled={!!makingAll} onClick={makeAllAi}>
                    {makingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {makingAll || "Make pictures for the empty slots"}
                  </Button>
                )}
              </div>
              {settings.pictures !== "web" && <p className="text-xs text-muted-foreground">AI pictures use the "What it should show" line and use AI credits for each picture.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Questions and answers (FAQ)</CardTitle>
              <CardDescription>Three or more questions help the search score.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {blog.faq.map((f, i) => (
                <div key={i} className="space-y-2 rounded-md border p-3">
                  <div className="flex items-center gap-2">
                    <Input aria-label={`Question ${i + 1}`} value={f.q} onChange={(e) => set({ faq: blog.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} placeholder="Question" />
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove question" onClick={() => set({ faq: blog.faq.filter((_, j) => j !== i) })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <Textarea aria-label={`Answer ${i + 1}`} rows={2} value={f.a} onChange={(e) => set({ faq: blog.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} placeholder="Answer" />
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => set({ faq: [...blog.faq, { q: "", a: "" }] })}>
                <Plus className="h-4 w-4" /> Add a question
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">How it appears in a search result</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="space-y-1">
                <Label htmlFor="ba-st">Search title ({blog.seo.title.length}/60)</Label>
                <Input id="ba-st" value={blog.seo.title} onChange={(e) => setSeo({ title: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ba-sd">Search description ({blog.seo.description.length}, aim for 120 to 160)</Label>
                <Textarea id="ba-sd" rows={2} value={blog.seo.description} onChange={(e) => setSeo({ description: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ba-slug">Web address</Label>
                <Input id="ba-slug" value={blog.seo.slug} onChange={(e) => setSeo({ slug: slugify(e.target.value) })} />
              </div>
            </CardContent>
          </Card>
          <div className="flex justify-end">
            <Button type="button" onClick={() => setStep("check")}>Next: Check</Button>
          </div>
        </div>
      )}

      {step === "check" && (
        <div className="space-y-4">
          <SeoCard blog={blog} settings={settings} onChange={(b) => api.updateBlog(blog.id, () => b)} />

          <QualityCard blog={blog} settings={settings} onChange={(b) => api.updateBlog(blog.id, () => b)} />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Safety checks</CardTitle>
              <CardDescription>The agent never publishes avoided words, prices or percentages.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {ready.problems.length === 0 ? (
                <div className="flex items-center gap-2 text-green-700"><Check className="h-4 w-4" /> No problems found.</div>
              ) : (
                ready.problems.map((p) => (
                  <div key={p} className="flex items-start gap-2 text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 flex-none" /> {p}</div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Links to your pages</CardTitle>
              <CardDescription>
                {settings.links.on ? `Words from your link list link to your pages. First mention only, up to ${settings.links.max}.` : "Automatic links are switched off in Settings."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {links.length === 0 && <p className="text-sm text-muted-foreground">No linkable words found yet. Add them in Settings, Business profile.</p>}
              {links.map((l) => (
                <div key={l.to} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
                  <div>
                    <b>{l.phrase}</b> opens {l.label} <span className="text-xs text-muted-foreground">{l.to} · {l.where}</span>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => set({ noLink: { ...blog.noLink, [l.to]: !l.removed } })}>
                    {l.removed ? "Add back" : "Remove"}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={() => setStep("write")}>Back: Write</Button>
            <Button type="button" onClick={() => setStep("publish")}>Next: Publish</Button>
          </div>
        </div>
      )}

      {step === "publish" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mark as ready</CardTitle>
            <CardDescription>
              Publishing to the website is not connected yet. For now a ready blog stays saved here, so it is waiting when the connection is added.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className={`rounded-md border p-3 text-sm ${gate.ok ? "border-green-500" : "border-amber-400"}`} data-testid="ready-check">
              {gate.ok ? (
                `Ready check passed. Search score ${ready.score}, no open problems.`
              ) : (
                <>
                  <div className="font-medium">Before this blog can be {needApproval ? "sent for approval" : "marked as ready"}:</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {gate.reasons.map((r) => (
                      <li key={r.text}>
                        {r.text}{" "}
                        {r.step !== "publish" && <button type="button" className="underline" onClick={() => setStep(r.step)}>Open {r.step === "check" ? "Check" : "Write"}</button>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="ba-date">Planned publish date (optional)</Label>
              <Input id="ba-date" type="date" min={todayISO()} value={blog.date ?? ""} onChange={(e) => set({ date: e.target.value })} className="max-w-xs" />
              <p className="text-xs text-muted-foreground">It is only a note for now. Nothing is scheduled on the website.</p>
            </div>
            <SafetyChecks blog={blog} onAccept={acceptFinding} />
            <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm" data-testid="reviewer-box">
              <div className="min-w-[220px] flex-1">
                <div className="font-medium">AI reviewer</div>
                <div className="text-xs text-muted-foreground">
                  A second AI reads the blog against your business facts and lists anything it cannot support. It changes nothing. Uses a little AI credit.
                  {wasReviewed(blog.checks) ? " It has read this blog; ask again after big changes." : reviewerOn(settings) ? " It must read this blog once before it can be ready." : ""}
                </div>
              </div>
              <Button type="button" variant="outline" onClick={askReviewer} disabled={reviewing} className="gap-2">
                {reviewing && <Loader2 className="h-4 w-4 animate-spin" />} {wasReviewed(blog.checks) ? "Ask the AI reviewer again" : "Ask the AI reviewer"}
              </Button>
            </div>
            {toReview > 0 && blog.status === "Draft" && (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                {toReview} picture{toReview > 1 ? "s" : ""} from the Blog Agent still need{toReview > 1 ? "" : "s"} your decision. Open the Write step to review {toReview > 1 ? "them" : "it"}.
              </p>
            )}
            <div className="space-y-2">
              {(blog.status === "Ready" || blog.status === "Approved") && (
                <div className="space-y-1">
                  <Label htmlFor="ba-puburl">Address of the published blog (optional)</Label>
                  <Input id="ba-puburl" value={pubUrl} onChange={(e) => setPubUrl(e.target.value)} placeholder="https://" className="max-w-md" />
                  <p className="text-xs text-muted-foreground">Only a note for the team. Pressing the button below sends nothing to the website.</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {blog.status === "Draft" && <Button type="button" onClick={markReady} disabled={!gate.ok} data-testid="mark-ready">{needApproval ? "Send for approval" : "Mark as ready"}</Button>}
                {blog.status === "In Review" && <Button type="button" onClick={approve}>Approve</Button>}
                {(blog.status === "Ready" || blog.status === "Approved") && <Button type="button" onClick={markPublished}>Mark as published</Button>}
                <Button type="button" variant="outline" onClick={() => setStep("check")}>Back: Check</Button>
                {blog.status !== "Draft" && (
                  <Button type="button" variant="ghost" onClick={() => api.updateBlog(blog.id, { status: "Draft", approvedAt: undefined, publishedAt: undefined })}>Move back to draft</Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
