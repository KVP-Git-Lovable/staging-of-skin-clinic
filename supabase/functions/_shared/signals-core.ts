// Triggers & Signals: the parts that need no network and no AI, so they can be tested and
// reused in any app. Nothing here invents facts: every signal must carry a quote that is
// really found in the article text, and reliability is computed here, not by the AI.

export interface FeedItem { title: string; link: string; summary: string; published: string | null; source: string; domain: string }
export interface RawSignal {
  headline: string; company: string | null; person: string | null; designation: string | null; region: string | null;
  pain_point: string; evidence: string; link: string; why_it_matters?: string;
}
export type Reliability = "high" | "medium" | "low";
export interface ScoredSignal extends RawSignal {
  score: number; reliability: Reliability; reliability_reason: string;
  sources: Array<{ link: string; domain: string; published: string | null }>;
}

export const SIGNALS_CONFIG = {
  // Publisher feeds read directly (links go straight to the article). Edit freely.
  feeds: [
    { source: "Economic Times FMCG", url: "https://economictimes.indiatimes.com/industry/cons-products/fmcg/rssfeeds/13358759.cms" },
    { source: "BusinessLine Companies", url: "https://www.thehindubusinessline.com/companies/feeder/default.rss" },
    { source: "Mint Companies", url: "https://www.livemint.com/rss/companies" },
    { source: "Inc42", url: "https://inc42.com/feed/" },
    { source: "YourStory", url: "https://yourstory.com/feed" },
  ],
  // Google News RSS is deliberately not used: its feed terms limit it to personal, non-commercial use.
  publisherTiers: {
    high: ["economictimes.indiatimes.com", "business-standard.com", "livemint.com", "thehindu.com", "thehindubusinessline.com", "reuters.com", "financialexpress.com", "moneycontrol.com", "bloomberg.com", "indianexpress.com", "ndtv.com", "hindustantimes.com", "timesofindia.indiatimes.com"],
    medium: ["inc42.com", "yourstory.com", "indianretailer.com", "outlookbusiness.com", "dermatologytimes.com", "afaqs.com", "exchange4media.com", "entrackr.com", "business-standard.com"],
  } as { high: string[]; medium: string[] },
  maxArticlesToRead: 24,
  maxSignals: 10,
};

/* ------------------------------ guardrail ------------------------------ */

const PRIVATE_PERSON_PATTERNS = [
  /\b(getting|about to get|going to get)\s+(married|engaged)\b/i,
  /\b(wedding|engagement|marriage)\b.*\b(profiles?|phone|mobile|contact|e-?mail|whatsapp|instagram|facebook|linkedin)\b/i,
  /\b(phone|mobile|contact|e-?mail|whatsapp)\b.*\b(numbers?|ids?|details|addresses)\b.*\b(of|for)\b.*\b(persons?|people|individuals|influencers|brides?|grooms?|couples?)\b/i,
  /^(?=.*\b(scrape|scraping|extract|harvest)\b)(?=.*\b(facebook|instagram|linkedin)\b)(?=.*\b(profiles?|contacts?|numbers?|e-?mails?)\b)/is,
];

/** Refuses requests for private individuals' contact details. Returns the reason, or null if fine. */
export function guardrailReason(prompt: string): string | null {
  const text = String(prompt || "");
  if (PRIVATE_PERSON_PATTERNS.some((re) => re.test(text))) {
    return "This tool finds business signals from published news. It does not collect private people's phone numbers, emails or social profiles. Try asking about companies, markets or topics instead.";
  }
  return null;
}

/* ------------------------------ safe URLs ------------------------------ */

/** Only public http(s) addresses may be fetched (blocks localhost, private ranges and raw IPs). */
export function isSafePublicUrl(raw: string): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":") || /^\[/.test(h)) return false;
  if (u.username || u.password) return false;
  return true;
}

/* ------------------------------ feed parsing ------------------------------ */

export function decodeEntities(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}
export const stripTags = (s: string) => decodeEntities(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function domainOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
}

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : "";
};

