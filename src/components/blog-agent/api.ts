import { supabase } from "@/integrations/supabase/client";
import type { AgentRun, AgentSettings, Blog, Occasion } from "./types";

// Shared storage for the Blog Agent: three NEW tables (see the migration
// 20261123090000_create_blog_agent_tables.sql). The generated database types do not
// know these tables yet, so the client is used through a loose type here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

export const SETTINGS_KEY = "agent";
const STATUSES = ["Draft", "In Review", "Approved", "Ready", "Published"];

/** True when the tables are not there yet, or the user has no permission for them. */
export function isUnavailable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    ["42P01", "PGRST205", "PGRST200", "42501"].includes(error.code ?? "") ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("permission denied") ||
    msg.includes("row-level security")
  );
}

const orEmpty = <T,>(v: unknown, empty: T): T => (v === null || v === undefined ? empty : (v as T));

export function rowToBlog(r: Record<string, unknown>): Blog {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    type: String(r.type ?? "guide"),
    status: (STATUSES.includes(String(r.status)) ? r.status : "Draft") as Blog["status"],
    createdAt: String(r.created_at ?? "").slice(0, 10),
    date: r.planned_date ? String(r.planned_date) : undefined,
    intro: String(r.intro ?? ""),
    sections: orEmpty(r.sections, []),
    faq: orEmpty(r.faq, []),
    pictures: orEmpty(r.pictures, []),
    seo: { keyword: "", title: "", description: "", slug: "", ...orEmpty<object>(r.seo, {}) },
    noLink: orEmpty(r.no_link, {}),
    version: Number(r.version ?? 1),
    approvedAt: r.approved_at ? String(r.approved_at) : undefined,
    publishedAt: r.published_at ? String(r.published_at) : undefined,
    publishedUrl: r.published_url ? String(r.published_url) : undefined,
    ...(r.run_id ? { runId: String(r.run_id) } : {}),
    ...(r.research ? { research: r.research as Blog["research"] } : {}),
    ...(r.checks ? { checks: r.checks as Blog["checks"] } : {}),
  };
}

export function blogToRow(b: Blog) {
  return {
    id: b.id,
    title: b.title,
    type: b.type,
    status: STATUSES.includes(b.status) ? b.status : "Draft",
    planned_date: b.date || null,
    intro: b.intro,
    sections: b.sections,
    faq: b.faq,
    pictures: b.pictures,
    seo: b.seo,
    no_link: b.noLink,
    approved_at: b.approvedAt || null,
    published_at: b.publishedAt || null,
    published_url: b.publishedUrl || null,
    // Only sent when the Blog Agent button wrote the blog, so the older columns keep working on their own.
    ...(b.runId ? { run_id: b.runId } : {}),
    ...(b.research ? { research: b.research } : {}),
    ...(b.checks ? { checks: b.checks } : {}),
  };
}

export function rowToOccasion(r: Record<string, unknown>): Occasion {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    date: r.date ? String(r.date) : "",
    until: r.until ? String(r.until) : "",
    yearly: !!r.yearly,
    lead: Number(r.lead ?? 21),
    on: !!r.is_on,
    conf: r.conf === "Confirmed" ? "Confirmed" : "Please check",
    region: String(r.region ?? ""),
    fit: String(r.fit ?? ""),
    custom: !!r.custom,
    version: Number(r.version ?? 1),
  };
}

export function occasionToRow(o: Occasion) {
  return {
    id: o.id,
    name: o.name,
    date: o.date || null,
    until: o.until || null,
    yearly: o.yearly,
    lead: o.lead,
    is_on: o.on,
    conf: o.conf,
    region: o.region,
    fit: o.fit,
    custom: !!o.custom,
  };
}

export interface SharedData {
  blogs: Blog[];
  occasions: Occasion[];
  settings: Partial<AgentSettings> | null;
  settingsVersion: number | null;
}

