import { phraseMatcher, problems, seoItems, seoScore, slugify, wordCount } from "./seo";
import type { AgentSettings, Blog } from "./types";

/** What the AI step may change. Everything is optional and checked before it is applied. */
export interface AiPatch {
  seo?: { title?: string; description?: string };
  intro?: string;
  headings?: Array<{ index: number; h: string }>;
  additions?: Array<{ index: number; text: string }>;
  faq?: Array<{ q: string; a: string }>;
  alts?: Array<{ index: number; alt: string }>;
}

export interface FailingCheck {
  id: string;
  label: string;
  tip: string;
}

export type Fixer = (blog: Blog, failing: FailingCheck[]) => Promise<AiPatch>;

export interface ImproveProgress {
  round: number;
  rounds: number;
  step: string;
  score: number;
  before: number;
}

export interface ImproveOutcome {
  blog: Blog;
  before: number;
  after: number;
  log: string[];
  /** Set when the AI step could not run. Rule-based fixes are still kept. */
  aiError?: string;
}

const MAX_ROUNDS = 3;
const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

const cutAtWord = (s: string, max: number) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).trim();
};

/**
 * Free fixes that need no AI: the search phrase, search title, web address and picture
 * descriptions. They never change the blog's text.
 */
export function ruleFixes(b: Blog, s: AgentSettings): { blog: Blog; log: string[] } {
  const log: string[] = [];
  const seo = { ...b.seo };
  let pictures = b.pictures;

  if (!seo.keyword.trim()) {
    const options = s.phrases.split(",").map((x) => x.trim()).filter(Boolean);
    const titleWords = b.title.toLowerCase().split(/\W+/);
    const best = options
      .map((o) => ({ o, n: o.toLowerCase().split(/\s+/).filter((w) => titleWords.includes(w)).length }))
      .sort((x, y) => y.n - x.n)[0];
    if (best) {
      seo.keyword = best.o;
      log.push(`Chose the search phrase "${best.o}" from your Settings.`);
    }
  }
  const kw = seo.keyword.trim();

  if (kw && !(seo.title.length >= 25 && seo.title.length <= 60 && seo.title.toLowerCase().includes(kw.toLowerCase()))) {
    const K = titleCase(kw);
    const withTitle = `${K}: ${b.title}`;
    const brand = s.profile?.name?.trim();
    const withBrand = brand ? `${K} | ${brand}` : "";
    seo.title = withTitle.length <= 60 ? withTitle : withBrand && withBrand.length <= 60 ? withBrand : cutAtWord(K, 60);
    log.push("Rewrote the search title to include your main phrase.");
  }

  const wantSlug = slugify(kw && !phraseMatcher(kw)(b.title) ? `${kw} ${b.title}` : b.title);
  const slugWords = seo.slug.replace(/-/g, " ").toLowerCase();
  if (kw && !(seo.slug && slugWords.includes(kw.toLowerCase()))) {
    seo.slug = slugify(cutAtWord(wantSlug.replace(/-/g, " "), 60));
    log.push("Put your main phrase in the web address.");
  } else if (!seo.slug && b.title) {
    seo.slug = slugify(b.title);
    log.push("Made a web address from the title.");
  }

  if (pictures.some((p) => p.alt.trim().length <= 10)) {
    pictures = pictures.map((p, i) =>
      p.alt.trim().length > 10 ? p : { ...p, alt: cutAtWord(p.brief.trim().length > 10 ? p.brief.trim() : `Picture ${i + 1} for ${b.title}`, 140) },
    );
    log.push("Added descriptions to pictures that had none.");
  }

  const changed = log.length > 0;
  return { blog: changed ? { ...b, seo, pictures } : b, log };
}

