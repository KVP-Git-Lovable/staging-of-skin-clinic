// Blog Agent: the server's side of the admin settings ("policy").
//
// Every Blog Agent function that calls the AI opens a guard first. The guard
//   - reads the admin's settings and the user's Spending choices from blog_agent_settings,
//   - refuses the call when a limit is reached (this month's limit, the cap of the run, or the
//     runs a day), with a message a person can act on,
//   - says which AI model and creativity to use (never taken from the browser's request), and
//   - records what the call used in blog_agent_usage, the record the limits are checked against.
// The browser keeps its own running estimate for display; this is the one that counts.
// A problem in the guard itself (table missing, database slow) never blocks writing: it lets the
// call through and logs the problem.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/** The model every Blog Agent function was built and tested with. Always the fallback. */
export const DEFAULT_MODEL = "google/gemini-3-flash-preview";
export type Creativity = "low" | "medium" | "high";
export const TEMPERATURE: Record<Creativity, number> = { low: 0.2, medium: 0.5, high: 0.8 };
export type PicQuality = "fast" | "standard" | "premium";

export interface Rates {
  usdToInr: number;
  textInUsdPerMillion: number;
  textOutUsdPerMillion: number;
  imageUsd: Record<PicQuality, number>;
}
export const DEFAULT_RATES: Rates = { usdToInr: 90, textInUsdPerMillion: 0.5, textOutUsdPerMillion: 3.0, imageUsd: { fast: 0.067, standard: 0.067, premium: 0.134 } };

export interface ServerPolicy {
  model: string;
  creativity: Creativity;
  /** The most one Blog Agent run may spend, in rupees. */
  capInr: number;
  dailyRuns: number;
  /** The most all Blog Agent AI calls may spend in a calendar month (India), or null for no limit. */
  monthlyLimitInr: number | null;
  rates: Rates;
}

const obj = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
const num = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};
const chosen = (v: unknown, fallback: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
};
/** A model name as the AI gateway writes them: "provider/model-name". Anything else is ignored. */
export const isModelId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{2,30}\/[a-z0-9][a-z0-9.\-]{1,60}$/.test(v);

/**
 * The limits and AI choices in force, from the two rows of blog_agent_settings: the admin's
 * ("policy") and the user's ("agent"). Anything missing or out of range falls back to the
 * built-in value, and the user's cap and runs a day can never exceed the admin's limits.
 */
export function readServerPolicy(policyValue: unknown, agentValue: unknown): ServerPolicy {
  const p = obj(policyValue);
  const limits = obj(p.limits);
  const ai = obj(p.ai);
  const rates = obj(p.rates);
  const image = obj(rates.imageUsd);
  const agent = obj(agentValue);
  const maxCap = Math.round(num(limits.maxRunCapInr, 1, 500, 100));
  const maxRuns = Math.round(num(limits.maxDailyRuns, 1, 20, 20));
  const monthly = Number(limits.monthlyLimitInr);
  return {
    model: isModelId(ai.model) ? ai.model : DEFAULT_MODEL,
    creativity: (["low", "medium", "high"] as const).includes(ai.creativity) ? ai.creativity : "medium",
    capInr: Math.min(maxCap, chosen(agent.runCapInr, 5)),
    dailyRuns: Math.min(maxRuns, chosen(agent.dailyRuns, 5)),
    monthlyLimitInr: Number.isFinite(monthly) && monthly >= 1 ? Math.min(1_000_000, Math.round(monthly)) : null,
    rates: {
      usdToInr: num(rates.usdToInr, 1, 1000, DEFAULT_RATES.usdToInr),
      textInUsdPerMillion: num(rates.textInUsdPerMillion, 0, 1000, DEFAULT_RATES.textInUsdPerMillion),
      textOutUsdPerMillion: num(rates.textOutUsdPerMillion, 0, 1000, DEFAULT_RATES.textOutUsdPerMillion),
      imageUsd: {
        fast: num(image.fast, 0, 100, DEFAULT_RATES.imageUsd.fast),
        standard: num(image.standard, 0, 100, DEFAULT_RATES.imageUsd.standard),
        premium: num(image.premium, 0, 100, DEFAULT_RATES.imageUsd.premium),
      },
    },
  };
}

/** The admin's model first, then the built-in one, so a mistyped or withdrawn model never stops a blog. */
export const modelsToTry = (p: ServerPolicy): string[] => [...new Set([p.model, DEFAULT_MODEL])];

/** Typical size of a text call that came back without a token count (the same guess the app uses). */
const GUESS = { tokensIn: 6000, tokensOut: 3000 };
export function usageOf(gatewayUsage: unknown): { tokensIn: number; tokensOut: number; guessed: boolean } {
  const u = obj(gatewayUsage);
  const i = Number(u.prompt_tokens);
  const o = Number(u.completion_tokens);
  if (Number.isFinite(i) && Number.isFinite(o) && (i > 0 || o > 0)) return { tokensIn: Math.round(i), tokensOut: Math.round(o), guessed: false };
  return { ...GUESS, guessed: true };
}

/** Estimated rupees for one call, to the paisa. */
export function callCostInr(u: { tokensIn: number; tokensOut: number; images?: number; picQuality?: PicQuality }, rates: Rates): number {
  const usd = (u.tokensIn / 1e6) * rates.textInUsdPerMillion + (u.tokensOut / 1e6) * rates.textOutUsdPerMillion + (u.images ?? 0) * rates.imageUsd[u.picQuality ?? "standard"];
  return Math.round(usd * rates.usdToInr * 100) / 100;
}

