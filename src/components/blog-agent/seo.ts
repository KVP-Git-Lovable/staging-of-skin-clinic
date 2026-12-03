import { activeLinkCount } from "./links";
import type { AgentSettings, Blog } from "./types";

export interface SeoItem {
  id: string;
  label: string;
  detail: string;
  ok: boolean;
  points: number;
  got: number;
  /** What to do to earn the missing points (shown in the "What to do" column). */
  tip: string;
}

/**
 * Matches the search phrase even when small filler words sit between its words,
 * so "diamond jewellery in Mangalore" counts for "diamond jewellery mangalore".
 */
export function phraseMatcher(phrase: string): (text: string) => boolean {
  const words = phrase
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return () => false;
  const re = new RegExp(`\\b${words.join("(?:\\s+(?:in|of|for|the|a|an|and))?\\s+")}\\b`, "i");
  return (text: string) => re.test(text);
}

export function blogText(b: Blog): string {
  return [b.intro, ...b.sections.flatMap((s) => [s.h, s.t]), ...b.faq.flatMap((f) => [f.q, f.a])].join(" ");
}

export const wordCount = (b: Blog) => blogText(b).split(/\s+/).filter(Boolean).length;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+$/g, "");
}

/** The checklist behind the search score. It is a checklist, not Google's ranking. */
export function seoItems(b: Blog, settings: AgentSettings): SeoItem[] {
  const kw = b.seo.keyword.trim().toLowerCase();
  const has = phraseMatcher(kw);
  const headings = [b.title, ...b.sections.map((s) => s.h)];
  const words = wordCount(b);
  const links = activeLinkCount(b, settings);
  const nSections = b.sections.filter((s) => s.h.trim()).length;
  const nFaq = b.faq.filter((f) => f.q.trim() && f.a.trim()).length;
  const withAlt = b.pictures.filter((p) => p.alt.trim().length > 10).length;
  const t = b.seo.title;
  const d = b.seo.description;
  const noKw = "Add a search phrase in the Write step, or press Improve with AI to choose one.";
  const mk = (id: string, label: string, points: number, got: number, detail: string, tip: string): SeoItem => ({
    id,
    label,
    points,
    got: Math.max(0, Math.min(points, Math.round(got))),
    ok: Math.round(got) >= points,
    detail,
    tip,
  });
  return [
    mk(
      "title",
      "Search title",
      10,
      (t.length >= 25 && t.length <= 60 ? 5 : t.length > 60 ? 2 : 0) + (kw && has(t) ? 5 : 0),
      `${t.length} characters`,
      !kw ? noKw : t.length > 60 ? `Shorten the search title to 60 characters or fewer (now ${t.length}).` : !has(t) ? "Add your main phrase to the search title." : "Make the search title a little longer (25 characters or more).",
    ),
    mk(
      "desc",
      "Search description",
      10,
      (d.length >= 120 && d.length <= 160 ? 6 : d.length >= 100 && d.length <= 180 ? 3 : 0) + (kw && has(d) ? 4 : 0),
      `${d.length} characters`,
      !kw ? noKw : d.length > 160 ? `Shorten the description to 160 characters or fewer (now ${d.length}).` : d.length < 120 ? `Make the description 120 to 160 characters (now ${d.length}).` : "Add your main phrase to the description.",
    ),
    mk("intro", "Main phrase in the introduction", 15, kw && has(b.intro) ? 15 : 0, kw ? "Looked in the introduction" : "No search phrase yet", !kw ? noKw : "Use your main phrase in the introduction."),
    mk("heading", "Main phrase in a heading", 10, kw && headings.some((h) => has(h)) ? 10 : 0, kw ? "Looked in the title and headings" : "No search phrase yet", !kw ? noKw : "Use your main phrase in one heading."),
    mk("sections", "At least 4 sections", 10, 10 * Math.min(1, nSections / 4), `${nSections} sections`, `Add more sections (${nSections} of 4).`),
    mk("words", "About 600 words or more", 15, 15 * Math.min(1, words / 600), `${words} words`, `This blog is about ${words} words. Aim for 600 or more.`),
    mk(
      "alt",
      "Every picture has a description",
      10,
      b.pictures.length ? 10 * (withAlt / b.pictures.length) : 0,
      `${b.pictures.length} pictures`,
      b.pictures.length === 0 ? "Add at least one picture, with a description." : `${b.pictures.length - withAlt} picture(s) need a picture description.`,
    ),
    mk("faq", "A short FAQ", 10, 10 * (Math.min(3, nFaq) / 3), `${b.faq.length} questions`, `Add a short FAQ (${nFaq} of 3 questions).`),
    mk("links", "Links to your pages (2 to 5)", 5, links >= 2 && links <= 5 ? 5 : links === 1 ? 2 : 0, `${links} links`, links > 5 ? `Too many links (${links}). Keep it to 5 or fewer.` : `Mention collection names such as rings or pendants in the text (${links} of 2).`),
    mk(
      "slug",
      "Web address",
      5,
      b.seo.slug.length > 0 && b.seo.slug.length <= 70 && kw && has(b.seo.slug.replace(/-/g, " ")) ? 5 : b.seo.slug ? 2 : 0,
      `/${b.seo.slug}`,
      !kw ? noKw : "Put your main phrase in the web address.",
    ),
  ];
}

export const seoScore = (b: Blog, settings: AgentSettings) => seoItems(b, settings).reduce((a, x) => a + x.got, 0);

/** Things the agent must never publish: avoided words, prices, percentages. */
export function problems(b: Blog, settings: AgentSettings): string[] {
  const text = blogText(b).toLowerCase();
  const out: string[] = [];
  settings.avoidWords
    .split(",")
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
    .forEach((w) => {
      if (text.includes(w)) out.push(`The blog uses "${w}", which you asked to avoid.`);
    });
  if (/(₹|rs\.?\s?\d|inr\s?\d)/i.test(blogText(b))) out.push("The blog quotes a price. Prices change, so please remove it.");
  if (/\d+\s?%/.test(blogText(b))) out.push("The blog uses a percentage. Please remove it or check it.");
  if (!b.title.trim()) out.push("The blog has no title.");
  return out;
}

/** Ready to mark Ready: no problems, and the score reaches the target in Settings. */
export function readiness(b: Blog, settings: AgentSettings) {
  const pr = problems(b, settings);
  const sc = seoScore(b, settings);
  const level = pr.length ? "bad" : sc < settings.targetScore ? "warn" : "ok";
  return { problems: pr, score: sc, level } as const;
}
