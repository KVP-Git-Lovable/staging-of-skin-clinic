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
export type RegionConfidence = "mangalore" | "udupi" | "karnataka" | "south_india" | "india";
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
  placeMangalore: ["mangalore", "mangaluru", "dakshina kannada", "bantwal", "puttur", "surathkal", "karavali", "coastal karnataka", "kasaragod"],
  placeUdupi: ["udupi", "manipal", "kundapura", "kundapur", "karkala"],
  placeKarnataka: ["karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "hubballi", "hubli", "belagavi", "kannada"],
  placeSouthIndia: ["south india", "south indian", "tamil nadu", "kerala", "andhra pradesh", "telangana", "chennai", "kochi", "cochin", "hyderabad", "coimbatore", "madurai", "thiruvananthapuram", "visakhapatnam", "vijayawada"],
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
  if (SKIN_CONFIG.placeUdupi.some((p) => hay.includes(p))) return "udupi";
  if (SKIN_CONFIG.placeKarnataka.some((p) => hay.includes(p))) return "karnataka";
  if (SKIN_CONFIG.placeSouthIndia.some((p) => hay.includes(p))) return "south_india";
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

const REGION_RANK: Record<RegionConfidence, number> = { mangalore: 5, udupi: 4, karnataka: 3, south_india: 2, india: 1 };

export function scoreTrend(t: Pick<Trend, "mentions" | "region" | "sources">, now = Date.now(), tiers = SIGNALS_CONFIG.publisherTiers): { score: number; reliability: Reliability; reason: string } {
  let score = 0; const why: string[] = [];
  if (t.mentions >= 8) { score += 30; why.push(`${t.mentions} mentions`); } else if (t.mentions >= 4) { score += 20; why.push(`${t.mentions} mentions`); } else if (t.mentions >= 2) { score += 10; why.push(`only ${t.mentions} mentions`); } else why.push("a single mention");
  const distinct = new Set(t.sources.map((s) => s.domain)).size;
  if (distinct >= 3) { score += 25; why.push(`${distinct} independent sources`); } else if (distinct === 2) { score += 15; why.push("2 independent sources"); } else why.push("one source");
  if (t.sources.some((s) => publisherTier(s.domain, tiers) === "high")) { score += 10; why.push("major publisher"); }
  const newest = Math.max(0, ...t.sources.map((s) => (s.published ? new Date(s.published).getTime() : 0)));
  if (newest) { const age = (now - newest) / 86400_000; if (age <= 7) { score += 20; why.push("published in the last week"); } else if (age <= 30) { score += 10; why.push("published in the last month"); } }
  if (t.region === "mangalore") { score += 15; why.push("Mangalore-specific"); } else if (t.region === "udupi") { score += 13; why.push("Udupi-specific"); } else if (t.region === "karnataka") { score += 10; why.push("Karnataka-specific"); } else if (t.region === "south_india") { score += 6; why.push("South India"); } else { score += 3; why.push("not region-specific"); }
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

/* ======================= Social buzz via news (weddings, skin) =======================
 * We never open Instagram, LinkedIn or Facebook. We read published articles, and tag a platform
 * only when the article itself says a post was made there ("announced on Instagram"). The tag
 * is the publisher's statement, not something we checked on the platform. */

export type Platform = "instagram" | "linkedin" | "facebook" | "x" | "youtube" | "whatsapp";
export type BuzzScope = "weddings" | "skin" | "both";

export const SOCIAL_CONFIG = {
  // Publisher feeds, all tested reachable. Pinkvilla and Bollywood Hungama are entertainment tabloids:
  // not on the trusted publisher list, so on their own they can never reach High reliability.
  feeds: [
    { source: "Hindustan Times Lifestyle", url: "https://www.hindustantimes.com/feeds/rss/lifestyle/rssfeed.xml" },
    { source: "Hindustan Times Entertainment", url: "https://www.hindustantimes.com/feeds/rss/entertainment/rssfeed.xml" },
    { source: "Indian Express Entertainment", url: "https://indianexpress.com/section/entertainment/feed/" },
    { source: "Indian Express Lifestyle", url: "https://indianexpress.com/section/lifestyle/feed/" },
    { source: "The Hindu Entertainment", url: "https://www.thehindu.com/entertainment/feeder/default.rss" },
    { source: "The Hindu Fashion", url: "https://www.thehindu.com/life-and-style/fashion/feeder/default.rss" },
    { source: "Pinkvilla", url: "https://www.pinkvilla.com/rss.xml" },
    { source: "Bollywood Hungama", url: "https://www.bollywoodhungama.com/rss/news.xml" },
  ],
  platforms: {
    instagram: ["instagram", "insta"],
    linkedin: ["linkedin"],
    facebook: ["facebook"],
    x: ["twitter", "on x", "x post", "x handle", "x account", "tweet", "tweeted"],
    youtube: ["youtube"],
    whatsapp: ["whatsapp"],
  } as Record<Platform, string[]>,
  weddingTopics: {
    "Engagements & wedding announcements": ["engagement", "engaged", "got engaged", "wedding announcement", "tying the knot", "tie the knot", "getting married", "got married", "wedding date"],
    "Wedding celebrations & looks": ["wedding", "bride", "bridal", "groom", "sangeet", "mehendi", "mehndi", "haldi", "wedding look", "wedding photos", "wedding festivities"],
    "Bridal beauty & skin care": ["bridal makeup", "bridal skin", "bridal glow", "pre-wedding", "pre wedding", "wedding skincare", "bridal beauty", "pre-bridal", "bridal skincare"],
    "Wedding jewellery & fashion": ["bridal jewellery", "bridal jewelry", "wedding jewellery", "wedding jewelry", "bridal lehenga", "wedding saree", "bridal saree", "wedding outfit"],
  } as Record<string, string[]>,
  maxArticlesToRead: 24,
  maxItems: 10,
};

/** Every topic name allowed for a scope (wedding topics, skin topics, or both). */
export function buzzTopics(scope: BuzzScope): Record<string, string[]> {
  return { ...(scope !== "skin" ? SOCIAL_CONFIG.weddingTopics : {}), ...(scope !== "weddings" ? SKIN_CONFIG.topics : {}) };
}

const wordRe = (kw: string) => new RegExp(`(^|[^a-z0-9])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");

/** Which platforms does this text name? Whole-word, case-insensitive. */
export function detectPlatform(text: string): Platform[] {
  const out: Platform[] = [];
  for (const [p, words] of Object.entries(SOCIAL_CONFIG.platforms) as Array<[Platform, string[]]>) {
    if (words.some((w) => wordRe(w).test(text))) out.push(p);
  }
  return out;
}

const norm = (s: string) => String(s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/**
 * A platform tag is kept only if the platform's name appears in the quote itself, or within `radius`
 * characters of where the quote sits in the article. If the quote cannot be located exactly, the
 * platform must at least appear somewhere in the article. Code decides this, never the AI.
 */
export function platformInQuoteContext(article: string, quote: string, platform: Platform, radius = 400): boolean {
  const words = SOCIAL_CONFIG.platforms[platform];
  if (!words) return false;
  const hasWord = (t: string) => words.some((w) => wordRe(w).test(t));
  if (hasWord(quote)) return true;
  const a = norm(article), q = norm(quote);
  const at = q.length >= 20 ? a.indexOf(q.slice(0, Math.min(q.length, 60))) : -1;
  if (at < 0) return hasWord(a);
  return hasWord(a.slice(Math.max(0, at - radius), at + q.length + radius));
}

const NOT_NAMES = new Set(["India", "Indian", "Instagram", "LinkedIn", "Facebook", "Twitter", "YouTube", "WhatsApp", "Karnataka", "Mangaluru", "Mangalore", "Bengaluru", "Bangalore", "Mumbai", "Delhi", "Chennai", "Kerala", "Hindu", "Express", "Times", "The", "On", "In", "At", "As", "After", "Before", "During", "She", "He", "They", "Her", "His", "Their", "This", "That", "It", "A", "An", "Wedding", "Bridal", "Skin", "Hair", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/** Rough check: does the text seem to name a person (two or more capitalised words in a row)? */
export function looksLikeNamesPerson(text: string): boolean {
  const re = /\b([A-Z][a-z]{1,}(?:\s+(?:[A-Z]\.|[A-Z][a-z]{1,}|bin|bint|van|von|de|al)){1,3})\b/g;
  for (const m of String(text || "").matchAll(re)) {
    const parts = m[1].split(/\s+/).filter((w) => !NOT_NAMES.has(w));
    if (parts.length >= 2) return true;
  }
  return false;
}

export interface BuzzLabel {
  topic: string; platform: Platform | null; published: string | null; link: string; domain: string; evidence: string;
  region: RegionConfidence; role?: string | null; angle?: string; why?: string; source?: "news" | "direct";
}
export interface BuzzCard {
  topic: string; platform: Platform | "none"; mentions: number; outlets: number; region: RegionConfidence; figure_role: string | null;
  examples: string[]; quote_withheld: boolean; sources: Array<{ link: string; domain: string; published: string | null }>;
  why_now: string; campaign_angle: string; score: number; reliability: Reliability; reliability_reason: string; source?: "news" | "direct";
}

/** Groups verified labels by topic and platform, counts in code, never keeps quotes that name a person. */
export function buildBuzz(labels: BuzzLabel[], now = Date.now(), max = SOCIAL_CONFIG.maxItems): BuzzCard[] {
  const groups = new Map<string, BuzzLabel[]>();
  for (const l of labels) { const k = `${l.topic}|${l.platform ?? "none"}|${l.source ?? "news"}`; groups.set(k, [...(groups.get(k) || []), l]); }
  const out: BuzzCard[] = [];
  for (const arr of groups.values()) {
    const sorted = [...arr].sort((a, b) => (b.published || "").localeCompare(a.published || ""));
    const sources = sorted.map((a) => ({ link: a.link, domain: a.domain, published: a.published }))
      .filter((s, i, all) => all.findIndex((x) => x.link === s.link) === i).slice(0, 6);
    const region = arr.reduce<RegionConfidence>((best, a) => (REGION_RANK[a.region] > REGION_RANK[best] ? a.region : best), "india");
    const mentions = new Set(arr.map((a) => a.link)).size;
    const safe = sorted.map((a) => stripIdentity(a.evidence)).filter((q) => q && !looksLikeNamesPerson(q));
    const r = scoreTrend({ mentions, region, sources }, now);
    const lead = sorted.find((a) => a.angle) ?? sorted[0];
    const role = sorted.find((a) => a.role)?.role ?? null;
    out.push({
      topic: sorted[0].topic, platform: sorted[0].platform ?? "none", mentions, outlets: new Set(sources.map((s) => s.domain)).size, region,
      figure_role: role && !looksLikeNamesPerson(role) ? String(role).slice(0, 60) : null,
      examples: safe.slice(0, 2), quote_withheld: safe.length < Math.min(2, sorted.length),
      sources, why_now: lead?.why ?? "", campaign_angle: lead?.angle ?? "",
      score: r.score, reliability: r.reliability, reliability_reason: r.reason, source: sorted[0].source ?? "news",
    });
  }
  return out.sort((a, b) => b.score - a.score || b.mentions - a.mentions).slice(0, max);
}

/* ------------------------------ skin market map ------------------------------ */
// Finds BUSINESSES around skin (clinics, brands, salons) from their own public websites, the same
// method as the smb-leads job: search "<category> in <city>", keep only each business's own domain,
// read its home page (robots.txt respected), classify it with word lists, keep only the contacts it
// publishes itself. Never social media, never individuals' phone numbers, never patients.

export type BizType = "clinic" | "brand" | "salon" | "other";
export type SearchProvider = "tinyfish" | "serper" | "brave";

export const MARKET_CONFIG = {
  categories: [
    "dermatologist clinic", "skin clinic", "cosmetology clinic", "aesthetic clinic", "laser hair removal",
    "hair transplant clinic", "skin care brand", "ayurvedic skin care", "beauty salon and spa",
  ],
  cities: ["Mangaluru", "Udupi", "Manipal", "Puttur", "Mysuru", "Bengaluru", "Hubballi", "Belagavi", "Davanagere", "Shivamogga"],
  maxSearchesPerRun: 40,
  maxPagesPerRun: 60,
  resultsPerSearch: 10,
  /** directories, marketplaces, news, social and similar hosts are never a business's own site */
  blockedHosts: /(^|\.)(practo|justdial|lybrate|sulekha|indiamart|tradeindia|yellowpages|asklaila|credihealth|docprime|1mg|pharmeasy|netmeds|amazon|flipkart|nykaa|myntra|meesho|wikipedia|quora|reddit|medium|youtube|facebook|instagram|linkedin|twitter|x|pinterest|tiktok|whatsapp|blogspot|wordpress|wixsite|google|bing|yahoo|timesofindia|indiatimes|thehindu|deccanherald|hindustantimes|ndtv|livemint|economictimes|moneycontrol|zaubacorp|tofler|ambitionbox|glassdoor|naukri|indeed|urbancompany|urbanclap|magicpin|zomato|swiggy|bookmyshow|mouthshut|trustpilot|apollo247|apollohospitals|manipalhospitals|fortishealthcare|maxhealthcare|narayanahealth|aster|kmchospital)\.[a-z.]+$|\.(gov|nic|edu|ac)\.in$|\.gov$|\.edu$/i,
  skinWords: /\b(skin|derma|dermatolog|cosmetolog|aesthetic|acne|pigmentation|laser|hair\s?fall|hair\s?transplant|hair\s?removal|botox|filler|peel|facial|anti[- ]aging|scar|mole|wart|psoriasis|eczema|vitiligo|melasma|glow|beauty|cosmetic)\w*/gi,
  treatments: [
    "acne", "pigmentation", "melasma", "laser hair removal", "hair transplant", "hair fall", "hair loss", "prp", "botox", "fillers",
    "chemical peel", "hydrafacial", "microneedling", "mesotherapy", "scar treatment", "stretch marks", "mole removal", "wart removal",
    "tattoo removal", "vitiligo", "psoriasis", "eczema", "anti-aging", "skin whitening", "skin brightening", "dandruff", "nail treatment", "bridal package",
  ],
  clinicWords: /\b(clinic|dermatolog\w*|cosmetolog\w*|aesthetic\w*|doctor|dr\.?|mbbs|md\b|consultation|appointment|hospital)\b/gi,
  brandWords: /\b(buy now|add to cart|shop|products?|ingredients|cruelty[- ]free|serum|moisturi[sz]er|sunscreen|face wash|cream|ayurved\w*|herbal)\b/gi,
  salonWords: /\b(salon|spa|beauty parlou?r|makeup|bridal|hair\s?cut|manicure|pedicure|threading|waxing)\b/gi,
  placeWords: ["mangalore", "mangaluru", "udupi", "manipal", "puttur", "kundapura", "karkala", "bantwal", "surathkal", "kasaragod", "karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "hubballi", "hubli", "belagavi", "belgaum", "davanagere", "shivamogga", "shimoga", "dakshina kannada"],
  bigSigns: /\b(nse|bse)[: ]|investor relations|annual report|\b\d{1,3},\d{3}\+? employees|\b[1-9]\d{2,}\+? (clinics|centres|centers|outlets|stores)\b|pan[- ]india presence|multinational/i,
};

/** Whole-page text including header and footer (addresses usually live there). */
export function pagePlainText(html: string): string {
  return decodeEntities(html.replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** The business's own domain, or null for directories, marketplaces, news, social and government hosts. */
export function homeDomainOf(url: string): string | null {
  const host = domainOf(url);
  if (!host || !host.includes(".")) return null;
  if (MARKET_CONFIG.blockedHosts.test(host)) return null;
  return host;
}

export function searchQueries(categories: string[], cities: string[], max: number, skip: Set<string> = new Set()): string[] {
  const out: string[] = [];
  // interleave so a capped run still covers every city before repeating a category
  for (const cat of categories) for (const city of cities) {
    const q = `${cat} in ${city} Karnataka`;
    if (!skip.has(q.toLowerCase())) out.push(q);
  }
  const step = Math.max(1, Math.floor(out.length / Math.max(1, max)));
  const picked: string[] = [];
  for (let i = 0; i < out.length && picked.length < max; i += step) picked.push(out[i]);
  return picked;
}

export function buildSearchRequest(provider: SearchProvider, query: string, key: string): { url: string; init: { method: string; headers: Record<string, string>; body?: string } } {
  if (provider === "serper") {
    return { url: "https://google.serper.dev/search", init: { method: "POST", headers: { "X-API-KEY": key, "Content-Type": "application/json" }, body: JSON.stringify({ q: query, gl: "in", num: MARKET_CONFIG.resultsPerSearch }) } };
  }
  if (provider === "brave") {
    return { url: `https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q: query, country: "IN", count: String(MARKET_CONFIG.resultsPerSearch) })}`, init: { method: "GET", headers: { "X-Subscription-Token": key, Accept: "application/json" } } };
  }
  return { url: `https://api.search.tinyfish.ai?${new URLSearchParams({ query, location: "IN" })}`, init: { method: "GET", headers: { "X-API-Key": key, Accept: "application/json" } } };
}

