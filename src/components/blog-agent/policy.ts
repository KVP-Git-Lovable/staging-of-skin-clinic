// Blog Agent: the admin's settings ("policy") and the three quality levels.
//
// Two levels of settings:
//   - AgentSettings (types.ts): what the person running the Blog Agent chooses. Few, plain choices.
//   - AgentPolicy (here): what an admin decides. It defines what each quality level means, the
//     highest limits the plain page may reach, and the prices used for the cost estimates.
// Choosing a quality level copies that level's values into the settings the rest of the Blog
// Agent already reads (search score target, picture quality and so on), so nothing else changes.
// This file has no imports from the app, so the rules can be tested on their own.

export type Quality = "economy" | "balanced" | "best";
export const QUALITIES: Quality[] = ["economy", "balanced", "best"];
export const QUALITY_LABEL: Record<Quality, string> = { economy: "Economy", balanced: "Balanced", best: "Best" };

export type PicQuality = "fast" | "standard" | "premium";

/** What one quality level means. */
export interface LevelBundle {
  /** Search score a blog must reach before it counts as ready. */
  targetScore: 70 | 80 | 90;
  /** AI rounds the "improve" step may use to reach the target (0 = only the free fixes). */
  improveRounds: number;
  picQuality: PicQuality;
  /** Most AI pictures one Blog Agent run may make (Deep mode). */
  maxAiPictures: number;
  /** Choose or make the pictures whenever a draft or section is written. */
  autoPictures: boolean;
  /** Put the agent's pictures in the blog for review, or only suggest them. */
  pictureMode: "attach" | "suggest";
  /** Most automatic links in one blog. */
  linkMax: 3 | 5 | 8;
  /** A second AI reads each draft against the business facts (the AI reviewer). */
  reviewer: boolean;
}

export interface Rates {
  usdToInr: number;
  textInUsdPerMillion: number;
  textOutUsdPerMillion: number;
  imageUsd: Record<PicQuality, number>;
}

export type Creativity = "low" | "medium" | "high";
/** The model every Blog Agent function was built and tested with. The server always falls back to it. */
export const DEFAULT_MODEL = "google/gemini-3-flash-preview";
/** A model name as the AI gateway writes them: "provider/model-name". */
export const isModelId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{2,30}\/[a-z0-9][a-z0-9.-]{1,60}$/.test(v);

export interface AgentPolicy {
  levels: Record<Quality, LevelBundle>;
  /** Applied on the server (see supabase/functions/_shared/blog-agent-policy.ts). */
  ai: {
    /** The AI model that writes, improves and researches. */
    model: string;
    /** How freely the writer words things. */
    creativity: Creativity;
  };
  limits: {
    /** The highest "spending cap for one run" the plain page offers, in rupees. */
    maxRunCapInr: number;
    /** The highest "runs a day" the plain page offers. */
    maxDailyRuns: number;
    /** The most all Blog Agent AI calls may spend in a month, in rupees. Null means no monthly limit. */
    monthlyLimitInr: number | null;
  };
  rates: Rates;
}

export const DEFAULT_RATES: Rates = {
  usdToInr: 90,
  textInUsdPerMillion: 0.5,
  textOutUsdPerMillion: 3.0,
  imageUsd: { fast: 0.067, standard: 0.067, premium: 0.134 },
};

/** Balanced is how the Blog Agent behaved before quality levels existed, plus the AI reviewer. */
export const defaultPolicy = (): AgentPolicy => ({
  levels: {
    economy: { targetScore: 70, improveRounds: 1, picQuality: "fast", maxAiPictures: 0, autoPictures: true, pictureMode: "attach", linkMax: 5, reviewer: false },
    balanced: { targetScore: 80, improveRounds: 3, picQuality: "standard", maxAiPictures: 4, autoPictures: true, pictureMode: "attach", linkMax: 5, reviewer: true },
    best: { targetScore: 90, improveRounds: 3, picQuality: "premium", maxAiPictures: 4, autoPictures: true, pictureMode: "attach", linkMax: 5, reviewer: true },
  },
  ai: { model: DEFAULT_MODEL, creativity: "medium" },
  limits: { maxRunCapInr: 100, maxDailyRuns: 20, monthlyLimitInr: null },
  rates: { ...DEFAULT_RATES, imageUsd: { ...DEFAULT_RATES.imageUsd } },
});

export const RUN_CHOICES = [1, 3, 5, 10, 20];