export interface Spent {
  /** Everything recorded this calendar month (India). */
  monthInr: number;
  /** Recorded for this run so far; null when the call is not part of a Blog Agent run. */
  runInr: number | null;
  /** Other runs that have used the AI today (India). */
  otherRunsToday: number;
  /** Whether this run has used the AI before. */
  runStarted: boolean;
}

const rupees = (n: number) => `₹${n}`;

/** Whether a call may go ahead, and if not, what to tell the person. */
export function decide(p: ServerPolicy, s: Spent): { ok: true } | { ok: false; status: 402 | 429; message: string } {
  if (p.monthlyLimitInr !== null && s.monthInr >= p.monthlyLimitInr) {
    return { ok: false, status: 402, message: `This month's Blog Agent limit of ${rupees(p.monthlyLimitInr)} has been reached. An admin can raise it in Settings, under Advanced.` };
  }
  if (s.runInr !== null) {
    if (!s.runStarted && s.otherRunsToday >= p.dailyRuns) {
      return { ok: false, status: 429, message: `Today's limit of ${p.dailyRuns} run${p.dailyRuns === 1 ? "" : "s"} has been reached. It can be changed in Settings, under Spending.` };
    }
    if (s.runInr >= p.capInr) {
      return { ok: false, status: 402, message: `The spending cap (${rupees(p.capInr)}) for this run was reached. Drafts already written are kept.` };
    }
  }
  return { ok: true };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const runIdOf = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null);

export interface Guard {
  policy: ServerPolicy;
  /** Set when the call must not go ahead. */
  refuse: { status: number; message: string } | null;
  /** Records what the call used. Never throws. */
  record: (u: { usage?: unknown; images?: number; picQuality?: PicQuality; model?: string }) => Promise<void>;
}

/** Opens the guard for one function call. `fn` names the function, `runId` comes from the request body. */
export async function openGuard(authHeader: string, fn: string, runId: unknown): Promise<Guard> {
  const run = runIdOf(runId);
  let policy = readServerPolicy(null, null);
  const open: Guard = { policy, refuse: null, record: async () => {} };
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return open;
  try {
    const db = createClient(url, serviceKey);
    const [{ data: rows }, { data: userData }] = await Promise.all([
      db.from("blog_agent_settings").select("key, value").in("key", ["policy", "agent"]),
      db.auth.getUser(authHeader.replace(/^Bearer\s+/i, "")),
    ]);
    const byKey = Object.fromEntries(((rows as any[]) || []).map((r) => [r.key, r.value]));
    policy = readServerPolicy(byKey.policy, byKey.agent);
    const userId: string | null = userData?.user?.id ?? null;

    let refuse: Guard["refuse"] = null;
    const { data: totals, error: totalsErr } = await db.rpc("blog_agent_usage_totals", { _run_id: run });
    if (totalsErr) {
      console.error(`[blog-agent-policy] ${fn}: limits not checked:`, totalsErr.message);
    } else {
      const t = Array.isArray(totals) ? totals[0] : totals;
      const verdict = decide(policy, {
        monthInr: Number(t?.month_inr) || 0,
        runInr: run ? Number(t?.run_inr) || 0 : null,
        otherRunsToday: Number(t?.other_runs_today) || 0,
        runStarted: !!t?.run_started,
      });
      if (!verdict.ok) refuse = { status: verdict.status, message: verdict.message };
    }

    const p = policy;
    return {
      policy: p,
      refuse,
      record: async (u) => {
        try {
          const images = Math.max(0, Math.round(u.images ?? 0));
          // A picture call is priced as a picture; a text call by its tokens.
          const text = images > 0 ? { tokensIn: 0, tokensOut: 0, guessed: false } : usageOf(u.usage);
          const { error } = await db.from("blog_agent_usage").insert({
            run_id: run,
            user_id: userId,
            fn,
            model: u.model ?? null,
            tokens_in: text.tokensIn,
            tokens_out: text.tokensOut,
            images,
            guessed: text.guessed,
            cost_inr: callCostInr({ ...text, images, picQuality: u.picQuality }, p.rates),
          });
          if (error) console.error(`[blog-agent-policy] ${fn}: usage not recorded:`, error.message);
        } catch (e) {
          console.error(`[blog-agent-policy] ${fn}: usage not recorded:`, (e as Error).message);
        }
      },
    };
  } catch (e) {
    console.error(`[blog-agent-policy] ${fn}: guard unavailable, call allowed:`, (e as Error).message);
    return { ...open, policy };
  }
}

/**
 * One chat call to the AI gateway with the admin's model, falling back to the built-in model
 * when the gateway does not know the first one. Returns the response and the model that answered.
 */
export async function chatWithPolicy(key: string, policy: ServerPolicy, body: Record<string, unknown>): Promise<{ res: Response; model: string }> {
  const models = modelsToTry(policy);
  let last: { res: Response; model: string } | null = null;
  for (const model of models) {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, model }),
    });
    last = { res, model };
    // 400 and 404 are how the gateway answers a model it does not have: try the next one.
    if (res.ok || (res.status !== 400 && res.status !== 404) || model === models[models.length - 1]) return last;
    console.error("[blog-agent-policy] model not accepted, trying the built-in one:", model, res.status, (await res.text()).slice(0, 200));
  }
  return last!;
}