// deno-lint-ignore no-explicit-any
export function parseSearchResults(provider: SearchProvider, data: any): Array<{ url: string; title: string }> {
  // deno-lint-ignore no-explicit-any
  const rows: any[] = provider === "serper" ? data?.organic : provider === "brave" ? data?.web?.results : data?.results;
  return (Array.isArray(rows) ? rows : [])
    .map((r) => ({ url: String(r?.url ?? r?.link ?? ""), title: String(r?.title ?? "") }))
    .filter((r) => r.url);
}

export interface Candidate { domain: string; name: string; query: string }

/** Top results of one search -> own-domain candidates (one per domain). */
export function candidatesFrom(results: Array<{ url: string; title: string }>, query: string): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const r of results.slice(0, MARKET_CONFIG.resultsPerSearch)) {
    const domain = homeDomainOf(r.url);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    const name = (r.title.split(/\s[|\-–:]\s/)[0] || domain).trim().slice(0, 120);
    out.push({ domain, name: name || domain, query });
  }
  return out;
}

/** robots.txt: may a generic crawler fetch this path? Longest matching rule wins; Allow wins ties. */
export function robotsAllows(robotsTxt: string | null, path: string): boolean {
  if (!robotsTxt) return true;
  let applies = false, sawAgent = false;
  const rules: Array<{ allow: boolean; pat: string }> = [];
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!sawAgent) applies = false; sawAgent = true; if (v === "*") applies = true; }
    else { sawAgent = false; if (applies && (k === "allow" || k === "disallow") && v) rules.push({ allow: k === "allow", pat: v }); }
  }
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp("^" + r.pat.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(path) && (!best || r.pat.length > best.len || (r.pat.length === best.len && r.allow))) best = { allow: r.allow, len: r.pat.length };
  }
  return best ? best.allow : true;
}

