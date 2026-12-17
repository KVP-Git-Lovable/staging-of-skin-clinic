import type { UsageMeter } from "./cost";
import { findPagePictures, type PagePicture } from "./page-pictures";
import { generatePicture, saveBlogPicture } from "./picture-ai";
import { choosePictureSource, type AiSkip } from "./picture-plan";
import { rulesFor } from "./rules";
import { tokens } from "./topics";
import type { Blog, BlogPicture, BusinessProfile } from "./types";

export const MAX_AI_PICTURES = 4;

/** Pictures the company's own website shows (its home page). Failing to read it just means none. */
export async function websitePictures(profile?: BusinessProfile): Promise<PagePicture[]> {
  if (!profile?.url) return [];
  try {
    return (await findPagePictures(profile.url)).pictures.slice(0, 60);
  } catch {
    return [];
  }
}

const nameOf = (src: string) => decodeURIComponent(src.split("?")[0].split("/").pop() ?? "").replace(/[-_.]+/g, " ");

/** The website picture whose description or file name shares the most words with the brief. */
export function bestWebsitePicture(brief: string, pool: PagePicture[], used: Set<string>): PagePicture | null {
  const want = tokens(brief);
  let best: PagePicture | null = null;
  let bestN = 0;
  for (const p of pool) {
    if (used.has(p.src)) continue;
    const have = tokens(`${p.alt} ${nameOf(p.src)}`);
    const n = want.filter((w) => have.includes(w)).length;
    if (n > bestN) {
      best = p;
      bestN = n;
    }
  }
  return bestN >= 1 ? best : null;
}

export interface PicturePlan {
  pictures: BlogPicture[];
  website: number;
  ai: number;
  needPhoto: number;
  /** Slots that could have had an AI picture but did not, by reason. */
  aiSkipped: Partial<Record<AiSkip, number>>;
}

/**
 * Decides, for each picture slot of a draft, where its picture comes from (the rule is in
 * picture-plan.ts). Quick mode: the company's own website pictures. Deep mode: an AI picture for
 * every general scene, within the run's limit and spending cap, with a website picture as the
 * fallback. Products, people and anything else the industry rules say must be real are never made
 * by AI. Every picture is marked "review". In "suggest" mode it is kept aside until a person adds it.
 */
export async function planPictures(
  blog: Blog,
  ctx: {
    profile?: BusinessProfile;
    pool: PagePicture[];
    used: Set<string>;
    mode: "quick" | "deep";
    pictureMode: "attach" | "suggest";
    quality: "fast" | "standard" | "premium";
    aiLeft: () => number;
    /** True when one more AI picture still fits under the run's spending cap. */
    canAfford: () => boolean;
    meter: UsageMeter;
    onAi?: () => void;
  },
): Promise<PicturePlan> {
  const real = rulesFor(ctx.profile?.kind).realOnly;
  const out: BlogPicture[] = [];
  const plan: PicturePlan = { pictures: out, website: 0, ai: 0, needPhoto: 0, aiSkipped: {} };
  for (const p of blog.pictures) {
    if (p.src) {
      out.push(p);
      continue;
    }
    const text = `${p.brief} ${p.alt}`;
    const alt = p.alt.trim() ? p.alt : p.brief.trim().slice(0, 160);
    const hold = (src: string, source: "website" | "ai"): BlogPicture =>
      ctx.pictureMode === "suggest" ? { ...p, alt, review: "review", suggest: { src, source } } : { ...p, alt, src, source, review: "review" };
    const mustBeReal = !!real && real.test(text);
    const web = p.brief.trim() ? bestWebsitePicture(text, ctx.pool, ctx.used) : null;
    const choice = choosePictureSource({
      mode: ctx.mode,
      mustBeReal,
      hasBrief: p.brief.trim().length >= 4,
      hasWebsiteMatch: !!web,
      aiLeft: ctx.aiLeft(),
      canAfford: ctx.canAfford(),
    });
    if (choice.aiSkipped && choice.aiSkipped !== "no-brief") plan.aiSkipped[choice.aiSkipped] = (plan.aiSkipped[choice.aiSkipped] ?? 0) + 1;
    let source = choice.first;
    if (source === "ai") {
      try {
        const made = await generatePicture(p.brief.trim(), blog.title, ctx.quality, undefined, ctx.meter);
        const stored = await saveBlogPicture(made.image);
        ctx.onAi?.();
        plan.ai += 1;
        out.push(hold(stored.src, "ai"));
        continue;
      } catch {
        // A picture that could not be made falls back to a website picture, or is left for a person. The draft is still saved.
        source = choice.fallback;
      }
    }
    if (source === "website" && web) {
      ctx.used.add(web.src);
      plan.website += 1;
      out.push(hold(web.src, "website"));
      continue;
    }
    if (mustBeReal) plan.needPhoto += 1;
    out.push({ ...p, alt, review: "review" });
  }
  return plan;
}

/** How many of a blog's pictures still wait for a person's decision. */
export const picturesToReview = (b: Blog) => b.pictures.filter((p) => p.review === "review").length;