type Err = { code?: string; message?: string };
/** One save: the row now in the cloud, or "someone changed it first", or "it already exists", or an error. */
export interface SaveResult {
  row?: Record<string, unknown>;
  conflict?: boolean;
  exists?: boolean;
  error?: Err;
}

export async function fetchShared(): Promise<{ data?: SharedData; error?: Err }> {
  const [b, o, s] = await Promise.all([
    db.from("blog_agent_blogs").select("*").order("created_at", { ascending: true }),
    db.from("blog_agent_occasions").select("*"),
    db.from("blog_agent_settings").select("key, value, version").eq("key", SETTINGS_KEY).maybeSingle(),
  ]);
  const error = b.error ?? o.error ?? s.error;
  if (error) return { error };
  return {
    data: {
      blogs: (b.data ?? []).map(rowToBlog),
      occasions: (o.data ?? []).map(rowToOccasion),
      settings: (s.data?.value as Partial<AgentSettings>) ?? null,
      settingsVersion: s.data ? Number(s.data.version ?? 1) : null,
    },
  };
}

// Saves never overwrite blindly: a new row is inserted (a duplicate id is reported, not replaced),
// and an existing row is updated only if its version is still the one this copy was based on.
async function insertOne(table: string, row: Record<string, unknown>): Promise<SaveResult> {
  const { data, error } = await db.from(table).insert(row).select("*").maybeSingle();
  if (error) return error.code === "23505" ? { exists: true } : { error };
  return { row: data };
}
async function updateOne(table: string, keyCol: string, key: string, patch: Record<string, unknown>, version: number): Promise<SaveResult> {
  const { data, error } = await db.from(table).update(patch).eq(keyCol, key).eq("version", version).select("*");
  if (error) return { error };
  return data?.length ? { row: data[0] } : { conflict: true };
}

export const insertBlog = (b: Blog) => insertOne("blog_agent_blogs", blogToRow(b));
export const updateBlogRow = (b: Blog, version: number) => {
  const { id, ...rest } = blogToRow(b);
  return updateOne("blog_agent_blogs", "id", id, rest, version);
};
export const fetchBlogRow = async (id: string): Promise<{ blog?: Blog | null; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_blogs").select("*").eq("id", id).maybeSingle();
  return error ? { error } : { blog: data ? rowToBlog(data) : null };
};
export const deleteBlogRow = (id: string) => db.from("blog_agent_blogs").delete().eq("id", id);

export const insertSettings = (s: AgentSettings) => insertOne("blog_agent_settings", { key: SETTINGS_KEY, value: s });
export const updateSettingsRow = (s: AgentSettings, version: number) => updateOne("blog_agent_settings", "key", SETTINGS_KEY, { value: s }, version);

/** New calendar rows only; rows that already exist are left alone (and found again by the next sync). */
export const insertOccasions = async (list: Occasion[]): Promise<{ saved: string[]; error?: Err }> => {
  if (!list.length) return { saved: [] };
  const { data, error } = await db.from("blog_agent_occasions").upsert(list.map(occasionToRow), { onConflict: "id", ignoreDuplicates: true }).select("id");
  return error ? { saved: [], error } : { saved: (data ?? []).map((r: { id: string }) => r.id) };
};
export const updateOccasionRow = (o: Occasion, version: number) => {
  const { id, ...rest } = occasionToRow(o);
  return updateOne("blog_agent_occasions", "id", id, rest, version);
};
export const deleteOccasionRows = (ids: string[]) => db.from("blog_agent_occasions").delete().in("id", ids);
export const fetchSettingsRow = async (): Promise<{ value?: Partial<AgentSettings> | null; version?: number; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_settings").select("key, value, version").eq("key", SETTINGS_KEY).maybeSingle();
  return error ? { error } : { value: data ? (data.value as Partial<AgentSettings>) : null, version: data ? Number(data.version ?? 1) : undefined };
};
export const fetchOccasionRow = async (id: string): Promise<{ occasion?: Occasion | null; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_occasions").select("*").eq("id", id).maybeSingle();
  return error ? { error } : { occasion: data ? rowToOccasion(data) : null };
};

