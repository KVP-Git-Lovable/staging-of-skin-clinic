import { supabase } from "@/integrations/supabase/client";
import type { AgentSettings, Blog, Occasion } from "./types";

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