export interface BizClass {
  type: BizType; treatments: string[]; places: string[]; skin_hits: number; doctors: number; branch_hint: boolean;
  big: boolean; size_band: "small" | "mid" | "large"; keep: boolean; why_not?: string;
}

const count = (re: RegExp, text: string) => (text.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) || []).length;

export function classifyBusiness(text: string, title = ""): BizClass {
  const t = `${title} ${text}`.slice(0, 20000);
  const lower = t.toLowerCase();
  const skin_hits = count(MARKET_CONFIG.skinWords, t);
  const treatments = MARKET_CONFIG.treatments.filter((w) => lower.includes(w));
  const places = MARKET_CONFIG.placeWords.filter((w) => new RegExp(`\\b${w}\\b`).test(lower));
  const scores = { clinic: count(MARKET_CONFIG.clinicWords, t), brand: count(MARKET_CONFIG.brandWords, t), salon: count(MARKET_CONFIG.salonWords, t) };
  const top = (Object.entries(scores) as Array<[BizType, number]>).sort((a, b) => b[1] - a[1])[0];
  const type: BizType = top[1] >= 3 ? top[0] : "other";
  const doctors = new Set((t.match(/\bDr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/g) || []).map((s) => s.toLowerCase())).size;
  const branch_hint = /\b(our (branches|centres|centers|clinics|locations)|\d+\s+(branches|centres|centers|clinics))\b/i.test(t);
  const big = MARKET_CONFIG.bigSigns.test(t);
  const size_band = big ? "large" : (doctors >= 5 || branch_hint) ? "mid" : "small";
  let why_not: string | undefined;
  if (skin_hits < 3) why_not = "not about skin";
  else if (!places.length) why_not = "no Karnataka place named";
  else if (big) why_not = "large company";
  return { type, treatments, places, skin_hits, doctors, branch_hint, big, size_band, keep: !why_not, why_not };
}

