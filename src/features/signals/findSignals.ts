import { regionConfidence, REGION_TIERS, REGION_TIER_LABEL } from "../../../supabase/functions/_shared/signals-core";
import { getRunBuzz, getRunSignals, getRunTrends, listMarket, runMarketMap, startApify, runSignals, runSkinTrends, runSocialBuzz } from "./api";
import type { RegionTier } from "./types";

export { REGION_TIERS, REGION_TIER_LABEL };
export type Section = "news" | "skin" | "buzz" | "market";
export type SectionStatus = "idle" | "running" | "done" | "failed";

/** What "Find Signals" asks each section for. Only this block differs between apps. */
export const FIND_CONFIG = {
  gradient: "var(--gradient-luxe)",
  labels: { news: "News signals", skin: "Skin trends", buzz: "Social buzz", market: "Skin market map" } as Record<Section, string>,
  newsPrompt: "Dermatology and aesthetic clinic chains expanding in South India; skin-care and cosmetic brands launching new treatments or clinics; health-care companies in Karnataka announcing new skin or hair services",
  trendsPrompt: "Which skin concerns are rising in Mangalore, Udupi and Karnataka right now?",
  buzzScope: "skin" as "skin" | "weddings" | "both",
  buzzPrompt: "Skin and hair concerns that people are posting about, as reported in the news",
  marketCities: ["Mangaluru", "Udupi"],
  marketSearches: 18,
  days: 30,
};

export interface FindItem {
  key: string; section: Section; tier: RegionTier; title: string; detail: string; score: number;
  reliability: "high" | "medium" | "low" | null; link: string | null; domain: string | null;
}
export interface FindState {
  status: Record<Section, SectionStatus>; errors: Partial<Record<Section, string>>;
  runs: { news?: string; skin?: string; buzz?: string; apify?: string }; at: string | null; open: boolean; apifyNote?: string;
}

const STORE = "findSignalsLastRun";
const idle = (): FindState => ({ status: { news: "idle", skin: "idle", buzz: "idle", market: "idle" }, errors: {}, runs: {}, at: null, open: false });
export function loadFindState(): FindState {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return idle();
    const s = JSON.parse(raw) as Pick<FindState, "runs" | "at">;
    return { ...idle(), runs: s.runs ?? {}, at: s.at ?? null, open: !!(s.runs && Object.keys(s.runs).length), status: { news: s.runs?.news ? "done" : "idle", skin: s.runs?.skin ? "done" : "idle", buzz: s.runs?.buzz ? "done" : "idle", market: s.at ? "done" : "idle" } };
  } catch { return idle(); }
}
export const saveFindState = (s: FindState) => { try { localStorage.setItem(STORE, JSON.stringify({ runs: s.runs, at: s.at })); } catch { /* best-effort */ } };

/** Runs the four sections at once; reports each as it finishes. */
export async function runAll(onUpdate: (patch: (s: FindState) => FindState) => void) {
  const mark = (section: Section, status: SectionStatus, error?: string, run?: string) =>
    onUpdate((s) => ({ ...s, status: { ...s.status, [section]: status }, errors: { ...s.errors, [section]: error }, runs: run && section !== "market" ? { ...s.runs, [section]: run } : s.runs }));
  const go = async (section: Section, fn: () => Promise<{ run_id: string }>) => {
    mark(section, "running");
    try { const r = await fn(); mark(section, "done", undefined, r.run_id); } catch (e) { mark(section, "failed", e instanceof Error ? e.message : "Failed"); }
  };
  onUpdate((s) => ({ ...s, open: true, runs: {}, apifyNote: undefined, at: new Date().toISOString() }));
  await Promise.all([
    go("news", () => runSignals({ prompt: FIND_CONFIG.newsPrompt, days: FIND_CONFIG.days })),
    go("skin", () => runSkinTrends({ prompt: FIND_CONFIG.trendsPrompt, days: FIND_CONFIG.days })),
    go("buzz", () => runSocialBuzz({ prompt: FIND_CONFIG.buzzPrompt, scope: FIND_CONFIG.buzzScope, days: FIND_CONFIG.days })),
    go("market", () => runMarketMap({ cities: FIND_CONFIG.marketCities, max_searches: FIND_CONFIG.marketSearches })),
    // Apify is only started here; the panel checks on it, so it never holds up the other sections
    startApify()
      .then((r) => onUpdate((s) => (r.run_id ? { ...s, runs: { ...s.runs, apify: r.run_id } } : { ...s, apifyNote: r.note })))
      .catch((e) => onUpdate((s) => ({ ...s, apifyNote: e instanceof Error ? e.message : "Apify could not start" }))),
  ]);
}

/** Reads the finished runs back and puts every item in a region tier. */
export async function loadItems(runs: FindState["runs"]): Promise<FindItem[]> {
  const items: FindItem[] = [];
  const [news, trends, buzz, market] = await Promise.all([
    runs.news ? getRunSignals(runs.news) : [], runs.skin ? getRunTrends(runs.skin) : [], runs.buzz ? getRunBuzz(runs.buzz) : [], listMarket(),
  ]);
  for (const n of news) items.push({ key: `n${n.id}`, section: "news", tier: regionConfidence(`${n.region ?? ""} ${n.company ?? ""} ${n.headline} ${n.pain_point}`), title: n.headline, detail: n.pain_point, score: n.score, reliability: n.reliability, link: n.sources[0]?.link ?? null, domain: n.sources[0]?.domain ?? null });
  for (const t of trends) items.push({ key: `t${t.id}`, section: "skin", tier: t.region, title: t.topic, detail: t.why_now ?? `${t.mentions} mentions, ${t.direction}`, score: t.score, reliability: t.reliability, link: t.sources[0]?.link ?? null, domain: t.sources[0]?.domain ?? null });
  for (const b of buzz) items.push({ key: `b${b.id}`, section: "buzz", tier: b.region, title: b.topic, detail: `${b.source === "direct" ? "Direct post: " : ""}${b.why_now ?? ""}`, score: b.score, reliability: b.reliability, link: b.sources[0]?.link ?? null, domain: b.sources[0]?.domain ?? null });
  for (const m of market) {
    const tier = regionConfidence(`${m.city ?? ""} ${m.places.join(" ")}`);
    items.push({ key: `m${m.id}`, section: "market", tier: tier === "india" || tier === "south_india" ? "karnataka" : tier, title: m.name, detail: `${m.biz_type}${m.treatments.length ? ": " + m.treatments.slice(0, 5).join(", ") : ""}`, score: 40 + Math.min(40, m.treatments.length * 5), reliability: null, link: `https://${m.domain}`, domain: m.domain });
  }
  return items;
}

/** Tier order first, then highest score. */
export function groupByTier(items: FindItem[]): Array<{ tier: RegionTier; label: string; items: FindItem[] }> {
  return REGION_TIERS.map((tier) => ({ tier, label: REGION_TIER_LABEL[tier], items: items.filter((i) => i.tier === tier).sort((a, b) => b.score - a.score) }));
}
