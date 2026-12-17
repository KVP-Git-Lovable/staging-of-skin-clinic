// Blog Agent: "Learn from my website". New function. It only READS a few public pages of one
// website (home, about, categories or services, blog) and asks the AI to describe the business,
// its customers, a tone, topic types and starter blog ideas. It writes nothing, saves nothing
// and never changes the website. Private and internal web addresses are never fetched.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DEFAULT_MODEL, openGuard } from "../_shared/blog-agent-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_BYTES = 1_500_000;
/** Private, local and internal addresses are never fetched. */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") && !h.includes(":")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) return h === "::1" || h === "::" || /^f[cd]/.test(h) || h.startsWith("fe80") || h.startsWith("::ffff:");
  return false;
}

async function checkUrl(u: URL): Promise<string | null> {
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Please use a web address that starts with https://";
  if (u.username || u.password) return "That web address cannot be used.";
  if (isPrivateHost(u.hostname)) return "That web address cannot be used.";
  try {
    // Block names that point to private addresses.
    const addrs = [
      ...(await Deno.resolveDns(u.hostname, "A").catch(() => [] as string[])),
      ...(await Deno.resolveDns(u.hostname, "AAAA").catch(() => [] as string[])),
    ];
    if (addrs.some((a) => isPrivateHost(a))) return "That web address cannot be used.";
  } catch {
    /* name lookup is a best-effort extra check */
  }
  return null;
}