export interface PublishedContacts { emails: string[]; phones: string[]; leaders: Array<{ name: string; title: string }>; address: string | null }

const GENERIC_MAIL = /^(noreply|no-reply|donotreply|sentry|wixpress|example)@|@(example|sentry|wixpress)\./i;

/** Only what the business itself publishes. Landline/office style numbers are kept; personal-looking mobiles are not collected separately: the page's own tel links and contact lines only. */
export function extractPublishedContacts(html: string): PublishedContacts {
  const emails = new Set<string>();
  for (const m of html.matchAll(/mailto:([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) emails.add(m[1].toLowerCase());
  for (const m of pagePlainText(html).matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) if (!/\.(png|jpe?g|gif|svg|webp)$/i.test(m[0])) emails.add(m[0].toLowerCase());
  const phones = new Set<string>();
  for (const m of html.matchAll(/tel:([+\d][\d\s().-]{6,17}\d)/g)) phones.add(m[1].replace(/\s+/g, " ").trim());
  const text = pagePlainText(html);
  const leaders: Array<{ name: string; title: string }> = [];
  for (const m of text.matchAll(/\b((?:Dr\.?|Prof\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z.]+){0,3})\s*[,\-–|(]?\s*((?:Founder|Co-?Founder|Chief|Director|Managing Director|Consultant|Dermatologist|Cosmetologist|Trichologist|Plastic Surgeon|Medical Director)[A-Za-z ]{0,40})/g)) {
    const name = m[1].replace(/\s+/g, " ").trim();
    if (!leaders.some((l) => l.name === name)) leaders.push({ name, title: m[2].trim().replace(/\s+/g, " ").slice(0, 60) });
    if (leaders.length >= 8) break;
  }
  const addr = text.match(/\b(?:No\.?\s*\d+[^.]{0,80}?|[A-Z][A-Za-z ]{3,40}(?:Road|Rd|Street|Cross|Complex|Building|Plaza)[^.]{0,60}?)(?:Mangaluru|Mangalore|Udupi|Manipal|Bengaluru|Bangalore|Mysuru|Mysore|Hubballi|Belagavi|Davanagere|Shivamogga|Puttur)[^.]{0,40}?\b\d{3}\s?\d{3}\b/);
  return { emails: [...emails].filter((e) => !GENERIC_MAIL.test(e)).slice(0, 5), phones: [...phones].slice(0, 5), leaders, address: addr ? addr[0].replace(/\s+/g, " ").slice(0, 200) : null };
}

/** Which of this business's own pages hold contacts or team lists. */
export const CONTACT_PATHS = ["/contact", "/contact-us", "/about", "/about-us", "/our-team", "/team", "/doctors"];

/** Order and cap: strongest first (more treatments, more local words, small/mid before large). */
export function rankBusinesses<T extends { classification: BizClass }>(rows: T[]): T[] {
  const w = (c: BizClass) => c.treatments.length * 3 + c.places.length + Math.min(c.skin_hits, 20) + (c.size_band === "large" ? -50 : 0);
  return [...rows].sort((a, b) => w(b.classification) - w(a.classification));
}

/** Display order for the combined "Find Signals" view. */
export const REGION_TIERS: RegionConfidence[] = ["mangalore", "udupi", "karnataka", "south_india", "india"];
export const REGION_TIER_LABEL: Record<RegionConfidence, string> = { mangalore: "Mangalore", udupi: "Udupi", karnataka: "Karnataka", south_india: "South India", india: "India" };

/* ------------------------------ direct posts (public web search) ------------------------------ */
// Public posts from LinkedIn, Facebook and Instagram that a web search index already lists, found with a
// search API (the same SEARCH_API_KEY as the market map). No platform page is ever opened or logged in to.
// Only posts from business, clinic, brand and company pages are kept; personal posts are dropped.

export type PostPlatform = "instagram" | "linkedin" | "facebook";
export const POST_PLATFORMS: Record<PostPlatform, string> = { instagram: "instagram.com", linkedin: "linkedin.com", facebook: "facebook.com" };

export const POSTS_CONFIG = {
  maxSearches: 9,
  maxPostsToLabel: 24,
  skin: { topics: ["acne treatment", "pigmentation", "hair fall treatment", "laser skin treatment", "skin care tips"], places: ["Mangalore", "Udupi", "Karnataka"] },
  fmcg: { topics: ["FMCG hiring", "packaged food price hike", "consumer brand revenue growth", "new snack product launch", "retail store expansion"], places: ["South India", "Karnataka", "Mangalore"] },
};

export const BUSINESS_HINT = /(clinic|hospital|skin|hair|derma|cosmet|aesthetic|laser|care\b|official|brand|store|pvt|ltd|studio|salon|spa\b|foods?|spices?|retail|industries|company|corp|enterprises|products)/i;

export interface PostHit { platform: PostPlatform; url: string; title: string; snippet: string; raw: string; date: string | null }

export function postPlatformOf(url: string): PostPlatform | null {
  const host = domainOf(url);
  for (const [p, d] of Object.entries(POST_PLATFORMS) as Array<[PostPlatform, string]>) if (host === d || host.endsWith("." + d)) return p;
  return null;
}

/** A single post, not a profile or company page. */
export function isPostUrl(url: string): boolean {
  const p = postPlatformOf(url);
  let path = "";
  try { path = new URL(url).pathname; } catch { return false; }
  if (p === "instagram") return /^\/(p|reel|tv)\/[\w-]+/.test(path);
  if (p === "linkedin") return /^\/(posts|pulse)\//.test(path);
  if (p === "facebook") return /\/(posts|photos|videos|reel|watch)\b|permalink/.test(path);
  return false;
}

/** Round-robin over platforms so a capped run covers all three. */
export function buildPostQueries(domain: "skin" | "fmcg", max = POSTS_CONFIG.maxSearches): Array<{ platform: PostPlatform; query: string }> {
  const cfg = POSTS_CONFIG[domain];
  const platforms = Object.keys(POST_PLATFORMS) as PostPlatform[];
  const out: Array<{ platform: PostPlatform; query: string }> = [];
  for (let i = 0; out.length < max && i < cfg.topics.length * platforms.length; i++) {
    const platform = platforms[i % platforms.length];
    const topic = cfg.topics[Math.floor(i / platforms.length) % cfg.topics.length];
    out.push({ platform, query: `${topic} ${cfg.places[Math.floor(i / platforms.length) % cfg.places.length]}` });
  }
  return out;
}

export function buildPostSearchRequest(provider: SearchProvider, platform: PostPlatform, query: string, key: string) {
  const site = POST_PLATFORMS[platform];
  if (provider === "tinyfish") {
    return { url: `https://api.search.tinyfish.ai?${new URLSearchParams({ query: `${query} site:${site}`, location: "IN", include_domains: site })}`, init: { method: "GET", headers: { "X-API-Key": key, Accept: "application/json" } } };
  }
  return buildSearchRequest(provider, `${query} site:${site}`, key);
}

// deno-lint-ignore no-explicit-any
export function parsePostHits(provider: SearchProvider, data: any): PostHit[] {
  // deno-lint-ignore no-explicit-any
  const rows: any[] = provider === "serper" ? data?.organic : provider === "brave" ? data?.web?.results : data?.results;
  const out: PostHit[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(rows) ? rows : []) {
    const url = String(r?.url ?? r?.link ?? "");
    const platform = postPlatformOf(url);
    const title = String(r?.title ?? "");
    if (!platform || !isPostUrl(url) || seen.has(url) || !BUSINESS_HINT.test(title)) continue; // business pages only
    const raw = decodeEntities(String(r?.snippet ?? r?.description ?? ""));
    const snippet = stripIdentity(raw);
    if (snippet.length < 40) continue;
    seen.add(url);
    const d = r?.date ?? r?.page_age ?? null;
    out.push({ platform, url, title, snippet, date: d && !Number.isNaN(Date.parse(String(d))) ? new Date(String(d)).toISOString() : null, raw });
  }
  return out;
}

/* ------------------------------ leads (consent-first) ------------------------------ */
// A lead is a person named in a professional role, with business contact details the organisation itself
// published. Never a private individual, never a health detail, never contacted before consent.

export type LeadStatus = "not_contacted" | "consent_requested" | "consented" | "declined" | "unsubscribed";
export const LEAD_STATUSES: LeadStatus[] = ["not_contacted", "consent_requested", "consented", "declined", "unsubscribed"];
export const LEAD_RETENTION_DAYS = 90;

const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|rediffmail|icloud|aol|proton|protonmail|msn)\./i;
const PRO_ROLE = /\b(founder|co-?founder|owner|proprietor|partner|managing director|md\b|ceo|cfo|coo|cmo|chairman|chairperson|president|vice president|vp\b|director|head of|head,|chief|general manager|gm\b|manager|dermatologist|cosmetologist|trichologist|plastic surgeon|consultant|doctor|dr\.?|medical director|procurement|sales head|distributor|brand manager)\b/i;
const HEALTH_WORD = /\b(acne|pimple|eczema|psoriasis|vitiligo|melasma|pigmentation|rash|fungal|ringworm|scabies|alopecia|hair loss|hair fall|patient|diagnos\w*|suffer\w*|my skin|his skin|her skin|condition)\b/i;

/** Work email only: free-mail addresses are personal. */
export const isBusinessEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) && !FREE_MAIL.test(email);

export interface LeadCandidate { name: string; role: string; company: string; sentence: string }

/** A lead needs a real name, a professional role, an organisation, and a sentence with no health detail. */
export function leadRejection(c: Partial<LeadCandidate>): string | null {
  const name = String(c.name ?? "").trim();
  if (name.split(/\s+/).filter(Boolean).length < 2) return "no full name";
  if (!PRO_ROLE.test(String(c.role ?? ""))) return "no professional role";
  if (!String(c.company ?? "").trim()) return "no organisation";
  if (HEALTH_WORD.test(`${c.sentence ?? ""} ${c.role ?? ""}`)) return "mentions a health detail";
  return null;
}

export function retentionDate(now = Date.now(), days = LEAD_RETENTION_DAYS): string {
  return new Date(now + days * 86400_000).toISOString();
}

/** Exports and sends need consent and no suppression. */
export function canContact(status: LeadStatus, email: string | null, suppressed: Set<string>): boolean {
  if (status !== "consented") return false;
  const e = (email ?? "").toLowerCase();
  return !(e && (suppressed.has(e) || suppressed.has(e.split("@")[1] ?? "")));
}

/** Leads past retention without consent are deleted. */
export const isExpired = (status: LeadStatus, retainUntil: string, now = Date.now()) => status !== "consented" && new Date(retainUntil).getTime() < now;

/** The permission request a person sends. It asks; it does not market. */
export function consentRequestText(lead: { name: string; company: string; source_site: string | null }, sender: string): string {
  return `Subject: May we stay in touch? (${sender})\n\nHello ${lead.name.split(" ")[0]},\n\nWe came across your name in connection with ${lead.company}${lead.source_site ? ` on ${lead.source_site}` : ""}. We would like to send you occasional business updates relevant to your work.\n\nMay we do that? Reply YES to agree. If not, reply NO or ignore this email and we will delete your details within 90 days. You can ask us at any time to remove your details.\n\nThank you,\n${sender}`;
}

/* ------------------------------ intent (max 5 words) ------------------------------ */

const PATIENT_WORD = /\b(patients?|suffer\w*|diagnos\w*|my|his|her|their skin)\b/i;

/** At most 5 words, no identity, no patient wording. Returns "" when nothing usable is left. */
export function cleanIntent(raw: string): string {
  const t = stripIdentity(String(raw || "")).replace(/["“”'`*_]/g, "").replace(/[.:;,!?-]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t || PATIENT_WORD.test(t)) return "";
  const words = t.split(" ").slice(0, 5);
  return words.join(" ");
}

/** Rule-based intent used when the AI gives nothing usable. Always 5 words or fewer. */
export function intentRules(section: string, title: string, detail = ""): string {
  const t = `${title} ${detail}`.toLowerCase();
  if (section === "market") {
    const list = detail.split(":")[1]?.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2) ?? [];
    return cleanIntent(list.length ? `Offers ${list.join(", ")}` : "Operates in this market");
  }
  if (/\b(layoff|job cuts|retrench)/.test(t)) return "Cutting jobs";
  if (/\b(hiring|recruit|appoints?|joins as|new (ceo|md|head))/.test(t)) return "Hiring or appointing staff";
  if (/\b(price (hike|increase|rise)|raises? prices?)/.test(t)) return "Raising prices";
  if (/\b(expan|new (store|stores|outlet|clinic|plant)|opens?\b)/.test(t)) return "Expanding presence";
  if (/\b(launch|introduc|unveil|new (product|variant))/.test(t)) return "Launching new product";
  if (/\b(revenue|profit|margin|results|growth)/.test(t)) return "Reporting business results";
  if (/\b(offer|discount|book|appointment|consultation|treatment|package)/.test(t)) return "Promoting services";
  if (section === "skin") return "Skin concern trending";
  return "Sharing industry update";
}

/* ------------------------------ optional sources: Apify ------------------------------ */

/** Apify reads business websites and businesses' own public Facebook/Instagram posts. */
export const APIFY_ENABLED = true;

export function apifyOption(token?: string | null): { configured: boolean; enabled: boolean } {
  const configured = !!token?.trim();
  return { configured, enabled: APIFY_ENABLED && configured };
}

export const APIFY_ACTORS = { sites: "vdrmota~contact-info-scraper", facebook: "apify~facebook-posts-scraper", instagram: "apify~instagram-post-scraper" };
export const APIFY_LIMITS = { businesses: 8, pagesPerSite: 5, pages: 5, postsPerPage: 3, days: 30, top: 5, perBusiness: 2 };

/** Spending cap sent with each run. The website scraper refuses a cap below $0.50; the page limits keep its real cost lower. */
export const APIFY_MAX_USD: Record<keyof typeof APIFY_ACTORS, number> = { sites: 0.5, facebook: 0.1, instagram: 0.1 };

export interface ApifyBusiness { domain: string; name: string; city: string | null; places: string[] }
export interface ApifySite extends ApifyBusiness { emails: string[]; phones: string[]; facebook: string | null; instagram: string | null }
export interface ApifyPost { platform: "facebook" | "instagram"; url: string; text: string; date: string | null; likes: number; comments: number; business: string; domain: string; city: string | null }
export interface ApifySignal { key: string; platform: "facebook" | "instagram" | "web"; business: string; detail: string; score: number; tier: RegionConfidence; link: string; domain: string; date: string | null }

const businessTier = (b: { city: string | null; places?: string[] }) => regionConfidence(`${b.city ?? ""} ${(b.places ?? []).join(" ")}`);

/** Nearest region first. */
export function pickApifyBusinesses<T extends ApifyBusiness>(rows: T[], max = APIFY_LIMITS.businesses): T[] {
  const rank = (b: T) => REGION_TIERS.indexOf(businessTier(b));
  return rows.filter((r) => r.domain && r.name).sort((a, b) => rank(a) - rank(b)).slice(0, max);
}

export const apifySiteInput = (domains: string[]) => ({
  startUrls: domains.map((d) => ({ url: `https://${d}/` })),
  maxDepth: 1, maxRequestsPerStartUrl: APIFY_LIMITS.pagesPerSite, maxRequests: domains.length * APIFY_LIMITS.pagesPerSite,
  sameDomain: true, mergeContacts: true, considerChildFrames: false, maximumLeadsEnrichmentRecords: 0, proxyConfig: { useApifyProxy: true },
});
export const apifyFacebookInput = (urls: string[]) => ({ startUrls: urls.map((url) => ({ url })), resultsLimit: APIFY_LIMITS.postsPerPage, onlyPostsNewerThan: `${APIFY_LIMITS.days} days`, captionText: false });
export const apifyInstagramInput = (usernames: string[]) => ({ username: usernames, resultsLimit: APIFY_LIMITS.postsPerPage, onlyPostsNewerThan: `${APIFY_LIMITS.days} days`, skipPinnedPosts: true, dataDetailLevel: "basicData" });

/** A business page link, not a share button, post, group or person listing. */
export function facebookPageUrl(link: string): string | null {
  try {
    const u = new URL(link);
    if (!/(^|\.)facebook\.com$/i.test(u.hostname)) return null;
    const seg = u.pathname.split("/").filter(Boolean);
    if (seg[0] === "pages" && seg.length >= 2) return `https://www.facebook.com/${seg.join("/")}`;
    if (seg.length !== 1 || /^(sharer|sharer\.php|share|share\.php|plugins|tr|dialog|groups|people|profile\.php|watch|reel|events|hashtag|login|policy\.php|privacy)$/i.test(seg[0])) return null;
    return `https://www.facebook.com/${seg[0]}`;
  } catch { return null; }
}
export function instagramUsername(link: string): string | null {
  try {
    const u = new URL(link);
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
    const first = u.pathname.split("/").filter(Boolean)[0];
    return !first || /^(p|reel|reels|explore|stories|accounts|share|tv)$/i.test(first) || !/^[\w.]+$/.test(first) ? null : first.toLowerCase();
  } catch { return null; }
}

// deno-lint-ignore no-explicit-any
export function mapApifySites(items: any[], businesses: ApifyBusiness[]): ApifySite[] {
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  return businesses.map((b) => {
    const hit = items.filter((i) => domainOf(String(i?.originalStartUrl ?? i?.domain ?? "")) === b.domain || String(i?.domain ?? "") === b.domain);
    const all = (k: string) => hit.flatMap((i) => list(i?.[k]));
    return {
      ...b,
      emails: [...new Set(all("emails").map((e) => e.toLowerCase()).filter(isBusinessEmail))].slice(0, 2),
      phones: [...new Set(all("phones"))].slice(0, 2),
      facebook: all("facebooks").map(facebookPageUrl).find(Boolean) ?? null,
      instagram: all("instagrams").map(instagramUsername).find(Boolean) ?? null,
    };
  });
}

const PATIENT_STORY = /\b(my (skin|acne|hair|face)|our patient|patient (story|review|testimonial|diary)|testimonial|before\s*(and|&|\/|-)\s*after|diagnosed)\b/i;

/** Keeps only the post text, link, date and counts. Authors, commenters, tags and images are never read. */
// deno-lint-ignore no-explicit-any
export function mapApifyPosts(platform: "facebook" | "instagram", items: any[], sites: ApifySite[], now = new Date()): ApifyPost[] {
  const out: ApifyPost[] = [];
  for (const i of items) {
    const from = [i?.inputUrl, i?.facebookUrl].map((v) => String(v ?? "").toLowerCase());
    const site = platform === "facebook"
      ? sites.find((s) => s.facebook && from.some((f) => f.replace(/\/+$/, "") === s.facebook!.toLowerCase()))
      : sites.find((s) => s.instagram && (String(i?.ownerUsername ?? "").toLowerCase() === s.instagram || from[0].replace(/\/+$/, "").split("/").pop() === s.instagram));
    const raw = String((platform === "facebook" ? i?.text : i?.caption) ?? "");
    const url = String(i?.url ?? "");
    if (!site || !raw.trim() || !/^https:\/\//.test(url) || PATIENT_STORY.test(raw)) continue;
    const stamp = new Date(platform === "facebook" ? (i?.time ?? (i?.timestamp ? Number(i.timestamp) * 1000 : NaN)) : i?.timestamp);
    const date = Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
    if (date && now.getTime() - stamp.getTime() > APIFY_LIMITS.days * 86_400_000) continue;
    const text = stripIdentity(raw.replace(/\s+/g, " ")).slice(0, 220).trim();
    if (!text) continue;
    const count = (v: unknown) => Math.max(0, Number(v) || 0);
    out.push({ platform, url, text, date, likes: count(platform === "facebook" ? i?.likes : i?.likesCount), comments: count(platform === "facebook" ? i?.comments : i?.commentsCount), business: site.name, domain: site.domain, city: site.city });
  }
  return out;
}

const OFFER_WORD = /\b(offer|discount|book|appointment|consultation|free|package|camp|launch|introducing|new|now open|limited)\b/i;

/** The best few: skin treatment words, offers, recency, engagement and region. Website contacts fill any gap. */
export function rankApify(posts: ApifyPost[], sites: ApifySite[], now = new Date()): ApifySignal[] {
  const regionPoints: Record<string, number> = { mangalore: 10, udupi: 8, karnataka: 4 };
  const scored: ApifySignal[] = posts.map((p) => {
    const t = p.text.toLowerCase();
    const treatments = MARKET_CONFIG.treatments.filter((w) => t.includes(w)).length;
    const age = p.date ? (now.getTime() - new Date(p.date).getTime()) / 86_400_000 : 99;
    const tier = businessTier(p);
    const score = 30 + Math.min(32, treatments * 8) + (OFFER_WORD.test(t) ? 12 : 0) + (age <= 7 ? 15 : age <= 14 ? 8 : 0) + Math.min(10, Math.round(Math.log2(1 + p.likes + p.comments * 2))) + (regionPoints[tier] ?? 0);
    return { key: "", platform: p.platform, business: p.business, detail: p.text, score: Math.min(100, score), tier, link: p.url, domain: p.domain, date: p.date };
  }).sort((a, b) => b.score - a.score);
  const used = new Map<string, number>();
  const top: ApifySignal[] = [];
  const seen = new Set<string>();
  for (const s of scored) {
    if (top.length >= APIFY_LIMITS.top) break;
    if (seen.has(s.link) || (used.get(s.domain) ?? 0) >= APIFY_LIMITS.perBusiness) continue;
    seen.add(s.link); used.set(s.domain, (used.get(s.domain) ?? 0) + 1); top.push(s);
  }
  for (const w of sites) {
    if (top.length >= APIFY_LIMITS.top) break;
    const contact = [w.emails[0], w.phones[0]].filter(Boolean).join(" · ");
    if (!contact || used.has(w.domain)) continue;
    used.set(w.domain, 1);
    const tier = businessTier(w);
    top.push({ key: "", platform: "web", business: w.name, detail: `Published contact: ${contact}`, score: 30 + (regionPoints[tier] ?? 0), tier, link: `https://${w.domain}/`, domain: w.domain, date: null });
  }
  return top.map((s, i) => ({ ...s, key: `a${i}-${s.domain}` }));
}