/** Applies an AI patch only where it is sensible, and refuses it if it adds a problem. */
export function applyPatch(b: Blog, patch: AiPatch, s: AgentSettings): { blog: Blog; log: string[]; rejected?: string } {
  const log: string[] = [];
  const next: Blog = { ...b, seo: { ...b.seo }, sections: b.sections.map((x) => ({ ...x })), faq: [...b.faq], pictures: b.pictures.map((p) => ({ ...p })) };

  const t = patch.seo?.title?.trim();
  if (t && t.length >= 25 && t.length <= 60) {
    next.seo.title = t;
    log.push("Updated the search title.");
  }
  const d = patch.seo?.description?.trim();
  if (d && d.length >= 100 && d.length <= 175) {
    next.seo.description = d;
    log.push("Updated the search description.");
  }
  const intro = patch.intro?.trim();
  if (intro && b.intro.trim() && intro.length >= b.intro.length * 0.6 && intro.length <= b.intro.length * 1.5 + 200) {
    next.intro = intro;
    log.push("Worked your main phrase into the introduction.");
  }
  for (const h of (patch.headings ?? []).slice(0, 2)) {
    if (Number.isInteger(h.index) && next.sections[h.index] && h.h.trim().length >= 5 && h.h.trim().length <= 120) {
      next.sections[h.index].h = h.h.trim();
      log.push("Improved a heading.");
    }
  }
  for (const a of (patch.additions ?? []).slice(0, 3)) {
    if (Number.isInteger(a.index) && next.sections[a.index] && a.text.trim().length >= 40 && a.text.length <= 1500) {
      const cur = next.sections[a.index].t.trimEnd();
      next.sections[a.index].t = `${cur}${cur ? "\n\n" : ""}${a.text.trim()}`;
      log.push("Added a little more text to a section.");
    }
  }
  const have = new Set(next.faq.map((f) => f.q.trim().toLowerCase()));
  for (const f of (patch.faq ?? []).slice(0, 6)) {
    if (f.q?.trim() && f.a?.trim() && !have.has(f.q.trim().toLowerCase()) && next.faq.length < 8) {
      next.faq.push({ q: f.q.trim(), a: f.a.trim() });
      have.add(f.q.trim().toLowerCase());
    }
  }
  if (next.faq.length > b.faq.length) log.push("Added questions to the FAQ.");
  for (const a of patch.alts ?? []) {
    if (Number.isInteger(a.index) && next.pictures[a.index] && next.pictures[a.index].alt.trim().length <= 10 && a.alt.trim().length > 10) {
      next.pictures[a.index].alt = a.alt.trim().slice(0, 160);
      log.push("Added a picture description.");
    }
  }

  // Never accept an edit that brings in an avoided word, a price or a percentage.
  const before = new Set(problems(b, s));
  const added = problems(next, s).filter((p) => !before.has(p));
  if (added.length) return { blog: b, log: [], rejected: added[0] };
  return { blog: next, log: [...new Set(log)] };
}

const failingOf = (b: Blog, s: AgentSettings): FailingCheck[] =>
  seoItems(b, s).filter((i) => !i.ok).map((i) => ({ id: i.id, label: i.label, tip: i.tip }));

/**
 * Raises the search score toward the target in Settings: free fixes first, then up to three
 * AI rounds that each change only what is missing. Stops when the target is reached, when a
 * round makes no progress, or when the AI step fails (the free fixes are kept).
 */
export async function improveBlog(b: Blog, s: AgentSettings, fixer: Fixer, onProgress?: (p: ImproveProgress) => void): Promise<ImproveOutcome> {
  const before = seoScore(b, s);
  const log: string[] = [];
  let cur = b;
  let aiError: string | undefined;
  // The quality level in Settings decides how many AI rounds are allowed (never more than three).
  const rounds = Math.max(0, Math.min(MAX_ROUNDS, Math.round(s.improveRounds ?? MAX_ROUNDS)));
  const tell = (round: number, step: string) => onProgress?.({ round, rounds: Math.max(1, rounds), step, score: seoScore(cur, s), before });

  tell(1, "Looking at what is missing");
  const free = ruleFixes(cur, s);
  cur = free.blog;
  log.push(...free.log);

  for (let round = 1; round <= rounds; round++) {
    const score = seoScore(cur, s);
    const failing = failingOf(cur, s);
    if (score >= s.targetScore && failing.length === 0) break;
    if (score >= s.targetScore) break;
    if (!failing.length) break;
    tell(round, round === 1 ? "Asking the AI to fix what is missing" : "Checking again and fixing what is left");
    try {
      const patch = await fixer(cur, failing);
      const applied = applyPatch(cur, patch, s);
      if (applied.rejected) {
        log.push(`Skipped an AI edit because it would add a problem: ${applied.rejected}`);
        break;
      }
      const after = seoScore(applied.blog, s);
      if (after <= score && !applied.log.length) break; // no progress
      cur = applied.blog;
      log.push(...applied.log);
      tell(round, "Recalculating the score");
    } catch (e) {
      aiError = e instanceof Error ? e.message : "The AI step could not run.";
      break;
    }
  }
  return { blog: cur, before, after: seoScore(cur, s), log: [...new Set(log)], aiError };
}

export { wordCount };