// ---- The admin's settings ("policy"): their own row in blog_agent_settings, which only admins can write. ----
export const POLICY_KEY = "policy";
export const fetchPolicyRow = async (): Promise<{ value?: unknown; version?: number; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_settings").select("key, value, version").eq("key", POLICY_KEY).maybeSingle();
  return error ? { error } : { value: data ? data.value : null, version: data ? Number(data.version ?? 1) : undefined };
};
/** Saves the policy. `version` is the one this copy was read at, or null when none is saved yet. */
export const savePolicyRow = (value: unknown, version: number | null): Promise<SaveResult> =>
  version === null ? insertOne("blog_agent_settings", { key: POLICY_KEY, value }) : updateOne("blog_agent_settings", "key", POLICY_KEY, { value }, version);

/** What each run since a moment was estimated to cost, for the "this month" line in Settings. */
export const fetchRunCosts = async (sinceIso: string): Promise<{ runs?: Array<{ createdAt: string; estimateInr: number }>; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_runs").select("created_at, usage").gte("created_at", sinceIso).order("created_at", { ascending: false }).limit(1000);
  return error ? { error } : { runs: (data ?? []).map((r: { created_at: string; usage: { estimateInr?: number } | null }) => ({ createdAt: String(r.created_at), estimateInr: Number(r.usage?.estimateInr) || 0 })) };
};

/** This month's total from the server's own record of AI calls (blog_agent_usage). */
export const fetchMonthSpend = async (): Promise<{ month?: { inr: number; runs: number; calls: number }; error?: Err }> => {
  const { data, error } = await (supabase as unknown as { rpc: (fn: string) => Promise<{ data: unknown; error: Err | null }> }).rpc("blog_agent_month_spend");
  if (error) return { error };
  const row = (Array.isArray(data) ? data[0] : data) as { inr?: unknown; runs?: unknown; calls?: unknown } | null;
  return { month: { inr: Number(row?.inr) || 0, runs: Number(row?.runs) || 0, calls: Number(row?.calls) || 0 } };
};

// ---- Blog Agent button: the run log (table blog_agent_runs). Best effort: a run never fails because the log did. ----
export function rowToRun(r: Record<string, unknown>): AgentRun {
  return {
    id: String(r.id),
    mode: r.mode === "deep" ? "deep" : "quick",
    status: (["running", "done", "stopped", "failed"].includes(String(r.status)) ? r.status : "done") as AgentRun["status"],
    steps: orEmpty(r.steps, []),
    topics: orEmpty(r.topics, []),
    draftIds: orEmpty(r.draft_ids, []),
    usage: { calls: 0, tokensIn: 0, tokensOut: 0, images: 0, estimateInr: 0, guessedCalls: 0, ...orEmpty<object>(r.usage, {}) },
    error: r.error ? String(r.error) : undefined,
    createdAt: String(r.created_at ?? ""),
    finishedAt: r.finished_at ? String(r.finished_at) : undefined,
  };
}
const runToRow = (r: AgentRun) => ({
  mode: r.mode,
  status: r.status,
  steps: r.steps,
  topics: r.topics,
  draft_ids: r.draftIds,
  usage: r.usage,
  error: r.error ?? null,
  finished_at: r.finishedAt ?? null,
});
export const insertRun = async (r: AgentRun): Promise<{ error?: Err }> => {
  const { error } = await db.from("blog_agent_runs").insert({ id: r.id, ...runToRow(r) });
  return error ? { error } : {};
};
export const updateRun = async (r: AgentRun): Promise<{ error?: Err }> => {
  const { error } = await db.from("blog_agent_runs").update(runToRow(r)).eq("id", r.id);
  return error ? { error } : {};
};
export const fetchRuns = async (limit = 40): Promise<{ runs?: AgentRun[]; error?: Err }> => {
  const { data, error } = await db.from("blog_agent_runs").select("*").order("created_at", { ascending: false }).limit(limit);
  return error ? { error } : { runs: (data ?? []).map(rowToRun) };
};
