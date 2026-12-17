import { supabase } from "@/integrations/supabase/client";
import type { UsageMeter } from "./cost";
import { functionErrorMessage } from "./fn-error";
import type { Opportunity } from "./pick";
import type { AgentSettings, Occasion } from "./types";

/** What a research source is given. Everything comes from what the Blog Agent already has. */
export interface ResearchInput {
  settings: AgentSettings;
  existingTitles: string[];
  occasions: Occasion[];
  today: string;
  count: number;
}

/**
 * A place the agent gets blog opportunities from. Today there is one: the AI's own estimate. A live
 * web-search source can be added later with the same shape, and the rest of the run does not change.
 */
export interface ResearchSource {
  id: string;
  label: string;
  /** True when the scores are estimates, not measured from live search data. */
  estimated: boolean;
  find(input: ResearchInput, meter?: UsageMeter): Promise<Opportunity[]>;
}

export const aiKnowledgeSource: ResearchSource = {
  id: "ai-knowledge",
  label: "Estimated from the AI's knowledge, your profile, your own blogs and your calendar (no live web search yet)",
  estimated: true,
  async find({ settings, existingTitles, occasions, today, count }, meter) {
    const p = settings.profile;
    const { data, error } = await supabase.functions.invoke("blog-agent-research", {
      body: {
        business: p && { name: p.name, summary: p.summary, audience: p.audience, tone: p.tone, facts: p.facts, address: p.address, kind: p.kind, goals: p.goals, competitors: p.competitors, neverSay: p.neverSay },
        types: settings.types.filter((t) => t.on).map((t) => ({ id: t.id, name: t.name })),
        existingTitles,
        occasions: occasions.filter((o) => o.on && o.date).map((o) => ({ name: o.name, date: o.date, until: o.until, region: o.region })),
        today,
        count,
        run_id: meter?.runId,
      },
    });
    if (error) throw new Error(await functionErrorMessage(error, "blog-agent-research", "The research step could not be reached. If you just updated the app, the blog-agent-research function may need to be deployed."));
    if (data?.error) throw new Error(data.error);
    if (!Array.isArray(data?.topics) || !data.topics.length) throw new Error("The research step sent no topics.");
    meter?.add(data.usage);
    return data.topics as Opportunity[];
  },
};

/** Asks the existing website reader for strategy suggestions (industry type, goal, never-say). A person confirms them. */
export async function suggestStrategy(p: { name: string; summary: string; audience: string; facts?: string }): Promise<{ kind: "jewellery" | "clinic" | "general"; goals: string; neverSay: string }> {
  const { data, error } = await supabase.functions.invoke("blog-agent-site-analyze", { body: { mode: "strategy", ...p } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-site-analyze", "The website reader could not be reached."));
  if (data?.error) throw new Error(data.error);
  return { kind: data.kind, goals: String(data.goals ?? ""), neverSay: String(data.neverSay ?? "") };
}