const num = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};
const oneOf = <T,>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function mergeBundle(saved: unknown, base: LevelBundle): LevelBundle {
  const s = obj(saved);
  return {
    targetScore: oneOf(Number(s.targetScore), [70, 80, 90] as const, base.targetScore),
    improveRounds: Math.round(num(s.improveRounds, 0, 3, base.improveRounds)),
    picQuality: oneOf(s.picQuality, ["fast", "standard", "premium"] as const, base.picQuality),
    maxAiPictures: Math.round(num(s.maxAiPictures, 0, 4, base.maxAiPictures)),
    autoPictures: typeof s.autoPictures === "boolean" ? s.autoPictures : base.autoPictures,
    pictureMode: oneOf(s.pictureMode, ["attach", "suggest"] as const, base.pictureMode),
    linkMax: oneOf(Number(s.linkMax), [3, 5, 8] as const, base.linkMax),
    reviewer: typeof s.reviewer === "boolean" ? s.reviewer : base.reviewer,
  };
}

/**
 * The saved policy with every value checked. Anything missing, out of range or of the wrong
 * kind falls back to the default, so a damaged or half-saved policy can never loosen a limit.
 */
export function mergePolicy(saved: unknown): AgentPolicy {
  const base = defaultPolicy();
  const s = obj(saved);
  const levels = obj(s.levels);
  const limits = obj(s.limits);
  const rates = obj(s.rates);
  const image = obj(rates.imageUsd);
  const ai = obj(s.ai);
  const monthly = Number(limits.monthlyLimitInr);
  return {
    ai: {
      model: isModelId(ai.model) ? ai.model : base.ai.model,
      creativity: oneOf(ai.creativity, ["low", "medium", "high"] as const, base.ai.creativity),
    },
    levels: {
      economy: mergeBundle(levels.economy, base.levels.economy),
      balanced: mergeBundle(levels.balanced, base.levels.balanced),
      best: mergeBundle(levels.best, base.levels.best),
    },
    limits: {
      maxRunCapInr: Math.round(num(limits.maxRunCapInr, 1, 500, base.limits.maxRunCapInr)),
      maxDailyRuns: oneOf(Number(limits.maxDailyRuns), RUN_CHOICES, base.limits.maxDailyRuns),
      monthlyLimitInr: Number.isFinite(monthly) && monthly >= 1 ? Math.min(1_000_000, Math.round(monthly)) : null,
    },
    rates: {
      usdToInr: num(rates.usdToInr, 1, 1000, base.rates.usdToInr),
      textInUsdPerMillion: num(rates.textInUsdPerMillion, 0, 1000, base.rates.textInUsdPerMillion),
      textOutUsdPerMillion: num(rates.textOutUsdPerMillion, 0, 1000, base.rates.textOutUsdPerMillion),
      imageUsd: {
        fast: num(image.fast, 0, 100, base.rates.imageUsd.fast),
        standard: num(image.standard, 0, 100, base.rates.imageUsd.standard),
        premium: num(image.premium, 0, 100, base.rates.imageUsd.premium),
      },
    },
  };
}

/** The settings fields a quality level decides. */
export interface LevelSettings {
  quality: Quality;
  targetScore: number;
  improveRounds: number;
  picQuality: PicQuality;
  maxAiPictures: number;
  autoPictures: boolean;
  pictureMode: "attach" | "suggest";
  links: { on: boolean; max: number };
  reviewer: boolean;
}

/** The values to write into the settings when a quality level is chosen (or its bundle changes). */
export function applyLevel(level: Quality, policy: AgentPolicy, links: { on: boolean; max: number }): LevelSettings {
  const b = policy.levels[level];
  return {
    quality: level,
    targetScore: b.targetScore,
    improveRounds: b.improveRounds,
    picQuality: b.picQuality,
    maxAiPictures: b.maxAiPictures,
    autoPictures: b.autoPictures,
    pictureMode: b.pictureMode,
    links: { on: links.on, max: b.linkMax },
    reviewer: b.reviewer,
  };
}

/**
 * The quality level of settings saved before levels existed: the one they are closest to.
 * The defaults of that time (target 80, standard pictures) are Balanced.
 */
export function levelOf(s: { quality?: unknown; targetScore?: number; picQuality?: string }): Quality {
  if (QUALITIES.includes(s.quality as Quality)) return s.quality as Quality;
  if ((s.targetScore ?? 80) >= 90 || s.picQuality === "premium") return "best";
  if ((s.targetScore ?? 80) <= 70 || s.picQuality === "fast") return "economy";
  return "balanced";
}