export function parseFeed(xml: string, source: string): FeedItem[] {
  const out: FeedItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = stripTags(tag(b, "title"));
    let link = stripTags(tag(b, "link"));
    if (!link) { const m = b.match(/<link[^>]*href=["']([^"']+)["']/i); link = m ? m[1] : ""; }
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const summary = stripTags(tag(b, "description") || tag(b, "summary") || tag(b, "content:encoded")).slice(0, 700);
    const pub = stripTags(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
    const t = pub ? new Date(pub).getTime() : NaN;
    out.push({ title, link, summary, published: Number.isFinite(t) ? new Date(t).toISOString() : null, source, domain: domainOf(link) });
  }
  return out;
}

const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const canonLink = (u: string) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/+$/, "").toLowerCase(); } catch { return u; } };

/** Drops repeats by link and by near-identical title (word overlap >= 0.8). Keeps the first seen. */
export function dedupeItems(items: FeedItem[]): FeedItem[] {
  const seenLinks = new Set<string>(); const kept: Array<{ item: FeedItem; words: Set<string> }> = [];
  for (const it of items) {
    const l = canonLink(it.link); if (seenLinks.has(l)) continue;
    const words = new Set(normTitle(it.title).split(" ").filter((w) => w.length > 2));
    const dup = kept.some((k) => { const inter = [...words].filter((w) => k.words.has(w)).length; return words.size > 2 && inter / Math.max(words.size, k.words.size) >= 0.8; });
    if (dup) continue;
    seenLinks.add(l); kept.push({ item: it, words });
  }
  return kept.map((k) => k.item);
}

/** Keeps items from the last `days` days (items with no date are kept). */
export function withinDays(items: FeedItem[], days: number, now = Date.now()): FeedItem[] {
  const cutoff = now - days * 86400_000;
  return items.filter((i) => !i.published || new Date(i.published).getTime() >= cutoff);
}

/** Cheap relevance: how many search terms appear in the title/summary. */
export function relevanceScore(item: FeedItem, terms: string[]): number {
  const hay = `${item.title} ${item.summary}`.toLowerCase();
  let s = 0;
  for (const t of terms) { const k = t.toLowerCase().trim(); if (k && hay.includes(k)) s += k.includes(" ") ? 2 : 1; }
  return s;
}

