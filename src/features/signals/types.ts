export type Reliability = "high" | "medium" | "low";
export type SignalState = "new" | "saved" | "dismissed";

export interface SignalSource { link: string; domain: string; published: string | null }

export interface SignalRow {
  id: string; run_id: string; rank: number; headline: string;
  company: string | null; person: string | null; designation: string | null; region: string | null;
  pain_point: string; evidence: string; why_it_matters: string | null;
  score: number; reliability: Reliability; reliability_reason: string | null;
  sources: SignalSource[]; state: SignalState; created_at: string;
}

export interface SignalRunRow {
  id: string; prompt: string; status: "running" | "done" | "failed";
  filters: { mode?: string; days?: number | null; region?: string | null; extra_feeds?: string[] } | null;
  stats: { shown?: number; articles_scanned?: number; articles_read?: number; dropped_unverified?: number; feeds_failed?: number; notes?: string[] } | null;
  error: string | null; created_at: string;
}

export interface RunInput { prompt: string; days?: number; region?: string; extra_feeds?: string[] }
export interface RunResult { run_id: string; notes: string[]; stats: Record<string, unknown> }

export type Direction = "rising" | "steady" | "falling";
export type Tone = "worried" | "frustrated" | "neutral" | "positive";
export interface TrendRow {
  id: string; run_id: string; rank: number; topic: string; direction: Direction; mentions: number;
  tone: Record<Tone, number>; region: RegionTier; local_mentions: number; mix?: { news: number; blog: number };
  examples: string[]; sources: SignalSource[]; why_now: string | null; campaign_angle: string | null;
  score: number; reliability: Reliability; reliability_reason: string | null; state: SignalState; created_at: string;
}
export interface TrendRunInput { prompt: string; days?: number }

export type Platform = "instagram" | "linkedin" | "facebook" | "x" | "youtube" | "whatsapp" | "none";
export type BuzzScope = "weddings" | "skin" | "both";
export interface BuzzRow {
  id: string; run_id: string; rank: number; topic: string; platform: Platform; mentions: number; outlets: number;
  region: RegionTier; figure_role: string | null; examples: string[]; quote_withheld: boolean;
  sources: SignalSource[]; why_now: string | null; campaign_angle: string | null; source?: "news" | "direct";
  score: number; reliability: Reliability; reliability_reason: string | null; state: SignalState; created_at: string;
}
export interface BuzzRunInput { prompt: string; days?: number; scope: BuzzScope }

export type BizType = "clinic" | "brand" | "salon" | "other";
export interface MarketRow {
  id: string; domain: string; name: string; biz_type: BizType; city: string | null; places: string[]; treatments: string[];
  size_band: "small" | "mid" | "large"; doctors: number; address: string | null; emails: string[]; phones: string[];
  leaders: Array<{ name: string; title: string }>; source_pages: string[]; found_by_query: string | null;
  first_seen: string; last_seen: string; last_run_id: string | null; state: "new" | "saved" | "removed";
}
export interface MarketRunInput { categories?: string[]; cities?: string[]; max_searches?: number }

export type RegionTier = "mangalore" | "udupi" | "karnataka" | "south_india" | "india";

export type LeadStatus = "not_contacted" | "consent_requested" | "consented" | "declined" | "unsubscribed";
export interface LeadRow {
  id: string; name: string; role: string; company: string; email: string | null; phone: string | null; website_domain: string | null;
  source_url: string | null; source_site: string | null; source_sentence: string | null; signal_id: string | null; reported_platform: string | null;
  lawful_basis: string; status: LeadStatus; consent_at: string | null; retain_until: string; created_at: string;
}