/** The cap and runs a day actually used: what was chosen, never above the admin's limits. */
export function withinLimits(s: { runCapInr?: number; dailyRuns?: number }, policy: AgentPolicy): { runCapInr: number; dailyRuns: number } {
  // A missing or impossible choice (zero, negative) counts as the usual 5.
  const chosen = (v: unknown) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 1 ? n : 5;
  };
  return {
    runCapInr: Math.min(policy.limits.maxRunCapInr, chosen(s.runCapInr)),
    dailyRuns: Math.min(policy.limits.maxDailyRuns, chosen(s.dailyRuns)),
  };
}

/** The "runs a day" choices the plain page offers under the admin's limit. */
export const runChoices = (policy: AgentPolicy): number[] => RUN_CHOICES.filter((n) => n <= policy.limits.maxDailyRuns);

// A typical AI call of a Blog Agent run, measured from real runs (about Rs 0.35 a call at the
// default rates). Used only for the "about Rs X a run" hint beside each quality level.
const TYPICAL_CALL = { tokensIn: 2500, tokensOut: 1000 };
/** One research call and two drafts, plus the improve round a draft typically needs and the reviewer's read of each. */
const typicalCalls = (b: LevelBundle) => 3 + 2 * Math.min(b.improveRounds, 1) + (b.reviewer ? 2 : 0);

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Rupees for one AI picture at a quality. */
export const pictureInr = (q: PicQuality, rates: Rates): number => round2(rates.imageUsd[q] * rates.usdToInr);

/**
 * Roughly what one run of two drafts costs at a level: Quick mode (no AI pictures), and Deep
 * mode when it makes every AI picture the level allows. An estimate, never a bill.
 */
export function estimateRun(b: LevelBundle, rates: Rates): { quickInr: number; deepInr: number } {
  const perCall = ((TYPICAL_CALL.tokensIn / 1e6) * rates.textInUsdPerMillion + (TYPICAL_CALL.tokensOut / 1e6) * rates.textOutUsdPerMillion) * rates.usdToInr;
  const quick = typicalCalls(b) * perCall;
  return { quickInr: round2(quick), deepInr: round2(quick + b.maxAiPictures * rates.imageUsd[b.picQuality] * rates.usdToInr) };
}

/** What a level does, in the words shown on the plain page. */
export function describeLevel(b: LevelBundle): string[] {
  return [
    `Aims for a search score of ${b.targetScore}`,
    b.improveRounds === 0 ? "Free fixes only, no AI improvement" : `Up to ${b.improveRounds} AI improvement round${b.improveRounds === 1 ? "" : "s"} a blog`,
    b.maxAiPictures === 0
      ? "Pictures from your website only"
      : `Up to ${b.maxAiPictures} AI picture${b.maxAiPictures === 1 ? "" : "s"} a run in Deep mode (${b.picQuality === "premium" ? "best looking" : b.picQuality === "fast" ? "fast" : "standard"})`,
    b.reviewer ? "A second AI checks every draft against your business facts" : "No second AI check of the facts",
  ];
}

/** Total of the month's runs from the run log. */
export function monthSpend(runs: Array<{ createdAt: string; estimateInr: number }>, now: Date = new Date()): { runs: number; inr: number } {
  // The month as the store sees it (India).
  const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 7);
  const month = ist(now);
  const mine = runs.filter((r) => {
    const t = new Date(r.createdAt);
    return !Number.isNaN(t.getTime()) && ist(t) === month;
  });
  return { runs: mine.length, inr: round2(mine.reduce((n, r) => n + (Number(r.estimateInr) || 0), 0)) };
}

/**
 * True for the server's wording when it refuses an AI call at a spending limit
 * (supabase/functions/_shared/blog-agent-policy.ts, decide). A run that meets one has stopped, not failed.
 */
export const isLimitMessage = (m: string): boolean =>
  /spending cap \(₹\d+\) for this run was reached|Today's limit of \d+ runs? has been reached|This month's Blog Agent limit of ₹\d+ has been reached/.test(m);

/**
 * Whether the AI reviewer must read a blog. Settings saved before quality levels existed have no
 * value of their own, so the level they map to decides (Balanced: yes).
 */
export function reviewerOn(s: { reviewer?: boolean; quality?: unknown; targetScore?: number; picQuality?: string }, policy: AgentPolicy = defaultPolicy()): boolean {
  return typeof s.reviewer === "boolean" ? s.reviewer : policy.levels[levelOf(s)].reviewer;
}
