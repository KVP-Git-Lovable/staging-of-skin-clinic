import { supabase } from "@/integrations/supabase/client";
import type { RunInput, RunResult, SignalRow, SignalRunRow, SignalState, TrendRow, TrendRunInput, BuzzRow, BuzzRunInput, MarketRow, MarketRunInput, LeadRow, LeadStatus } from "./types";

// The two tables are new, so the generated database types don't know them yet.
// deno-lint-ignore no-explicit-any
const db = supabase as any;

import type { ApifySignal } from "../../../supabase/functions/_shared/signals-core";

async function invokeSignals(action: string, input: object): Promise<RunResult> {
  const { data, error } = await supabase.functions.invoke("signals", { body: { action, ...input } });
  if (error) {
    let msg = (data as { error?: string } | null)?.error ?? error.message ?? "Search failed";
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") { const j = await ctx.json(); if (j?.error) msg = j.error; }
    } catch { /* keep the generic message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as RunResult;
}

export const runSignals = (input: RunInput) => invokeSignals("run", input);
export const runSocialBuzz = (input: BuzzRunInput) => invokeSignals("run_buzz", input);
export const runSkinTrends = (input: TrendRunInput) => invokeSignals("run_trends", input);

export async function getRunTrends(runId: string): Promise<TrendRow[]> {
  const { data, error } = await db.from("signal_trends").select("*").eq("run_id", runId).order("rank", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as TrendRow[];
}

export async function setTrendState(id: string, state: SignalState): Promise<void> {
  const { error } = await db.from("signal_trends").update({ state }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listRuns(): Promise<SignalRunRow[]> {
  const { data, error } = await db.from("signal_runs").select("*").order("created_at", { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []) as SignalRunRow[];
}

export async function getRunSignals(runId: string): Promise<SignalRow[]> {
  const { data, error } = await db.from("signals").select("*").eq("run_id", runId).order("rank", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as SignalRow[];
}

export async function listSaved(): Promise<SignalRow[]> {
  const { data, error } = await db.from("signals").select("*").eq("state", "saved").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as SignalRow[];
}

export async function setSignalState(id: string, state: SignalState): Promise<void> {
  const { error } = await db.from("signals").update({ state }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function getRunBuzz(runId: string): Promise<BuzzRow[]> {
  const { data, error } = await db.from("signal_buzz").select("*").eq("run_id", runId).order("rank", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as BuzzRow[];
}

export async function setBuzzState(id: string, state: SignalState): Promise<void> {
  const { error } = await db.from("signal_buzz").update({ state }).eq("id", id);
  if (error) throw new Error(error.message);
}

export const runMarketMap = (input: MarketRunInput) => invokeSignals("run_market_map", input);

export async function listMarket(): Promise<MarketRow[]> {
  const { data, error } = await db.from("signal_market_businesses").select("*").neq("state", "removed").order("last_seen", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as MarketRow[];
}

export async function setMarketState(id: string, state: "new" | "saved" | "removed"): Promise<void> {
  const { error } = await db.from("signal_market_businesses").update({ state }).eq("id", id);
  if (error) throw new Error(error.message);
}

// Leads: all writes go through the function (admin check, suppression list, audit log); reads are limited by row-level security.
export async function listLeads(): Promise<LeadRow[]> {
  const { data, error } = await db.from("signal_leads").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as LeadRow[];
}
export const findLeads = (input: { signal_ids: string[]; market_ids: string[] }) => invokeSignals("find_leads", input);
export const setLeadStatus = async (id: string, status: LeadStatus) => { await invokeSignals("lead_state", { id, status }); };
export const removeLead = async (id: string) => { await invokeSignals("lead_remove", { id }); };

/** Signals that name a person with a role, and businesses that list a team, from the last 30 days. */
export async function leadCandidates(): Promise<{ signal_ids: string[]; market_ids: string[] }> {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [sigs, biz] = await Promise.all([
    db.from("signals").select("id").not("person", "is", null).not("designation", "is", null).not("company", "is", null).gte("created_at", since).order("score", { ascending: false }).limit(12),
    db.from("signal_market_businesses").select("id,leaders").neq("state", "removed").order("last_seen", { ascending: false }).limit(60),
  ]);
  return {
    signal_ids: ((sigs.data ?? []) as Array<{ id: string }>).map((r) => r.id),
    market_ids: ((biz.data ?? []) as Array<{ id: string; leaders: unknown[] }>).filter((b) => (b.leaders ?? []).length).slice(0, 20).map((b) => b.id),
  };
}

/** Short intent per row (5 words or fewer), checked in code on the server. */
export async function labelIntents(items: Array<{ key: string; section: string; title: string; detail: string }>): Promise<Record<string, string>> {
  const r = (await invokeSignals("label_intent", { items })) as unknown as { intents?: Record<string, string> };
  return r.intents ?? {};
}

/** Status of optional sources. A missing key, or a function not yet redeployed, is not an error. */
export async function getSourceOptions(): Promise<{ apify: { configured: boolean; enabled: boolean } }> {
  const off = { apify: { configured: false, enabled: false } };
  try {
    const r = (await invokeSignals("source_options", {})) as unknown as { apify?: { configured: boolean; enabled: boolean } };
    return r.apify ? { apify: r.apify } : off;
  } catch {
    return off;
  }
}

export interface ApifyRunResult { status: "running" | "done" | "failed"; items: ApifySignal[]; notes?: string[]; error?: string }
export const startApify = async () => (await invokeSignals("apify_start", {})) as unknown as { run_id: string | null; note?: string };
export async function checkApify(runId: string): Promise<ApifyRunResult> {
  return (await invokeSignals("apify_check", { run_id: runId })) as unknown as ApifyRunResult;
}
