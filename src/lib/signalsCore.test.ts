import { describe, expect, it } from "vitest";
import {
  dedupeItems, guardrailReason, isSafePublicUrl, htmlToText, mergeAndRank, parseFeed, pickCandidates, publisherTier, quoteInText, withinDays,
  REGION_TIERS, APIFY_MAX_USD, apifyOption, facebookPageUrl, instagramUsername, mapApifyPosts, mapApifySites, pickApifyBusinesses, rankApify, cleanIntent, intentRules, leadRejection, isBusinessEmail, canContact, isExpired, retentionDate, consentRequestText, isPostUrl, parsePostHits, buildPostQueries, classifyBusiness, candidatesFrom, extractPublishedContacts, homeDomainOf, parseSearchResults, buildSearchRequest, robotsAllows, searchQueries, MARKET_CONFIG,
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

  it("separates Udupi and South India from Mangalore, Karnataka and India", () => {
    expect(regionConfidence("Manipal dermatologists see rise in acne")).toBe("udupi");
    expect(regionConfidence("Skin clinics in Chennai and Kerala expand")).toBe("south_india");
    expect(regionConfidence("Udupi and Mangaluru clinics")).toBe("mangalore");
    expect(REGION_TIERS).toEqual(["mangalore", "udupi", "karnataka", "south_india", "india"]);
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

describe("skin market map", () => {
  it("keeps a business's own domain and drops directories, social and news hosts", () => {
    expect(homeDomainOf("https://www.dermacarecentre.in/about")).toBe("dermacarecentre.in");
    for (const u of ["https://www.practo.com/mangalore/dermatologist", "https://www.justdial.com/x", "https://instagram.com/clinic", "https://www.thehindu.com/a", "https://kmc.edu", "https://x.com/a"]) expect(homeDomainOf(u)).toBeNull();
  });
  it("turns search results into one candidate per own domain", () => {
    const c = candidatesFrom([
      { url: "https://www.practo.com/a", title: "Practo" },
      { url: "https://glowskin.in/", title: "Glow Skin Clinic | Mangaluru" },
      { url: "https://glowskin.in/acne", title: "Acne" },
    ], "skin clinic in Mangaluru Karnataka");
    expect(c).toEqual([{ domain: "glowskin.in", name: "Glow Skin Clinic", query: "skin clinic in Mangaluru Karnataka" }]);
  });
  it("reads each provider's response shape", () => {
    expect(parseSearchResults("serper", { organic: [{ link: "https://a.in", title: "A" }] })).toEqual([{ url: "https://a.in", title: "A" }]);
    expect(parseSearchResults("brave", { web: { results: [{ url: "https://b.in", title: "B" }] } })).toHaveLength(1);
    expect(parseSearchResults("tinyfish", { results: [{ url: "https://c.in", title: "C" }] })).toHaveLength(1);
    expect(parseSearchResults("tinyfish", null)).toEqual([]);
    expect(buildSearchRequest("serper", "q", "k").init.headers["X-API-KEY"]).toBe("k");
    expect(buildSearchRequest("tinyfish", "q", "k").url).toContain("location=IN");
  });
  it("respects robots.txt: longest rule wins, allow wins ties", () => {
    const txt = "User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/public\n";
    expect(robotsAllows(txt, "/")).toBe(true);
    expect(robotsAllows(txt, "/private/x")).toBe(false);
    expect(robotsAllows(txt, "/private/public/a")).toBe(true);
    expect(robotsAllows("User-agent: *\nDisallow: /", "/about")).toBe(false);
    expect(robotsAllows(null, "/x")).toBe(true);
  });
  it("spreads a capped run across the list and skips recent queries", () => {
    const all = searchQueries(MARKET_CONFIG.categories, MARKET_CONFIG.cities, 1000);
    expect(all).toHaveLength(90);
    const few = searchQueries(MARKET_CONFIG.categories, MARKET_CONFIG.cities, 10);
    expect(few.length).toBeLessThanOrEqual(10);
    expect(new Set(few.map((q) => q.split(" in ")[1])).size).toBeGreaterThan(3);
    expect(searchQueries(["a"], ["B"], 5, new Set(["a in b karnataka"]))).toEqual([]);
  });
  it("classifies a Mangaluru skin clinic and rejects off-topic or large sites", () => {
    const clinic = "Glow Skin Clinic Mangaluru. Our dermatologists Dr. Asha Rao and Dr. Vivek Shetty offer acne treatment, laser hair removal, pigmentation and PRP. Book an appointment for a consultation at our clinic in Mangalore, Karnataka.";
    const c = classifyBusiness(clinic);
    expect(c.keep).toBe(true);
    expect(c.type).toBe("clinic");
    expect(c.treatments).toEqual(expect.arrayContaining(["acne", "laser hair removal", "pigmentation", "prp"]));
    expect(c.doctors).toBe(2);
    expect(classifyBusiness("Best pizza in Mangalore. Order now.").why_not).toBe("not about skin");
    expect(classifyBusiness("Skin clinic laser acne botox peel facial. Chennai only.").why_not).toBe("no Karnataka place named");
    expect(classifyBusiness(clinic + " Listed on NSE: ABC. Annual report. 300+ clinics.").big).toBe(true);
  });
  it("collects only published contacts and titled doctors", () => {
    const html = '<a href="mailto:Info@Glowskin.in">mail</a><a href="tel:+91 824 2456789">call</a><p>Dr. Asha Rao, Consultant Dermatologist</p><p>Contact: sentry@sentry.io logo@2x.png</p>';
    const r = extractPublishedContacts(html);
    expect(r.emails).toEqual(["info@glowskin.in"]);
    expect(r.phones).toEqual(["+91 824 2456789"]);
    expect(r.leaders[0]).toMatchObject({ name: "Dr. Asha Rao" });
  });
});

describe("direct public posts", () => {
  it("accepts single posts and rejects profiles", () => {
    expect(isPostUrl("https://instagram.com/p/C8L-t9FMDOV")).toBe(true);
    expect(isPostUrl("https://www.instagram.com/reel/DctK00OysOS/")).toBe(true);
    expect(isPostUrl("https://instagram.com/dr.prajnashetty.skin")).toBe(false);
    expect(isPostUrl("https://linkedin.com/in/snigdhahegde")).toBe(false);
    expect(isPostUrl("https://www.linkedin.com/posts/acme-foods_hiring-activity-123")).toBe(true);
    expect(isPostUrl("https://www.facebook.com/glowclinic/posts/123")).toBe(true);
  });
  it("keeps only business-page posts and strips handles, phones and links", () => {
    const hits = parsePostHits("tinyfish", { results: [
      { url: "https://instagram.com/p/AAA", title: "Glow Skin Clinic (@glowskin) • Instagram photo", snippet: "Acne and pigmentation treatment with laser. Book now on 9876543210 #acne #mangalore @glowskin https://glow.in", date: "2026-11-03T12:51:53Z" },
      { url: "https://instagram.com/p/BBB", title: "Ravi Kumar on Instagram", snippet: "My acne is terrible and nothing seems to work for me this year at all", date: null },
      { url: "https://instagram.com/glowskin", title: "Glow Skin Clinic", snippet: "Acne and pigmentation treatment with laser, book your appointment today", date: null },
    ] });
    expect(hits).toHaveLength(1);
    expect(hits[0].platform).toBe("instagram");
    expect(hits[0].snippet).not.toMatch(/9876|@glow|https|#/);
    expect(hits[0].raw).toContain("#mangalore");
  });
  it("covers all three platforms in a capped run and keeps news and direct cards apart", () => {
    const qs = buildPostQueries("skin", 6);
    expect(new Set(qs.map((q) => q.platform)).size).toBe(3);
    const base = { topic: "Acne & breakouts", platform: "instagram" as const, published: null, region: "mangalore" as const, evidence: "acne treatment with laser for pigmentation and scars" };
    const cards = buildBuzz([{ ...base, link: "https://a.com/1", domain: "a.com" }, { ...base, source: "direct" as const, link: "https://instagram.com/p/1", domain: "instagram.com" }]);
    expect(cards.map((c) => c.source).sort()).toEqual(["direct", "news"]);
  });
});

describe("leads: consent first", () => {
  it("needs a full name, a professional role, an organisation and no health detail", () => {
    const ok = { name: "Asha Rao", role: "Managing Director", company: "Sri Ganesh Foods", sentence: "Asha Rao, MD of Sri Ganesh Foods, said hiring will double." };
    expect(leadRejection(ok)).toBeNull();
    expect(leadRejection({ ...ok, name: "Asha" })).toBe("no full name");
    expect(leadRejection({ ...ok, role: "customer" })).toBe("no professional role");
    expect(leadRejection({ ...ok, company: "" })).toBe("no organisation");
    expect(leadRejection({ ...ok, sentence: "Asha Rao said her acne got better" })).toBe("mentions a health detail");
  });
  it("keeps work emails only", () => {
    expect(isBusinessEmail("info@sriganesh.in")).toBe(true);
    expect(isBusinessEmail("asha@gmail.com")).toBe(false);
    expect(isBusinessEmail("not-an-email")).toBe(false);
  });
  it("blocks contact without consent or when suppressed", () => {
    const sup = new Set(["blocked.com", "no@x.in"]);
    expect(canContact("not_contacted", "a@b.in", sup)).toBe(false);
    expect(canContact("consent_requested", "a@b.in", sup)).toBe(false);
    expect(canContact("consented", "a@b.in", sup)).toBe(true);
    expect(canContact("consented", "a@blocked.com", sup)).toBe(false);
    expect(canContact("consented", "no@x.in", sup)).toBe(false);
  });
  it("expires unconsented leads after retention and drafts an asking message", () => {
    const now = Date.parse("2026-12-24T00:00:00Z");
    expect(isExpired("not_contacted", retentionDate(now - 100 * 86400_000), now)).toBe(true);
    expect(isExpired("consented", retentionDate(now - 100 * 86400_000), now)).toBe(false);
    expect(isExpired("declined", retentionDate(now), now)).toBe(false);
    const txt = consentRequestText({ name: "Asha Rao", company: "Sri Ganesh Foods", source_site: "Mint" }, "KVP team");
    expect(txt).toContain("May we stay in touch");
    expect(txt).toContain("90 days");
  });
});

describe("intent labels", () => {
  it("caps at five words, strips identity and rejects patient wording", () => {
    expect(cleanIntent("Hiring sales staff in Bengaluru for new stores.")).toBe("Hiring sales staff in Bengaluru");
    expect(cleanIntent("Promoting laser offers @glowskin 9876543210")).toBe("Promoting laser offers");
    expect(cleanIntent("Patient seeking acne cure")).toBe("");
    expect(cleanIntent("")).toBe("");
  });
  it("falls back to short rule-based intents", () => {
    expect(intentRules("market", "Vish Skin Clinic", "clinic: prp, botox, mole removal")).toBe("Offers prp, botox");
    expect(intentRules("news", "XYZ Foods to double hiring this year", "")).toBe("Hiring or appointing staff");
    expect(intentRules("news", "Brand plans price hike next month", "")).toBe("Raising prices");
    expect(intentRules("skin", "Acne & breakouts", "")).toBe("Skin concern trending");
    for (const x of ["layoffs at plant", "new store opens", "launches serum", "random"]) expect(intentRules("news", x).split(" ").length).toBeLessThanOrEqual(5);
  });
});

describe("Apify source", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  const biz = [
    { domain: "far.in", name: "Far Clinic", city: "Pune", places: [] },
    { domain: "glow.in", name: "Glow Clinic", city: "Mangaluru", places: ["mangaluru"] },
  ];
  const sites = mapApifySites([{ originalStartUrl: "https://glow.in/", domain: "glow.in", emails: ["info@glow.in", "someone@gmail.com"], phones: ["+91 824 000000"], facebooks: ["https://www.facebook.com/sharer/sharer.php?u=x", "https://facebook.com/glowclinic"], instagrams: ["https://instagram.com/p/abc", "https://instagram.com/Glow.Clinic/"] }], biz);
  const glow = sites[1];

  it("is on only when a key is added", () => {
    expect(apifyOption(undefined)).toEqual({ configured: false, enabled: false });
    expect(apifyOption("token")).toEqual({ configured: true, enabled: true });
  });
  it("sends a spending cap each scraper will accept", () => {
    // minimums published by Apify for these three scrapers
    expect(APIFY_MAX_USD.sites).toBeGreaterThanOrEqual(0.5);
    expect(APIFY_MAX_USD.facebook).toBeGreaterThanOrEqual(0.0062);
    expect(APIFY_MAX_USD.instagram).toBeGreaterThanOrEqual(0.005);
  });
  it("reads only business pages and business emails", () => {
    expect(pickApifyBusinesses(biz)[0].domain).toBe("glow.in");
    expect(glow.facebook).toBe("https://www.facebook.com/glowclinic");
    expect(glow.instagram).toBe("glow.clinic");
    expect(glow.emails).toEqual(["info@glow.in"]);
    expect(facebookPageUrl("https://facebook.com/groups/123")).toBeNull();
    expect(instagramUsername("https://instagram.com/reel/x")).toBeNull();
  });
  it("keeps post text only, without identity, patient stories or old posts", () => {
    const posts = mapApifyPosts("instagram", [
      { ownerUsername: "glow.clinic", url: "https://instagram.com/p/1", caption: "Laser and PRP offer this week, call 9876543210 @friend", timestamp: "2026-12-20T00:00:00Z", likesCount: 12, latestComments: [{ ownerUsername: "private", text: "hi" }] },
      { ownerUsername: "glow.clinic", url: "https://instagram.com/p/2", caption: "Before and after: our patient's acne", timestamp: "2026-12-20T00:00:00Z" },
      { ownerUsername: "glow.clinic", url: "https://instagram.com/p/3", caption: "Old news", timestamp: "2026-09-01T00:00:00Z" },
      { ownerUsername: "stranger", url: "https://instagram.com/p/4", caption: "Unrelated" },
    ], sites, now);
    expect(posts).toHaveLength(1);
    expect(posts[0].text).not.toMatch(/9876543210|@friend/);
    expect(JSON.stringify(posts)).not.toContain("private");
  });
  it("returns at most five, two per business, with website contacts filling gaps", () => {
    const mk = (n: number) => ({ platform: "facebook" as const, url: `https://facebook.com/x/${n}`, text: "New laser offer", date: now.toISOString(), likes: n, comments: 0, business: "Glow Clinic", domain: "glow.in", city: "Mangaluru" });
    const top = rankApify([mk(1), mk(2), mk(3)], sites, now);
    expect(top.filter((x) => x.domain === "glow.in")).toHaveLength(2);
    expect(top.length).toBeLessThanOrEqual(5);
    expect(rankApify([], sites, now).map((x) => x.platform)).toEqual(["web"]);
  });
});
