import { describe, expect, it } from "vitest";
import {
  dedupeItems, guardrailReason, isSafePublicUrl, htmlToText, mergeAndRank, parseFeed, pickCandidates, publisherTier, quoteInText, withinDays,
  type FeedItem, type RawSignal,
} from "../../supabase/functions/_shared/signals-core";

const rss = `<rss><channel>
<item><title><![CDATA[Godrej CEO flags margin pressure & slow growth]]></title><link>https://www.livemint.com/a1</link><description><![CDATA[<p>Volume growth is sluggish.</p>]]></description><pubDate>Tue, 15 Dec 2026 16:32:57 +0530</pubDate></item>
<item><title>No link here</title></item>
<item><title>Godrej CEO flags margin pressure and slow growth</title><link>https://example.com/dup</link><pubDate>Tue, 15 Dec 2026 10:00:00 +0530</pubDate></item>
</channel></rss>`;

describe("feed parsing", () => {
  it("parses items, strips markup, skips items without a link", () => {
    const items = parseFeed(rss, "Mint");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "Godrej CEO flags margin pressure & slow growth", domain: "livemint.com", summary: "Volume growth is sluggish." });
    expect(items[0].published).toMatch(/^2026-12-15/);
  });
  it("de-duplicates repeated stories", () => {
    expect(dedupeItems(parseFeed(rss, "x"))).toHaveLength(1);
  });
  it("filters by age and relevance", () => {
    const items = parseFeed(rss, "x");
    expect(withinDays(items, 1, new Date("2026-12-30").getTime())).toHaveLength(0);
    const pick = pickCandidates(items, ["margin pressure", "ceo"], 5);
    expect(pick.length).toBeGreaterThan(0);
    expect(pickCandidates(items, ["unrelated"], 5)).toHaveLength(0);
  });
});

describe("evidence check", () => {
  const text = "The MD said, “Volume growth has been sluggish for three quarters now”, adding that costs are rising.";
  it("accepts a real quote regardless of case and punctuation", () => {
    expect(quoteInText("volume growth has been sluggish for three quarters now", text)).toBe(true);
  });
  it("rejects invented or too-short quotes", () => {
    expect(quoteInText("revenue fell by forty percent last year overall", text)).toBe(false);
    expect(quoteInText("costs are rising", text)).toBe(false);
  });
  it("turns html into text without scripts", () => {
    expect(htmlToText("<html><script>x()</script><body><p>Hello &amp; welcome</p></body></html>")).toBe("Hello & welcome");
  });
});

describe("reliability", () => {
  const sig = (o: Partial<RawSignal> = {}): RawSignal & { published: string | null } => ({
    headline: "h", company: "Godrej Consumer", person: "Sudhir Sitapati", designation: "MD & CEO", region: "India",
    pain_point: "sluggish volume growth in urban demand", evidence: "e", link: "https://www.livemint.com/a1", published: new Date().toISOString(), ...o,
  });
  it("classifies publishers", () => {
    expect(publisherTier("www.livemint.com")).toBe("high");
    expect(publisherTier("livemint.com")).toBe("high");
    expect(publisherTier("inc42.com")).toBe("medium");
    expect(publisherTier("randomblog.xyz")).toBe("unknown");
  });
  it("scores corroborated, named, recent signals highest and ranks them first", () => {
    const strong = [sig(), sig({ link: "https://www.business-standard.com/b" }), sig({ link: "https://www.thehindu.com/c" })];
    const weak = [sig({ company: "Tiny Foods", person: null, designation: null, pain_point: "margin squeeze on packs", link: "https://randomblog.xyz/z" })];
    const ranked = mergeAndRank([...weak, ...strong]);
    expect(ranked[0].company).toBe("Godrej Consumer");
    expect(ranked[0].reliability).toBe("high");
    expect(ranked[0].sources).toHaveLength(3);
    expect(ranked[1].reliability).not.toBe("high");
  });
  it("returns at most the requested number", () => {
    const many = Array.from({ length: 15 }, (_, i) => sig({ company: `Co ${i}`, pain_point: `unique problem number ${i} here`, link: `https://www.livemint.com/${i}` }));
    expect(mergeAndRank(many, 10)).toHaveLength(10);
  });
});