/** Fetches text, follows up to 3 redirects (each one checked), reads at most MAX_BYTES. */
async function fetchText(start: URL, accept: string): Promise<{ text: string; url: URL }> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const bad = await checkUrl(url);
    if (bad) throw new Error(bad);
    const res = await fetch(url.href, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TrayiBlogAgent/1.0)", Accept: accept },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) throw new Error(`The page answered with an error (${res.status}).`);
    const reader = res.body?.getReader();
    if (!reader) return { text: "", url };
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.length;
    }
    try { await reader.cancel(); } catch { /* ignore */ }
    const all = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    return { text: new TextDecoder().decode(all), url };
  }
  throw new Error("The page sent us around in circles.");
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#38;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#8217;/g, "'");
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** Plain text of a page: title, description, headings, link names and paragraphs. */
export function pageText(html: string, max = 3500): string {
  const clean = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const strip = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const out: string[] = [];
  const title = clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (title) out.push(`Title: ${strip(title)}`);
  const desc = html.match(/<meta[^>]+name=["']description["'][^>]*>/i)?.[0].match(/content=["']([^"']*)["']/i)?.[1];
  if (desc) out.push(`Description: ${decode(desc)}`);
  for (const m of clean.matchAll(/<(h[1-3]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = strip(m[2]);
    if (t.length < (m[1] === "p" ? 40 : 3)) continue;
    out.push(m[1].startsWith("h") ? `# ${t}` : t);
    if (out.join("\n").length > max) break;
  }
  return out.join("\n").slice(0, max);
}

const WANTED = /about|story|who-we|our-|collection|categor|shop|product|service|treatment|catalog|blog|journal|article|news|learn|guide/i;

/** Same-site links worth reading, best first, at most `limit`. */
export function usefulLinks(html: string, base: URL, limit: number): URL[] {
  const seen = new Set<string>([base.href.replace(/\/$/, "")]);
  const scored: { u: URL; s: number }[] = [];
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (u.origin !== base.origin || !/^https?:$/.test(u.protocol)) continue;
    if (/\.(jpe?g|png|webp|gif|svg|pdf|zip|css|js)$/i.test(u.pathname)) continue;
    if (/cart|checkout|login|account|privacy|terms|policy|wishlist|tel:|mailto:/i.test(u.pathname)) continue;
    u.hash = ""; u.search = "";
    const key = u.href.replace(/\/$/, "");
    if (seen.has(key)) continue;
    const label = decode(m[2].replace(/<[^>]+>/g, " ")).trim();
    const s = (WANTED.test(u.pathname) ? 2 : 0) + (WANTED.test(label) ? 1 : 0);
    if (s === 0) continue;
    seen.add(key);
    scored.push({ u, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.u);
}

export interface SiteLink { text: string; path: string }

/** Same-site links with their words, for the link list and for blogs already on the site. */
export function siteLinks(html: string, base: URL): SiteLink[] {
  const seen = new Set<string>();
  const out: SiteLink[] = [];
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (u.origin !== base.origin || !/^https?:$/.test(u.protocol)) continue;
    if (/\.(jpe?g|png|webp|gif|svg|pdf|zip|css|js)$/i.test(u.pathname)) continue;
    if (/cart|checkout|login|account|privacy|terms|policy|wishlist/i.test(u.pathname)) continue;
    const text = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (text.length < 3 || text.length > 140) continue;
    const path = u.pathname.replace(/\/$/, "") || "/";
    if (path === "/" || seen.has(path)) continue;
    seen.add(path);
    out.push({ text, path });
  }
  return out;
}

/** Titles of blogs already on the site: links under a blog-like path, with a real title. */
export function blogTitles(links: SiteLink[]): string[] {
  const out: string[] = [];
  for (const l of links) {
    if (/(^|\/)(blogs?|journal|articles?|stories|posts?|news)\/[^/]+/i.test(l.path) && l.text.length >= 12 && !/^(read more|learn more|view all|continue reading)/i.test(l.text)) {
      if (!out.some((t) => t.toLowerCase() === l.text.toLowerCase())) out.push(l.text);
    }
  }
  return out.slice(0, 40);
}

/** Turns a CSS colour (hex, rgb, hsl, oklch, or shadcn-style "220 14% 96%") into #rrggbb. Anything else gives null. */
export function colourToHex(raw: string): string | null {
  const v = raw.trim().toLowerCase().replace(/!important/, "").trim();
  const to = (r: number, g: number, b: number, a = 1) => {
    const ch = (x: number) => Math.max(0, Math.min(255, Math.round((x * a + 1 * (1 - a)) * 255)));
    return `#${[r, g, b].map((x) => ch(x).toString(16).padStart(2, "0")).join("")}`;
  };
  const num = (x: string, scale = 1) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x) / scale);
  const alphaOf = (x?: string) => (x === undefined ? 1 : Math.max(0, Math.min(1, x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x))));
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    return `#${h.slice(0, 6)}`;
  }
  const hsl = (h: number, sat: number, l: number, a: number) => {
    const k = (n: number) => (n + h / 30) % 12;
    const f = (n: number) => l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return to(f(0), f(8), f(4), a);
  };
  let m = v.match(/^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) return to(num(m[1], 255), num(m[2], 255), num(m[3], 255), alphaOf(m[4]));
  m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) return hsl(parseFloat(m[1]), parseFloat(m[2]) / 100, parseFloat(m[3]) / 100, alphaOf(m[4]));
  m = v.match(/^([\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%$/);
  if (m) return hsl(parseFloat(m[1]), parseFloat(m[2]) / 100, parseFloat(m[3]) / 100, 1);
  m = v.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+|none)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    const L = num(m[1]);
    const C = m[2].endsWith("%") ? (parseFloat(m[2]) / 100) * 0.4 : parseFloat(m[2]);
    const hr = ((m[3] === "none" ? 0 : parseFloat(m[3])) * Math.PI) / 180;
    const a = C * Math.cos(hr), b = C * Math.sin(hr);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const ss = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * ss, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * ss, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * ss];
    const g = lin.map((x) => { const c = Math.max(0, Math.min(1, x)); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; });
    return to(g[0], g[1], g[2], alphaOf(m[4]));
  }
  return null;
}

