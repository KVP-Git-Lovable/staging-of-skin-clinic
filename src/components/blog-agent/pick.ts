import { forbiddenIn } from "./safety";
import { similarBlog, similarity } from "./topics";
import type { Blog, BusinessProfile, TopicScore } from "./types";

// The scoring and choosing is plain code, so it is the same every time. The AI only estimates the four
// scores for each topic (see supabase/functions/blog-agent-research); it does not choose.
export const WEIGHTS = { trend: 0.3, fit: 0.3, ease: 0.2, goal: 0.2 } as const;
export const MIN_FIT = 40;

/** Bar colour by score: light green from 85, golden yellow from 65 to 84, red below 65. */
export const barColour = (n: number) => (n >= 85 ? "bg-green-400" : n >= 65 ? "bg-amber-400" : "bg-red-500");

export interface Opportunity {
  title: string;
  type: string;
  trend: { score: number; why: string };
  fit: { score: number; why: string };
  ease: { score: number; why: string };
  goal: { score: number; why: string };
}

export const totalOf = (o: Pick<Opportunity, "trend" | "fit" | "ease" | "goal">) =>
  Math.round(o.trend.score * WEIGHTS.trend + o.fit.score * WEIGHTS.fit + o.ease.score * WEIGHTS.ease + o.goal.score * WEIGHTS.goal);

/**
 * Takes every topic the research found and decides: rejected (a copy of an existing blog, banned wording,
 * or a poor fit), chosen (the best few that differ from each other), or not used (lower score or too similar).
 */
export function selectTopics(opps: Opportunity[], ctx: { blogs: Blog[]; profile?: BusinessProfile; count: number; estimated: boolean }): TopicScore[] {
  const rows: TopicScore[] = opps.map((o) => ({
    title: o.title,
    type: o.type,
    trend: o.trend.score,
    fit: o.fit.score,
    ease: o.ease.score,
    goal: o.goal.score,
    total: totalOf(o),
    reasons: { trend: o.trend.why, fit: o.fit.why, ease: o.ease.why, goal: o.goal.why },
    decision: "not-used",
    why: "",
    estimated: ctx.estimated,
  }));
  const open: TopicScore[] = [];
  for (const r of rows) {
    const dup = similarBlog(r.title, ctx.blogs);
    const bad = forbiddenIn(r.title, ctx.profile);
    if (dup) {
      r.decision = "rejected";
      r.why = `Too close to an existing blog: "${dup.title}".`;
    } else if (bad.length) {
      r.decision = "rejected";
      r.why = `Would need ${bad.join(", ")}, which your rules do not allow.`;
    } else if (r.fit < MIN_FIT) {
      r.decision = "rejected";
      r.why = "Does not fit the business well enough.";
    } else open.push(r);
  }
  open.sort((a, b) => b.total - a.total);
  const chosen: TopicScore[] = [];
  const tryPick = (needNewType: boolean) => {
    for (const r of open) {
      if (chosen.length >= ctx.count) return;
      if (r.decision === "chosen") continue;
      if (chosen.some((c) => similarity(c.title, r.title) >= 0.6)) continue;
      if (needNewType && r.type && chosen.some((c) => c.type === r.type)) continue;
      r.decision = "chosen";
      r.why = "One of the best scores, and different from the other chosen topics.";
      chosen.push(r);
    }
  };
  tryPick(true);
  tryPick(false);
  for (const r of open) {
    if (r.decision !== "not-used") continue;
    r.why = chosen.some((c) => similarity(c.title, r.title) >= 0.6) ? "Too similar to a chosen topic." : "A lower score than the chosen topics.";
  }
  return rows.sort((a, b) => Number(b.decision === "chosen") - Number(a.decision === "chosen") || b.total - a.total);
}