describe("guardrail", () => {
  it("blocks requests for private people's contact details", () => {
    expect(guardrailReason("profiles of influencers getting married next week with phone numbers from instagram")).not.toBeNull();
    expect(guardrailReason("scrape linkedin profiles and emails")).not.toBeNull();
  });
  it("allows business signal requests", () => {
    expect(guardrailReason("South Indian FMCG companies whose MD spoke about margin pressure")).toBeNull();
  });
});

describe("safe urls", () => {
  it("allows public sites and blocks internal addresses", () => {
    expect(isSafePublicUrl("https://inc42.com/feed/")).toBe(true);
    for (const bad of ["http://localhost/x", "http://127.0.0.1/x", "http://192.168.1.5/", "http://169.254.169.254/latest", "file:///etc/passwd", "https://user:pw@example.com/", "http://intranet/feed", "https://[::1]/"]) expect(isSafePublicUrl(bad)).toBe(false);
  });
});

import {
  buildTrends, regionConfidence, sentimentCounts, seasonNote, skinGuardrailReason, skinTopicsIn, stripIdentity, trendDirection,
  type TrendLabel,
} from "../../supabase/functions/_shared/signals-core";

describe("skin trends", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  const day = (n: number) => new Date(now - n * 86400_000).toISOString();

  it("refuses requests to identify or contact people with skin problems", () => {
    expect(skinGuardrailReason("give me names and phone numbers of women with acne in Mangalore")).toBeTruthy();
    expect(skinGuardrailReason("find people who posted about pigmentation on instagram")).toBeTruthy();
    expect(skinGuardrailReason("which skin concerns are rising in Mangalore this month")).toBeNull();
  });

  it("strips handles, links, emails and phone numbers", () => {
    const out = stripIdentity("Ask @priya_k or mail a.b@x.com, call +91 98765 43210, see https://t.co/x #acne");
    expect(out).not.toMatch(/@|https|\d{5}|priya/);
    expect(out).toContain("Ask");
  });

  it("matches topics on whole words only", () => {
    expect(skinTopicsIn("Doctors warn of fungal infections this monsoon")).toContain("Fungal & skin infections");
    expect(skinTopicsIn("The restaurant tanned nothing")).toEqual([]);
  });

  it("scores region from place words and local feeds", () => {
    expect(regionConfidence("Dermatologists in Mangaluru report more cases")).toBe("mangalore");
    expect(regionConfidence("Bengaluru clinics see acne rise")).toBe("karnataka");
    expect(regionConfidence("Acne rises in teens")).toBe("india");
    expect(regionConfidence("Acne rises in teens", true)).toBe("mangalore");
  });

  it("counts sentiment and calls direction only with enough data", () => {
    expect(sentimentCounts(["worried", "worried", "positive"])).toEqual({ worried: 2, frustrated: 0, neutral: 0, positive: 1 });
    expect(trendDirection([day(1), day(2)], 30, now)).toBe("steady");
    expect(trendDirection([day(1), day(2), day(3), day(4), day(5), day(25)], 30, now)).toBe("rising");
    expect(trendDirection([day(2), day(26), day(27), day(28), day(29), day(25)], 30, now)).toBe("falling");
  });

  it("gives a monsoon fungal note", () => { expect(seasonNote("Fungal & skin infections", 7)).toMatch(/Monsoon/); });

  it("builds ranked trends and caps tiny samples at Low", () => {
    const mk = (topic: string, n: number, region: TrendLabel["region"], domain: string): TrendLabel[] =>
      Array.from({ length: n }, (_, i) => ({ topic, tone: "worried" as const, published: day(i + 1), link: `https://${domain}/a${i}`, domain, evidence: `quote number ${i} with @someone`, region }));
    const trends = buildTrends([...mk("Fungal & skin infections", 5, "mangalore", "thehindu.com"), ...mk("Acne & breakouts", 1, "india", "x.com")], 30, now);
    expect(trends[0].topic).toBe("Fungal & skin infections");
    expect(trends[0].region).toBe("mangalore");
    expect(trends[0].examples.join(" ")).not.toMatch(/@/);
    const small = trends.find((t) => t.topic === "Acne & breakouts")!;
    expect(small.reliability).toBe("low");
  });

  it("counts the news/blog mix and caps blog-only trends below High", () => {
    const blog: TrendLabel[] = Array.from({ length: 9 }, (_, i) => ({
      topic: "Acne & breakouts", tone: "worried" as const, published: day(i + 1), link: `https://site${i % 4}.medium.com/p${i}`, domain: `site${i % 4}.medium.com`,
      evidence: "a quote", region: "mangalore" as const, kind: "blog" as const,
    }));
    const [t] = buildTrends(blog, 30, now);
    expect(t.mix).toEqual({ news: 0, blog: 9 });
    expect(t.score).toBeLessThanOrEqual(69);
    expect(t.reliability).not.toBe("high");
    const withNews = buildTrends([...blog, { ...blog[0], link: "https://www.thehindu.com/x", domain: "thehindu.com", kind: "news" }], 30, now)[0];
    expect(withNews.mix).toEqual({ news: 1, blog: 9 });
    expect(withNews.score).toBeGreaterThan(t.score);
  });
});