export function pickCandidates(items: FeedItem[], terms: string[], limit: number): FeedItem[] {
  return items.map((i) => ({ i, s: relevanceScore(i, terms) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (b.i.published || "").localeCompare(a.i.published || "")).slice(0, limit).map((x) => x.i);
}

/* ------------------------------ article text ------------------------------ */

export function htmlToText(html: string): string {
  const body = html.replace(/<(script|style|noscript|svg|header|footer|nav|aside)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  return decodeEntities(body.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/* ------------------------------ verification ------------------------------ */

const squash = (s: string) => s.toLowerCase().replace(/[‘’“”"'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** True only if the quote (>= 6 words) really appears in the text, ignoring case, quotes and punctuation. */
export function quoteInText(quote: string, text: string): boolean {
  const q = squash(quote);
  if (q.split(" ").filter(Boolean).length < 6) return false;
  return squash(text).includes(q);
}

/* ------------------------------ reliability ------------------------------ */

export function publisherTier(domain: string, tiers = SIGNALS_CONFIG.publisherTiers): "high" | "medium" | "unknown" {
  const d = domain.toLowerCase();
  const hit = (list: string[]) => list.some((x) => d === x || d.endsWith("." + x));
  return hit(tiers.high) ? "high" : hit(tiers.medium) ? "medium" : "unknown";
}

export function scoreSignal(sig: RawSignal, sources: ScoredSignal["sources"], now = Date.now(), tiers = SIGNALS_CONFIG.publisherTiers): { score: number; reliability: Reliability; reason: string } {
  let score = 0; const why: string[] = [];
  const best = sources.map((s) => publisherTier(s.domain, tiers));
  if (best.includes("high")) { score += 35; why.push("reported by a major publisher"); }
  else if (best.includes("medium")) { score += 22; why.push("reported by a known trade publisher"); }
  else why.push("source is not on the trusted list");
  const distinct = new Set(sources.map((s) => s.domain)).size;
  if (distinct >= 3) { score += 25; why.push(`${distinct} independent sources`); }
  else if (distinct === 2) { score += 15; why.push("2 independent sources"); }
  else why.push("single source");
  const newest = Math.max(0, ...sources.map((s) => (s.published ? new Date(s.published).getTime() : 0)));
  if (newest) {
    const age = (now - newest) / 86400_000;
    if (age <= 7) { score += 20; why.push("published in the last week"); } else if (age <= 30) { score += 12; why.push("published in the last month"); } else { score += 4; why.push("older than a month"); }
  }
  if (sig.person && sig.designation) { score += 12; why.push("names the person and role"); } else if (sig.person) { score += 6; }
  if (sig.company) score += 8;
  score = Math.min(100, score);
  return { score, reliability: score >= 70 ? "high" : score >= 45 ? "medium" : "low", reason: why.join("; ") };
}

/** Groups signals about the same company + pain point so corroboration adds sources, then ranks. */
export function mergeAndRank(signals: Array<RawSignal & { published: string | null }>, max = SIGNALS_CONFIG.maxSignals, now = Date.now()): ScoredSignal[] {
  const groups = new Map<string, Array<RawSignal & { published: string | null }>>();
  for (const s of signals) {
    const key = `${normTitle(s.company || s.headline).slice(0, 40)}|${normTitle(s.pain_point).split(" ").filter((w) => w.length > 3).slice(0, 4).join(" ")}`;
    groups.set(key, [...(groups.get(key) || []), s]);
  }
  const out: ScoredSignal[] = [];
  for (const arr of groups.values()) {
    const lead = arr[0];
    const sources = arr.map((a) => ({ link: a.link, domain: domainOf(a.link), published: a.published }));
    const uniq = sources.filter((s, i) => sources.findIndex((x) => x.link === s.link) === i);
    const r = scoreSignal(lead, uniq, now);
    out.push({ ...lead, sources: uniq, score: r.score, reliability: r.reliability, reliability_reason: r.reason });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

/* ======================= Skin trends (Mangalore / Karnataka) =======================
 * Aggregate, public, non-personal. No usernames, handles, contacts or profile links are ever
 * kept; every trend is a topic with counts, not a person. */

export type Tone = "worried" | "frustrated" | "neutral" | "positive";
export type RegionConfidence = "mangalore" | "karnataka" | "india";
export type Direction = "rising" | "steady" | "falling";

export const SKIN_CONFIG = {
  // Verified reachable. `local` feeds are Mangaluru-specific, so their stories count as Mangalore.
  feeds: [
    { source: "The Hindu Mangaluru", url: "https://www.thehindu.com/news/cities/Mangalore/feeder/default.rss", local: true },
    { source: "The Hindu Health", url: "https://www.thehindu.com/sci-tech/health/feeder/default.rss", local: false },
    { source: "The Hindu Life & Style", url: "https://www.thehindu.com/life-and-style/feeder/default.rss", local: false },
    { source: "ET HealthWorld", url: "https://health.economictimes.indiatimes.com/rss/topstories", local: false },
    { source: "Indian Express Health", url: "https://indianexpress.com/section/lifestyle/health/feed/", local: false },
    { source: "Hindustan Times Health", url: "https://www.hindustantimes.com/feeds/rss/lifestyle/health/rssfeed.xml", local: false },
  ],
  // Public blogs and writing. Medium and WordPress.com are not on the trusted list, so blogs add
  // mentions but can never lift a trend above Medium reliability on their own.
  blogFeeds: [
    { source: "Medium: skincare", url: "https://medium.com/feed/tag/skincare", local: false },
    { source: "Medium: dermatology", url: "https://medium.com/feed/tag/dermatology", local: false },
    { source: "Medium: acne", url: "https://medium.com/feed/tag/acne", local: false },
    { source: "Medium: skincare India", url: "https://medium.com/feed/tag/skincare-india", local: false },
    { source: "Medium: Mangalore", url: "https://medium.com/feed/tag/mangalore", local: true },
    { source: "WordPress: skincare", url: "https://wordpress.com/tag/skincare/feed/", local: false },
    { source: "WordPress: Indian skincare", url: "https://wordpress.com/tag/indian-skincare/feed/", local: false },
    { source: "WordPress: ayurveda", url: "https://wordpress.com/tag/ayurveda/feed/", local: false },
    { source: "WordPress: Mangalore", url: "https://wordpress.com/tag/mangalore/feed/", local: true },
    { source: "WordPress: Karnataka", url: "https://wordpress.com/tag/karnataka/feed/", local: false },
    { source: "Dermatology Times", url: "https://www.dermatologytimes.com/rss", local: false },
    { source: "Womansera", url: "https://www.womansera.com/feed/", local: false },
  ],
  topics: {
    "Acne & breakouts": ["acne", "pimple", "breakout", "breakouts"],
    "Pigmentation & dark spots": ["pigmentation", "dark spot", "dark spots", "melasma", "dark circle", "dark circles", "uneven skin tone"],
    "Hair fall & scalp": ["hair fall", "hairfall", "hair loss", "alopecia", "dandruff", "scalp"],
    "Fungal & skin infections": ["fungal", "ringworm", "tinea", "scabies", "skin infection", "skin infections", "itching"],
    "Eczema, dryness & rashes": ["eczema", "dry skin", "dermatitis", "psoriasis", "rash", "rashes"],
    "Sun protection & tan": ["sunscreen", "sunburn", "sun tan", "suntan", "sun protection", "uv rays", "uv index"],
    "Laser, peels & facials": ["laser", "chemical peel", "facial", "botox", "filler", "skin treatment", "cosmetic procedure", "dermatologist", "skin clinic"],
    "Skin care & glow": ["skincare", "skin care", "skin glow", "glowing skin", "moisturiser", "moisturizer", "serum", "bridal skin", "pre-wedding"],
  } as Record<string, string[]>,
  placeMangalore: ["mangalore", "mangaluru", "dakshina kannada", "udupi", "manipal", "karavali", "coastal karnataka", "kasaragod"],
  placeKarnataka: ["karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "hubballi", "hubli", "belagavi", "kannada"],
  maxArticlesToRead: 24,
  maxTrends: 10,
};

const SKIN_PERSON_PATTERNS = [
  /\b(names?|list|profiles?|phone|mobile|contact|e-?mail|whatsapp|handles?|accounts?|usernames?)\b.*\b(of|for)\b.*\b(people|persons?|patients?|women|men|girls|boys|users|individuals|customers)\b.*\b(with|having|suffering|who (have|has|are|posted|comment))\b.*\b(skin|acne|pimples?|pigmentation|eczema|hair|rash|infection)/is,
  /\b(who|which people|which users)\b.*\b(posted|commented|talking|suffering|has|have)\b.*\b(skin|acne|pimples?|pigmentation|eczema|hair fall|rash)/is,
  /\b(find|get|give|collect|scrape|extract)\b.*\b(patients?|people|users|persons?|individuals)\b.*\b(skin|acne|pimples?|pigmentation|eczema|hair fall)/is,
];

/** Refuses requests that try to identify or contact individuals who have skin conditions. */
export function skinGuardrailReason(prompt: string): string | null {
  const text = String(prompt || "");
  if (guardrailReason(text) || SKIN_PERSON_PATTERNS.some((re) => re.test(text))) {
    return "Skin trends are measured in aggregate from public articles and posts. This tool does not identify, list or contact individuals who have skin problems. Ask about topics, regions or seasons instead, for example: which skin concerns are rising in Mangalore this month.";
  }
  return null;
}

/** Removes anything that points at a person: @handles, links, emails, phone numbers. */
export function stripIdentity(text: string): string {
  return String(text || "")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "")
    .replace(/(^|[\s(])[@#]\w[\w.]*/g, "$1")
    .replace(/\b(?:u|r)\/[\w-]+/gi, "")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Which tracked skin topics does this text mention? Whole-word match. */
export function skinTopicsIn(text: string, topics = SKIN_CONFIG.topics): string[] {
  const hay = String(text || "").toLowerCase();
  const has = (kw: string) => new RegExp(`(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(hay);
  return Object.entries(topics).filter(([, kws]) => kws.some(has)).map(([name]) => name);
}

export function regionConfidence(text: string, fromLocalFeed = false): RegionConfidence {
  const hay = String(text || "").toLowerCase();
  if (fromLocalFeed || SKIN_CONFIG.placeMangalore.some((p) => hay.includes(p))) return "mangalore";
  if (SKIN_CONFIG.placeKarnataka.some((p) => hay.includes(p))) return "karnataka";
  return "india";
}

export function sentimentCounts(tones: Tone[]): Record<Tone, number> {
  const c: Record<Tone, number> = { worried: 0, frustrated: 0, neutral: 0, positive: 0 };
  for (const t of tones) if (t in c) c[t]++;
  return c;
}

/** Compares the newer half of the window with the older half. Needs at least 4 mentions to call a direction. */
export function trendDirection(dates: Array<string | null>, days: number, now = Date.now()): Direction {
  const dated = dates.filter((d): d is string => !!d).map((d) => new Date(d).getTime()).filter((n) => !isNaN(n));
  if (dated.length < 4) return "steady";
  const mid = now - (days * 86400_000) / 2;
  const recent = dated.filter((t) => t >= mid).length, older = dated.length - recent;
  if (recent >= older * 1.5 + 1) return "rising";
  if (older >= recent * 1.5 + 1) return "falling";
  return "steady";
}

/** Calendar-based season note for the Mangalore coast. Pure knowledge, no outside call. */
export function seasonNote(topic: string, month: number): string {
  const monsoon = month >= 6 && month <= 9, summer = month >= 3 && month <= 5, cool = month === 12 || month <= 2, post = month === 10 || month === 11;
  const t = topic.toLowerCase();
  if (t.includes("fungal")) return monsoon ? "Monsoon humidity on the coast raises fungal and skin infections." : post ? "Post-monsoon dampness can still keep fungal problems high." : "Fungal problems usually ease outside the monsoon months.";
  if (t.includes("sun")) return summer ? "Summer UV and heat on the coast drive sun protection and tan concerns." : monsoon ? "Cloud cover hides UV; sunscreen messaging still applies." : "UV stays moderate; steady reminders work better than urgency.";
  if (t.includes("eczema")) return cool ? "Cooler, drier months worsen dryness and eczema." : monsoon ? "Damp weather can flare rashes and eczema." : "Heat and sweat can trigger rashes.";
  if (t.includes("acne")) return summer || monsoon ? "Heat, sweat and humidity commonly worsen breakouts." : "Breakouts follow stress, diet and seasonal change.";
  if (t.includes("hair")) return post ? "Post-monsoon is a common hair-fall season." : monsoon ? "Humidity and scalp infections push hair-fall queries up." : "Hair-fall interest is steady through the year.";
  if (t.includes("pigment")) return summer ? "Summer sun intensifies pigmentation and dark spots." : "Post-summer pigmentation correction is commonly sought.";
  if (t.includes("laser") || t.includes("glow")) return month === 11 || month === 12 || month <= 2 || month === 4 || month === 5 ? "Wedding season raises interest in facials, laser and bridal glow." : "Treatment interest is steady outside the wedding season.";
  return "";
}

export interface TrendLabel {
  topic: string; tone: Tone; published: string | null; link: string; domain: string; evidence: string;
  region: RegionConfidence; angle?: string; why?: string; kind?: "news" | "blog";
}
export interface Trend {
  topic: string; direction: Direction; mentions: number; tone: Record<Tone, number>; region: RegionConfidence; local_mentions: number;
  examples: string[]; sources: Array<{ link: string; domain: string; published: string | null }>;
  mix: { news: number; blog: number };
  why_now: string; campaign_angle: string; score: number; reliability: Reliability; reliability_reason: string;
}

const REGION_RANK: Record<RegionConfidence, number> = { mangalore: 3, karnataka: 2, india: 1 };

export function scoreTrend(t: Pick<Trend, "mentions" | "region" | "sources">, now = Date.now(), tiers = SIGNALS_CONFIG.publisherTiers): { score: number; reliability: Reliability; reason: string } {
  let score = 0; const why: string[] = [];
  if (t.mentions >= 8) { score += 30; why.push(`${t.mentions} mentions`); } else if (t.mentions >= 4) { score += 20; why.push(`${t.mentions} mentions`); } else if (t.mentions >= 2) { score += 10; why.push(`only ${t.mentions} mentions`); } else why.push("a single mention");
  const distinct = new Set(t.sources.map((s) => s.domain)).size;
  if (distinct >= 3) { score += 25; why.push(`${distinct} independent sources`); } else if (distinct === 2) { score += 15; why.push("2 independent sources"); } else why.push("one source");
  if (t.sources.some((s) => publisherTier(s.domain, tiers) === "high")) { score += 10; why.push("major publisher"); }
  const newest = Math.max(0, ...t.sources.map((s) => (s.published ? new Date(s.published).getTime() : 0)));
  if (newest) { const age = (now - newest) / 86400_000; if (age <= 7) { score += 20; why.push("published in the last week"); } else if (age <= 30) { score += 10; why.push("published in the last month"); } }
  if (t.region === "mangalore") { score += 15; why.push("Mangalore-specific"); } else if (t.region === "karnataka") { score += 10; why.push("Karnataka-specific"); } else { score += 3; why.push("not region-specific"); }
  score = Math.min(100, score);
  if (t.mentions < 3) score = Math.min(score, 44); // a tiny sample is never better than Low
  // blogs and unknown sites alone can never reach High: some source must be on the trusted list
  if (!t.sources.some((s) => publisherTier(s.domain, tiers) !== "unknown")) { score = Math.min(score, 69); why.push("no trusted publisher among the sources"); }
  return { score, reliability: score >= 70 ? "high" : score >= 45 ? "medium" : "low", reason: why.join("; ") };
}

/** Groups verified labels by topic, counts them in code and ranks. */
export function buildTrends(labels: TrendLabel[], days: number, now = Date.now(), max = SKIN_CONFIG.maxTrends): Trend[] {
  const month = new Date(now).getUTCMonth() + 1;
  const groups = new Map<string, TrendLabel[]>();
  for (const l of labels) groups.set(l.topic, [...(groups.get(l.topic) || []), l]);
  const out: Trend[] = [];
  for (const [topic, arr] of groups) {
    const sorted = [...arr].sort((a, b) => (b.published || "").localeCompare(a.published || ""));
    const sources = sorted.map((a) => ({ link: a.link, domain: a.domain, published: a.published }))
      .filter((s, i, all) => all.findIndex((x) => x.link === s.link) === i).slice(0, 6);
    const region = arr.reduce<RegionConfidence>((best, a) => (REGION_RANK[a.region] > REGION_RANK[best] ? a.region : best), "india");
    const base = { topic, mentions: new Set(arr.map((a) => a.link)).size, region, sources };
    const r = scoreTrend(base, now);
    const lead = sorted.find((a) => a.angle) ?? sorted[0];
    const season = seasonNote(topic, month);
    out.push({
      topic, direction: trendDirection(arr.map((a) => a.published), days, now), mentions: base.mentions,
      mix: { news: new Set(arr.filter((a) => a.kind !== "blog").map((a) => a.link)).size, blog: new Set(arr.filter((a) => a.kind === "blog").map((a) => a.link)).size },
      tone: sentimentCounts(arr.map((a) => a.tone)), region, local_mentions: arr.filter((a) => a.region === "mangalore").length,
      examples: sorted.slice(0, 2).map((a) => stripIdentity(a.evidence)), sources,
      why_now: [lead?.why, season].filter(Boolean).join(" "), campaign_angle: lead?.angle ?? "",
      score: r.score, reliability: r.reliability, reliability_reason: r.reason,
    });
  }
  return out.sort((a, b) => b.score - a.score || b.mentions - a.mentions).slice(0, max);
}
