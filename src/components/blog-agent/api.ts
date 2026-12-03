import { supabase } from "@/integrations/supabase/client";
import type { AgentSettings, Blog, Occasion } from "./types";

// Shared storage for the Blog Agent: three NEW tables (see the migration
// 20261123090000_create_blog_agent_tables.sql). The generated database types do not
// know these tables yet, so the client is used through a loose type here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (table: string) => any };

export const SETTINGS_KEY = "agent";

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
    status: (r.status === "Ready" ? "Ready" : "Draft") as Blog["status"],
    createdAt: String(r.created_at ?? "").slice(0, 10),
    date: r.planned_date ? String(r.planned_date) : undefined,
    intro: String(r.intro ?? ""),
    sections: orEmpty(r.sections, []),
    faq: orEmpty(r.faq, []),
    pictures: orEmpty(r.pictures, []),
    seo: { keyword: "", title: "", description: "", slug: "", ...orEmpty<object>(r.seo, {}) },
    noLink: orEmpty(r.no_link, {}),
  };
}

export function blogToRow(b: Blog) {
  return {
    id: b.id,
    title: b.title,
    type: b.type,
    status: b.status === "Ready" ? "Ready" : "Draft",
    planned_date: b.date || null,
    intro: b.intro,
    sections: b.sections,
    faq: b.faq,
    pictures: b.pictures,
    seo: b.seo,
    no_link: b.noLink,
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
}

export async function fetchShared(): Promise<{ data?: SharedData; error?: { code?: string; message?: string } }> {
  const [b, o, s] = await Promise.all([
    db.from("blog_agent_blogs").select("*").order("created_at", { ascending: true }),
    db.from("blog_agent_occasions").select("*"),
    db.from("blog_agent_settings").select("key, value").eq("key", SETTINGS_KEY).maybeSingle(),
  ]);
  const error = b.error ?? o.error ?? s.error;
  if (error) return { error };
  return {
    data: {
      blogs: (b.data ?? []).map(rowToBlog),
      occasions: (o.data ?? []).map(rowToOccasion),
      settings: (s.data?.value as Partial<AgentSettings>) ?? null,
    },
  };
}

export const saveBlog = (b: Blog) => db.from("blog_agent_blogs").upsert(blogToRow(b), { onConflict: "id" });
export const deleteBlogRow = (id: string) => db.from("blog_agent_blogs").delete().eq("id", id);
export const saveSettings = (s: AgentSettings) => db.from("blog_agent_settings").upsert({ key: SETTINGS_KEY, value: s }, { onConflict: "key" });
export const saveOccasions = (list: Occasion[]) => db.from("blog_agent_occasions").upsert(list.map(occasionToRow), { onConflict: "id" });
export const deleteOccasionRows = (ids: string[]) => db.from("blog_agent_occasions").delete().in("id", ids);
