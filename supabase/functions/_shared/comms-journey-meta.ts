// The Meta Ad step's effects on Meta, run when a journey is activated, paused or resumed. Every Meta
// call goes through meta-api with the caller's own login, so its admin/manager rule applies as well.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { JourneyNode } from "./comms-journey-graph.ts";
import { adScheduleModeOf, resolveAdSchedule } from "./comms-meta-ad-schedule.ts";
import { adBudgetModeOf, resolveAdBudget } from "./comms-meta-ad-budget.ts";

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export type MetaCall = (action: string, payload: Row) => Promise<{ ok: boolean; body: Row; error: string | null }>;

export function metaCaller(authHeader: string): MetaCall {
  return async (action, payload) => {
    try {
      const resp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/meta-api`, {
        method: "POST",
        headers: { Authorization: authHeader, apikey: Deno.env.get("SUPABASE_ANON_KEY")!, "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      const body = (await resp.json().catch(() => ({}))) as Row;
      const error = body?.error ? String(body.error) : resp.ok ? null : `Meta request failed (${resp.status})`;
      return { ok: !error, body, error };
    } catch (e) {
      return { ok: false, body: {}, error: e instanceof Error ? e.message : String(e) };
    }
  };
}

export const metaNodes = (nodes: JourneyNode[]) => nodes.filter((n) => n.type === "meta_ad");
const nodeName = (n: JourneyNode) => String(n.data.ad_set_name || n.data.label || "Meta Ad");

/** Problems that must be fixed before anything is changed on Meta. Pure, so it is unit-tested. */
export function metaActivationProblems(journey: Row, nodes: JourneyNode[], links: Row[], adSetEnds: Record<string, string | null>, now = new Date()): string[] {
  const problems: string[] = [];
  const linked = new Map(links.map((l) => [String(l.node_id), l]));
  for (const n of metaNodes(nodes)) {
    const adSetId = String(n.data.ad_set_id || "");
    if (!adSetId) { problems.push(`"${nodeName(n)}" needs an ad set`); continue; }
    const link = linked.get(n.id);
    if (link && String(link.ad_set_id) !== adSetId) problems.push(`"${nodeName(n)}" is already linked to a different ad set. Delete the step and add a new one`);
    if (!link && n.data.audience_replace_confirmed !== true) problems.push(`Confirm the audience replacement on "${nodeName(n)}"`);
    const plan = resolveAdSchedule(n.data, { start_date: journey.start_date, end_date: journey.end_date }, now);
    for (const e of plan.errors) problems.push(`"${nodeName(n)}" schedule: ${e}`);
    const budget = resolveAdBudget(n.data, journey.budget_cap, plan.end ?? adSetEnds[adSetId] ?? null);
    for (const e of budget.errors) problems.push(`"${nodeName(n)}" budget: ${e}`);
  }
  return problems;
}

/** Applies each linked step's dates, then its budget (a lifetime budget needs the end date first). */
export async function applyMetaSettings(admin: SupabaseClient, call: MetaCall, journey: Row, nodes: JourneyNode[]): Promise<string[]> {
  const warnings: string[] = [];
  for (const node of metaNodes(nodes)) {
    const scheduleOn = adScheduleModeOf(node.data) !== "none";
    const budgetOn = adBudgetModeOf(node.data) !== "none";
    if (!scheduleOn && !budgetOn) continue;
    const { data: link } = await admin.from("comms_journey_meta_ad_links").select("id, ad_set_id").eq("journey_id", journey.id).eq("node_id", node.id).maybeSingle();
    if (!link) { warnings.push(`"${nodeName(node)}" is not linked yet, so nothing was applied`); continue; }
    const save = (fields: Row) => admin.from("comms_journey_meta_ad_links").update(fields).eq("id", link.id);
    const fail = async (message: string) => { await save({ last_error: message }); warnings.push(`"${nodeName(node)}": ${message}`); };
    let endIso: string | null = null;
    let note: string | null = null;

    if (scheduleOn) {
      const plan = resolveAdSchedule(node.data, { start_date: journey.start_date, end_date: journey.end_date });
      if (plan.errors.length) { await fail(plan.errors.join(" ")); continue; }
      if (plan.apply && (plan.start || plan.end)) {
        const r = await call("journey_set_schedule", { ad_set_id: link.ad_set_id, start_at: plan.start, end_at: plan.end });
        if (!r.ok) { await fail(r.error ?? "Meta rejected the schedule"); continue; }
        await save({ applied_start_at: r.body.start_at ?? null, applied_end_at: r.body.end_at ?? null, applied_at: new Date().toISOString(), last_error: null });
        note = r.body.note ?? null;
        endIso = plan.end;
      }
    }
    if (budgetOn) {
      if (!endIso) {
        const { data: adSet } = await admin.from("social_ad_sets").select("end_at").eq("id", link.ad_set_id).maybeSingle();
        endIso = adSet?.end_at ?? null;
      }
      const budget = resolveAdBudget(node.data, journey.budget_cap, endIso);
      if (budget.errors.length) { await fail(budget.errors.join(" ")); continue; }
      if (budget.apply && budget.type && budget.amount !== null) {
        const r = await call("journey_set_budget", { ad_set_id: link.ad_set_id, budget_type: budget.type, amount: budget.amount });
        if (!r.ok) { await fail(r.error ?? "Meta rejected the budget"); continue; }
        await save({ applied_budget: budget.amount, applied_budget_type: budget.type, applied_at: new Date().toISOString(), last_error: null });
      }
    }
    if (note) await fail(note);
  }
  return warnings;
}

/** Pausing a journey pauses the ad sets it feeds that are active, and remembers that it did. */
export async function pauseJourneyAdSets(admin: SupabaseClient, call: MetaCall, journeyId: string): Promise<string[]> {
  const warnings: string[] = [];
  const { data: links } = await admin.from("comms_journey_meta_ad_links").select("id, ad_set_id, social_ad_sets(name, status)").eq("journey_id", journeyId);
  for (const link of (links ?? []) as Row[]) {
    if (link.social_ad_sets?.status !== "active") continue;
    const r = await call("pause_adset", { adset_id: link.ad_set_id });
    await admin.from("comms_journey_meta_ad_links")
      .update(r.ok ? { paused_by_journey: true, last_error: null } : { last_error: `Could not pause the ad set: ${r.error}` }).eq("id", link.id);
    if (!r.ok) warnings.push(`Ad set "${link.social_ad_sets?.name ?? link.ad_set_id}" is still running: ${r.error}`);
  }
  return warnings;
}

/** Resumes only the ad sets that pausing this journey paused. */
export async function resumeJourneyAdSets(admin: SupabaseClient, call: MetaCall, journeyId: string): Promise<string[]> {
  const warnings: string[] = [];
  const { data: links } = await admin.from("comms_journey_meta_ad_links").select("id, ad_set_id, social_ad_sets(name)").eq("journey_id", journeyId).eq("paused_by_journey", true);
  for (const link of (links ?? []) as Row[]) {
    const r = await call("resume_adset", { adset_id: link.ad_set_id });
    await admin.from("comms_journey_meta_ad_links")
      .update(r.ok ? { paused_by_journey: false, last_error: null } : { last_error: `Could not resume the ad set: ${r.error}` }).eq("id", link.id);
    if (!r.ok) warnings.push(`Ad set "${link.social_ad_sets?.name ?? link.ad_set_id}" was not resumed: ${r.error}`);
  }
  return warnings;
}