/** Plain text of some HTML: no scripts, styles or tags. */
const stripTags = (h: string) => decode(h.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** Paths of up to `limit` real blog posts (not the blog index) found in the site's links. */
export function blogPostPaths(links: SiteLink[], limit = 3): string[] {
  const out: string[] = [];
  for (const l of links) {
    if (/(^|\/)(blogs?|journal|articles?|stories|posts?|news)\/[^/]+/i.test(l.path) && l.text.length >= 12 && !out.includes(l.path)) out.push(l.path);
    if (out.length >= limit) break;
  }
  return out;
}

const median = (n: number[]) => (n.length ? [...n].sort((a, b) => a - b)[Math.floor((n.length - 1) / 2)] : 0);

/** How the real blogs are built: length, number of sections, FAQ size, tables and lists. Counted, not guessed. */
export function blogStats(pagesHtml: string[]) {
  const rows: Array<{ words: number; sections: number; faq: number; intro: number; table: boolean; list: boolean }> = [];
  for (const html of pagesHtml) {
    const clean = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ");
    const art = clean.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ?? clean.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? clean;
    const words = stripTags(art).split(" ").filter(Boolean).length;
    if (words < 120) continue;
    const heads = [...art.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => ({ at: m.index ?? 0, text: stripTags(m[1]) })).filter((h) => h.text);
    const faqHead = heads.find((h) => /faq|frequently asked|common questions|questions (we|you)/i.test(h.text));
    const faq = faqHead ? Math.min(10, [...art.slice(faqHead.at).matchAll(/<(h3|h4|dt|summary)\b/gi)].length) : 0;
    const sections = heads.filter((h) => !/faq|frequently asked|common questions|related|more (articles|posts|blogs|stories)|keep reading|you (may|might) also/i.test(h.text)).length;
    const beforeFirst = heads.length ? art.slice(0, heads[0].at) : art;
    const intro = Math.min(4, [...beforeFirst.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].filter((m) => stripTags(m[1]).split(" ").length > 6).length);
    rows.push({ words, sections, faq, intro, table: /<table\b/i.test(art), list: /<(ul|ol)\b/i.test(art) });
  }
  if (!rows.length) return null;
  return {
    words: median(rows.map((r) => r.words)), sections: median(rows.map((r) => r.sections)), faq: median(rows.map((r) => r.faq)), intro: median(rows.map((r) => r.intro)),
    table: rows.filter((r) => r.table).length * 2 >= rows.length, list: rows.filter((r) => r.list).length * 2 >= rows.length,
  };
}

/** What one real blog page is made of, top to bottom, as short lines the AI can read. */
export function layoutOutline(html: string) {
  const clean = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, " ");
  const at = clean.search(/<body\b/i);
  const body = at >= 0 ? clean.slice(at) : clean;
  const navAt = body.search(/<(nav|header)\b/i);
  const topText = navAt > 0 ? stripTags(body.slice(0, navAt)).slice(0, 160) : "";
  const navHtml = body.match(/<nav\b[\s\S]*?<\/nav>/i)?.[0] ?? "";
  const menu: string[] = [];
  for (const m of navHtml.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = stripTags(m[1]);
    if (t.length >= 2 && t.length <= 24 && !menu.some((x) => x.toLowerCase() === t.toLowerCase())) menu.push(t);
    if (menu.length >= 6) break;
  }
  const ctas: string[] = [];
  for (const m of body.matchAll(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = stripTags(m[2]);
    if (t.length >= 4 && t.length <= 40 && /book|appointment|consult|contact|whatsapp|call|enquir|visit|get in touch/i.test(t) && !ctas.includes(t)) ctas.push(t);
    if (ctas.length >= 4) break;
  }
  const lines: string[] = [];
  for (const m of body.matchAll(/<(header|nav|main|article|section|aside|footer|h1|h2)\b([^>]*)>/gi)) {
    const cls = m[2].match(/\bclass=["']([^"']{0,100})/i)?.[1] ?? "";
    const text = stripTags(body.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 500)).slice(0, 70);
    lines.push(`<${m[1].toLowerCase()}${cls ? ` class="${cls}"` : ""}> ${text}`);
    if (lines.length >= 40) break;
  }
  const text = stripTags(body);
  return { topText, menu, ctas, lines, text: text.slice(0, 6000), hasLogo: /<img\b[^>]*logo/i.test(navHtml) };
}

/** Style clues from a page and its stylesheets: colours, fonts and logo candidates. */
export function styleSignals(html: string, css: string, base: URL) {
  const themeColor = html.match(/<meta[^>]+name=["']theme-color["'][^>]*>/i)?.[0].match(/content=["']([^"']+)["']/i)?.[1] ?? "";
  // Every colour the site names (--navy, --background, --primary ...), turned into #rrggbb whatever
  // format the site wrote it in. Tailwind's built-in colour scales are skipped: they are not the brand.
  const vars: Record<string, string> = {};
  for (const m of css.matchAll(/--([a-z][a-z0-9-]{0,30})\s*:\s*([^;}{]+)/gi)) {
    const name = m[1].toLowerCase();
    if (vars[name] || /^(tw-|color-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d)|^(destructive|popover|input|ring|chart|sidebar)/.test(name)) continue;
    const hex = colourToHex(m[2]);
    if (hex) vars[name] = hex;
    if (Object.keys(vars).length >= 30) break;
  }
  // Classes on the first few page elements often name the page colours (for example "bg-ivory text-navy").
  const body = html.slice(Math.max(0, html.search(/<body\b/i)));
  const pageClasses = [...body.matchAll(/<(?:body|div|main|header|nav)\b[^>]*\bclass=["']([^"']{1,160})["']/gi)].slice(0, 4).map((x) => x[1].trim()).join(" | ");
  const hexes = new Map<string, number>();
  for (const m of css.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
    const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
    const k = `#${h.toLowerCase()}`;
    hexes.set(k, (hexes.get(k) ?? 0) + 1);
  }
  const topHex = [...hexes].sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]);
  const fonts = new Set<string>();
  for (const m of html.matchAll(/fonts\.googleapis\.com\/css2?\?[^"']*/gi)) for (const f of m[0].matchAll(/family=([^&:;"']+)/g)) fonts.add(decodeURIComponent(f[1]).replace(/\+/g, " ").trim());
  const used = new Set<string>();
  for (const m of css.matchAll(/font-family\s*:\s*([^;}{]+)/g)) {
    const first = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (first && !/^(inherit|initial|var\(|system-ui|-apple-system|sans-serif|serif|monospace)/i.test(first)) used.add(first);
    if (used.size >= 6) break;
  }
  const logos: string[] = [];
  const add = (raw?: string) => {
    if (!raw) return;
    try {
      const u = new URL(decode(raw), base);
      if (u.protocol === "https:" && !isPrivateHost(u.hostname) && !logos.includes(u.href)) logos.push(u.href);
    } catch { /* ignore */ }
  };
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    if (/logo|brand/i.test(m[0])) add(m[0].match(/\bsrc=["']([^"']+)["']/i)?.[1]);
    if (logos.length >= 3) break;
  }
  for (const m of html.matchAll(/<link[^>]+rel=["'](?:apple-touch-icon|icon|shortcut icon)["'][^>]*>/gi)) add(m[0].match(/href=["']([^"']+)["']/i)?.[1]);
  add(html.match(/<meta[^>]+property=["']og:image["'][^>]*>/i)?.[0].match(/content=["']([^"']+)["']/i)?.[1]);
  return { themeColor, vars, pageClasses, topHex, googleFonts: [...fonts].slice(0, 6), usedFonts: [...used], logos: logos.slice(0, 5) };
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const SYSTEM = `You help a business owner plan blog topics for their own website. You are given text read from a few public pages of the site, the blog titles they already have, and their current topic types.
Describe the business only from what the pages say. Do not invent products, prices, offers, awards, locations or claims.
Return ONLY a JSON object:
{"summary":"2 to 3 plain sentences: what the business is and sells",
"audience":"1 to 2 sentences: who the customers are and what they care about",
"tone":"3 to 6 words, for example Warm and elegant",
"types":[{"name":"2 to 4 words","why":"one short reason, from the pages"}],
"ideas":[{"title":"a blog title of 40 to 70 characters people could search for","type":"one of the type names above"}],
"facts":"short sentences about what the business sells or offers, taken only from the pages, plus one rule line such as: never promise results or quote prices",
"address":"the street address if the pages show one, else an empty string",
"timings":"the opening hours if the pages show them, else an empty string",
"links":[{"term":"a word or short phrase a blog may use, such as a product or service name","path":"a path from the SITE LINKS list, copied exactly","label":"the page name"}],
"theme":{"background":"#rrggbb page background, usually light","ink":"#rrggbb main text colour with good contrast on the background","muted":"#rrggbb softer text colour","accent":"#rrggbb the brand colour","line":"#rrggbb thin border colour","soft":"#rrggbb a slightly tinted panel colour","headingFont":"a font name from the style signals, or empty","bodyFont":"a font name from the style signals, or empty","logo":"one URL copied from LOGO CANDIDATES, or empty"},
"layout":{"topStrip":"the words of a thin strip above the menu (timings, phone, button), copied from TOP STRIP, or empty","nav":"left or centre: where the logo sits","navTone":"page, dark or brand: the colour behind the menu","hero":"plain, banner (a tinted band behind the title) or picture-first","align":"centre or left: how the title is aligned","label":"the small word above the title, such as Journal or Blog, or empty","width":"narrow, medium or wide: the article column","caps":false,"numbers":false,"corners":"square, soft or round","progress":false,"related":false,"cta":{"title":"the call-to-action headline copied from the page, or empty","button":"its button words, copied from the CTA LINKS list, or empty"},"footer":"none, light or dark","byline":true},
"formatNotes":"1 to 2 sentences: how these blogs open, whether headings are questions or statements, and how they end",
"occasions":[{"name":"festival, season or awareness day that suits this business and its region","date":"the next date, yyyy-mm-dd","fit":"what to write about"}]}
Give 5 to 8 topic types and 8 to 12 ideas spread over the types. Topic types must fit this business, not a generic one. Do not repeat a blog title they already have or a type they already use (same meaning counts). Use plain words. For the theme, use only colours and fonts that appear in the STYLE SIGNALS (all colours are already given as #rrggbb; names such as navy, ivory, sage or mist tell you what the site uses them for, and the page wrapper classes show which colour is the page background and which is the text). Give 8 to 20 links, only for pages in the SITE LINKS list. Give 6 to 10 occasions with real upcoming dates; they will be checked by a person. For "layout" and "formatNotes", use only the BLOG PAGE OUTLINE and BLOG FORMAT; if they say (none), leave layout and formatNotes empty. Read the class names for clues (for example a tinted gradient on the first header means banner, a dark footer class means dark, uppercase classes mean caps, a fixed thin bar at the top means progress).`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    // Signed-in users only. If the Blog Agent permission helper exists, it must also say yes.
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (supabaseUrl && anonKey) {
      const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData, error: userErr } = await userClient.auth.getUser();
      if (userErr || !userData?.user) return json({ error: "Please sign in again." }, 401);
      const { data: allowed, error: rpcErr } = await userClient.rpc("blog_agent_can", { _action: "edit" });
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to use the Blog Agent." }, 403);
    }

    const b = await req.json();

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, `site-${typeof b.mode === "string" && /^[a-z-]{1,20}$/.test(b.mode) ? b.mode : "analyze"}`, b.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);

    // Mode "ideas": no website is read. Suggests 8 blog ideas for one topic type of a known business.
    if (b.mode === "ideas") {
      const key = Deno.env.get("LOVABLE_API_KEY");
      if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);
      const typeName = str(b.type, 40);
      if (!typeName) return json({ error: "A topic type is needed." }, 400);
      const titles = (Array.isArray(b.existingTitles) ? b.existingTitles : []).slice(0, 120).map((t: unknown) => `- ${str(t, 120)}`).join("\n");
      const ask = `Business: ${str(b.name, 80) || "(not given)"}. ${str(b.summary, 500)}
Customers: ${str(b.audience, 300) || "(not given)"}
Topic type: ${typeName}

Blog titles to avoid, or anything close to them:
${titles || "(none)"}

Suggest 8 different blog titles for this topic type, each about a clearly different question. Each is 40 to 70 characters, something real customers would search for, and not close to any title above or to each other. Do not invent offers, prices or claims. Return ONLY JSON: {"ideas":["title", "title"]}`;
      const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages: [{ role: "user", content: ask }], temperature: 0.8 }),
      });
      if (!r.ok) {
        if (r.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
        if (r.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
        console.error("blog-agent-site-analyze ideas gateway error", r.status, (await r.text()).slice(0, 300));
        return json({ error: "The AI service could not suggest ideas." }, 502);
      }
      const rj = await r.json();
      await guard.record({ usage: rj?.usage, model: DEFAULT_MODEL });
      const c: string = rj?.choices?.[0]?.message?.content ?? "";
      const raw = (c.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? c).trim();
      let q: any;
      try { q = JSON.parse(raw); } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
        q = JSON.parse(m[0]);
      }
      const ideas = (Array.isArray(q?.ideas) ? q.ideas : []).map((t: unknown) => str(t, 140)).filter(Boolean).slice(0, 8);
      return json({ ideas });
    }

    // Mode "strategy": no website is read. Suggests the extra profile fields the Blog Agent button uses
    // (industry type, goal, things never to say). A person confirms or edits them. Competitors are never guessed.
    if (b.mode === "strategy") {
      const key = Deno.env.get("LOVABLE_API_KEY");
      if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);
      const ask = `Business: ${str(b.name, 80) || "(not given)"}. ${str(b.summary, 600)}
Customers: ${str(b.audience, 300) || "(not given)"}
Facts: ${str(b.facts, 1200) || "(none)"}

Suggest, for a blog-writing agent working for this business:
- "kind": exactly one of "jewellery", "clinic", "general" (use "clinic" for any health, medical or skin business).
- "goals": one short sentence on the most likely goal of its blog (for example more showroom visits, more enquiries, more bookings).
- "neverSay": up to 6 short phrases a blog for this business should never promise or claim, as a comma separated list.
Return ONLY JSON: {"kind":"general","goals":"","neverSay":""}`;
      const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages: [{ role: "user", content: ask }], temperature: 0.3 }),
      });
      if (!r.ok) {
        if (r.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
        if (r.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
        console.error("blog-agent-site-analyze strategy gateway error", r.status, (await r.text()).slice(0, 300));
        return json({ error: "The AI service could not suggest these." }, 502);
      }
      const sj = await r.json();
      await guard.record({ usage: sj?.usage, model: DEFAULT_MODEL });
      const c: string = sj?.choices?.[0]?.message?.content ?? "";
      const raw = (c.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? c).trim();
      let q: any;
      try { q = JSON.parse(raw); } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
        q = JSON.parse(m[0]);
      }
      const kind = ["jewellery", "clinic", "general"].includes(q?.kind) ? q.kind : "general";
      return json({ kind, goals: str(q?.goals, 200), neverSay: str(q?.neverSay, 300), usage: sj?.usage });
    }

    // Mode "topics": no website is read. Suggests more topic types for a known business.
    if (b.mode === "topics") {
      const key = Deno.env.get("LOVABLE_API_KEY");
      if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);
      const have = (Array.isArray(b.existingTypes) ? b.existingTypes : []).slice(0, 60).map((t: unknown) => str(t, 40)).filter(Boolean);
      const ask = `Business: ${str(b.name, 80) || "(not given)"}. ${str(b.summary, 600)}
Customers: ${str(b.audience, 300) || "(not given)"}

Topic types they already have (do not repeat these or anything with the same meaning): ${have.join(", ") || "(none)"}

Suggest 6 NEW topic types for this business's blog. Each is 2 to 4 words and covers a different area customers care about. Return ONLY JSON: {"types":[{"name":"2 to 4 words","why":"one short reason"}]}`;
      const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages: [{ role: "user", content: ask }], temperature: 0.8 }),
      });
      if (!r.ok) {
        if (r.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
        if (r.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
        console.error("blog-agent-site-analyze topics gateway error", r.status, (await r.text()).slice(0, 300));
        return json({ error: "The AI service could not suggest topics." }, 502);
      }
      const rj = await r.json();
      await guard.record({ usage: rj?.usage, model: DEFAULT_MODEL });
      const c: string = rj?.choices?.[0]?.message?.content ?? "";
      const raw = (c.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? c).trim();
      let q: any;
      try { q = JSON.parse(raw); } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
        q = JSON.parse(m[0]);
      }
      const haveLower = new Set(have.map((h: string) => h.toLowerCase()));
      const types = (Array.isArray(q?.types) ? q.types : [])
        .map((t: any) => ({ name: str(t?.name, 40), why: str(t?.why, 200) }))
        .filter((t: { name: string }) => t.name && !haveLower.has(t.name.toLowerCase()))
        .slice(0, 8);
      return json({ types });
    }

    let target: URL;
    try {
      const raw = str(b.url, 500);
      target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      return json({ error: "That does not look like a web address." }, 400);
    }
    const bad = await checkUrl(target);
    if (bad) return json({ error: bad }, 400);

    let home;
    try {
      home = await fetchText(target, "text/html,application/xhtml+xml");
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "The website could not be opened." }, 502);
    }

    const pages: { url: string; text: string }[] = [{ url: home.url.href, text: pageText(home.text, 4000) }];
    const extra: string[] = [];
    for (const link of usefulLinks(home.text, home.url, 6)) {
      try {
        const p = await fetchText(link, "text/html,application/xhtml+xml");
        pages.push({ url: p.url.href, text: pageText(p.text, 2500) });
        extra.push(p.text);
      } catch { /* a page that cannot be read is skipped */ }
    }
    // Style clues: inline <style> and up to two same-site stylesheets of the home page.
    let css = [...home.text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
    const sheets = [...home.text.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi)]
      .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1])
      .map((h) => { try { return h ? new URL(decode(h), home.url) : null; } catch { return null; } })
      .filter((u): u is URL => !!u && u.origin === home.url.origin)
      .slice(0, 2);
    for (const u of sheets) {
      try { css += "\n" + (await fetchText(u, "text/css,*/*")).text; } catch { /* a stylesheet that cannot be read is skipped */ }
    }
    const sig = styleSignals(home.text, css, home.url);
    const linkList: SiteLink[] = [];
    const seenPath = new Set<string>();
    for (const html of [home.text, ...extra]) {
      for (const l of siteLinks(html, home.url)) if (!seenPath.has(l.path)) { seenPath.add(l.path); linkList.push(l); }
    }
    // One real blog post (and up to two more) to learn how the website lays out and writes its blogs.
    const samples: string[] = [];
    for (const path of blogPostPaths(linkList, 3)) {
      try { samples.push((await fetchText(new URL(path, home.url), "text/html,application/xhtml+xml")).text); } catch { /* skipped */ }
    }
    const stats = blogStats(samples);
    const outline = samples.length ? layoutOutline(samples[0]) : null;
    const total = pages.reduce((n, p) => n + p.text.length, 0);
    if (total < 300) {
      return json({ error: "This website shows almost no text to a page reader (it may build its pages in the browser). Please type a few lines about the business instead.", pagesRead: pages.length }, 422);
    }

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    const titles = (Array.isArray(b.existingTitles) ? b.existingTitles : []).slice(0, 80).map((t: unknown) => `- ${str(t, 120)}`).join("\n");
    const types = (Array.isArray(b.currentTypes) ? b.currentTypes : []).slice(0, 30).map((t: unknown) => str(t, 40)).join(", ");
    const user = `Business name: ${str(b.name, 80) || "(not given)"}
Website: ${home.url.origin}

Current topic types: ${types || "(none)"}

Blog titles they already have:
${titles || "(none)"}

STYLE SIGNALS:
theme-color: ${sig.themeColor || "(none)"}
Named colours (already #rrggbb): ${Object.entries(sig.vars).map(([k, v]) => `${k}=${v}`).join("; ") || "(none)"}\nClasses on the page wrapper and header: ${sig.pageClasses || "(none)"}
Most used colours: ${sig.topHex.join(", ") || "(none)"}
Google fonts: ${sig.googleFonts.join(", ") || "(none)"}
Fonts used in CSS: ${sig.usedFonts.join(", ") || "(none)"}
LOGO CANDIDATES: ${sig.logos.join(" , ") || "(none)"}

BLOG PAGE OUTLINE (one real blog post, top to bottom):
${outline ? `TOP STRIP: ${outline.topText || "(none)"}
MENU: ${outline.menu.join(" | ") || "(none)"}
CTA LINKS: ${outline.ctas.join(" | ") || "(none)"}
${outline.lines.join("\n")}` : "(none)"}
BLOG FORMAT (counted from ${samples.length} real blog posts): ${stats ? `about ${stats.words} words, ${stats.sections} sections, ${stats.faq} FAQ questions, ${stats.intro} intro paragraphs, tables ${stats.table ? "yes" : "no"}, lists ${stats.list ? "yes" : "no"}` : "(none)"}

SITE LINKS (text | path):
${linkList.slice(0, 70).map((l) => `${l.text} | ${l.path}`).join("\n") || "(none found)"}

Pages read:
${pages.map((p) => `--- ${p.url}\n${p.text}`).join("\n\n")}`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }], temperature: 0.4 }),
    });
    if (!res.ok) {
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      console.error("blog-agent-site-analyze gateway error", res.status, (await res.text()).slice(0, 300));
      return json({ error: "The AI service could not study the website." }, 502);
    }
    const resJson = await res.json();
    await guard.record({ usage: resJson?.usage, model: DEFAULT_MODEL });
    const content: string = resJson?.choices?.[0]?.message?.content ?? "";
    const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    const raw = (fenced ? fenced[1] : content).trim();
    let p: any;
    try {
      p = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
      p = JSON.parse(m[0]);
    }
    const arr = (v: unknown) => (Array.isArray(v) ? v : []);
    const typesOut = arr(p?.types).slice(0, 10).map((t: any) => ({ name: str(t?.name, 40), why: str(t?.why, 200) })).filter((t) => t.name);
    const names = new Set(typesOut.map((t) => t.name.toLowerCase()));
    const ideas = arr(p?.ideas).slice(0, 14).map((i: any) => ({ title: str(i?.title, 140), type: str(i?.type, 40) })).filter((i) => i.title && names.has(i.type.toLowerCase()));
    const known = new Set(linkList.map((l) => l.path));
    const links = arr(p?.links)
      .map((l: any) => ({ term: str(l?.term, 60), to: str(l?.path, 200), label: str(l?.label, 80) }))
      .filter((l) => l.term && known.has(l.to.replace(/\/$/, "") || "/"))
      .map((l) => ({ ...l, label: l.label || l.term }))
      .slice(0, 24);
    const today = new Date().toISOString().slice(0, 10);
    const occasions = arr(p?.occasions)
      .map((o: any) => ({ name: str(o?.name, 60), date: str(o?.date, 10), fit: str(o?.fit, 120) }))
      .filter((o) => o.name && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && o.date >= today)
      .slice(0, 10);
    const hex = (v: unknown) => (/^#[0-9a-fA-F]{6}$/.test(String(v ?? "").trim()) ? String(v).trim().toLowerCase() : "");
    const font = (v: unknown) => (/^[A-Za-z][A-Za-z0-9 -]{1,40}$/.test(String(v ?? "").trim()) ? String(v).trim() : "");
    const t = p?.theme ?? {};
    let theme: Record<string, string> | null = null;
    const bg = hex(t.background);
    if (bg && hex(t.accent)) {
      let ink = hex(t.ink);
      if (!ink || contrast(ink, bg) < 4.5) ink = lum(bg) > 0.5 ? "#1f2937" : "#f3f4f6";
      let muted = hex(t.muted);
      if (!muted || contrast(muted, bg) < 3) muted = lum(bg) > 0.5 ? "#4b5563" : "#cbd5e1";
      theme = {
        background: bg, ink, muted, accent: hex(t.accent),
        line: hex(t.line) || (lum(bg) > 0.5 ? "#e5e7eb" : "#374151"),
        soft: hex(t.soft) || (lum(bg) > 0.5 ? "#f3f4f6" : "#1f2937"),
        headingFont: font(t.headingFont), bodyFont: font(t.bodyFont),
        logo: sig.logos.includes(String(t.logo ?? "")) ? String(t.logo) : "",
        googleFonts: [font(t.headingFont), font(t.bodyFont)].filter((f) => f && sig.googleFonts.includes(f)).join(","),
      };
    }
    // The layout: only fixed choices are accepted, and any words must come from the real page.
    const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(String(v ?? "").trim().toLowerCase() as T) ? (String(v).trim().toLowerCase() as T) : d);
    const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
    const seenText = (outline?.text ?? "").toLowerCase();
    const grounded = (t: string) => {
      const words = t.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
      return words.length > 0 && words.filter((w) => seenText.includes(w)).length / words.length >= 0.7;
    };
    let layout: Record<string, unknown> | null = null;
    if (outline && p?.layout && typeof p.layout === "object") {
      const l = p.layout;
      const strip = str(l.topStrip, 100).replace(/<[^>]*>/g, "");
      const label = str(l.label, 24).replace(/<[^>]*>/g, "");
      const ctaTitle = str(l?.cta?.title, 80).replace(/<[^>]*>/g, "");
      const ctaButton = str(l?.cta?.button, 40).replace(/<[^>]*>/g, "");
      layout = {
        topStrip: strip && grounded(strip) ? strip : "",
        nav: pick(l.nav, ["left", "centre"] as const, "left"),
        navTone: pick(l.navTone, ["page", "dark", "brand"] as const, "page"),
        menu: outline.menu,
        hero: pick(l.hero, ["plain", "banner", "picture-first"] as const, "plain"),
        align: pick(l.align, ["centre", "left"] as const, "centre"),
        label: label && grounded(label) ? label : "",
        width: pick(l.width, ["narrow", "medium", "wide"] as const, "narrow"),
        caps: bool(l.caps, false),
        numbers: bool(l.numbers, false),
        corners: pick(l.corners, ["square", "soft", "round"] as const, "soft"),
        progress: bool(l.progress, false),
        related: bool(l.related, false),
        cta: ctaTitle && grounded(ctaTitle) ? { title: ctaTitle, button: ctaButton && outline.ctas.includes(ctaButton) ? ctaButton : "" } : null,
        footer: pick(l.footer, ["none", "light", "dark"] as const, "light"),
        byline: bool(l.byline, true),
      };
    }
    const format = stats ? { ...stats, notes: str(p?.formatNotes, 300).replace(/<[^>]*>/g, "") } : null;
    return json({
      theme,
      layout,
      format,
      profile: {
        summary: str(p?.summary, 600), audience: str(p?.audience, 400), tone: str(p?.tone, 60),
        facts: str(p?.facts, 1200), address: str(p?.address, 200), timings: str(p?.timings, 120),
      },
      types: typesOut,
      ideas,
      links,
      occasions,
      knownBlogs: blogTitles(linkList).map((title) => ({ title, excerpt: "" })),
      pages: pages.map((x) => x.url),
    });
  } catch (e) {
    console.error("blog-agent-site-analyze error", e);
    return json({ error: "Something went wrong while studying the website." }, 500);
  }
});