import { buildBuzz, buzzTopics, detectPlatform, looksLikeNamesPerson, platformInQuoteContext, type BuzzLabel } from "../../supabase/functions/_shared/signals-core";

describe("social buzz via news", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  const day = (n: number) => new Date(now - n * 86400_000).toISOString();

  it("detects platforms by whole word", () => {
    expect(detectPlatform("She announced the engagement on Instagram and LinkedIn")).toEqual(["instagram", "linkedin"]);
    expect(detectPlatform("The mix was extra spicy")).toEqual([]);
    expect(detectPlatform("He tweeted a photo")).toEqual(["x"]);
  });

  it("keeps a platform tag only when the platform is near the quote in the article", () => {
    const article = "A long intro about nothing. ".repeat(40) + "The couple shared their engagement photos on Instagram on Sunday evening. " + "Unrelated filler about cricket. ".repeat(60);
    expect(platformInQuoteContext(article, "The couple shared their engagement photos on Instagram on Sunday", "instagram")).toBe(true);
    // the quote is far from the only Instagram mention: tag dropped
    const far = "Instagram is mentioned here. " + "Padding text without the word. ".repeat(80) + "Doctors say acne is rising across the coast this monsoon season.";
    expect(platformInQuoteContext(far, "Doctors say acne is rising across the coast this monsoon season", "instagram")).toBe(false);
    expect(platformInQuoteContext(article, "The couple shared photos", "linkedin")).toBe(false);
  });

  it("spots quotes that name a person", () => {
    expect(looksLikeNamesPerson("Priya Sharma shared the news on Instagram")).toBe(true);
    expect(looksLikeNamesPerson("The announcement was shared on Instagram in Mangaluru on Sunday")).toBe(false);
  });

  it("builds cards without names or handles, withholds named quotes, and caps tabloid-only items", () => {
    const mk = (n: number, domain: string, evidence: string, platform: BuzzLabel["platform"] = "instagram"): BuzzLabel[] =>
      Array.from({ length: n }, (_, i) => ({ topic: "Engagements & wedding announcements", platform, published: day(i + 1), link: `https://${domain}/a${i}`, domain, evidence, region: "india" as const, role: "a film actor" }));
    const [card] = buildBuzz([...mk(4, "pinkvilla.com", "Priya Sharma announced it on Instagram with @priya_s"), ...mk(1, "hindustantimes.com", "the couple announced the engagement on Instagram this week")], now);
    expect(card.platform).toBe("instagram");
    expect(card.examples.join(" ")).not.toMatch(/Priya|@/);
    expect(card.examples).toContain("the couple announced the engagement on Instagram this week");
    expect(card.figure_role).toBe("a film actor");
    const tab = buildBuzz(mk(9, "pinkvilla.com", "the couple announced the engagement on Instagram today"), now)[0];
    expect(tab.reliability).not.toBe("high");
    expect(tab.quote_withheld).toBe(false);
  });

  it("offers the right topics for each scope", () => {
    expect(Object.keys(buzzTopics("weddings")).every((k) => !k.startsWith("Acne"))).toBe(true);
    expect(Object.keys(buzzTopics("skin"))).toContain("Acne & breakouts");
    expect(Object.keys(buzzTopics("both")).length).toBeGreaterThan(Object.keys(buzzTopics("skin")).length);
  });
});
