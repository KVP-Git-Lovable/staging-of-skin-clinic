// Blog Agent: lists the pictures found on a web page, so a person can pick one in the
// "Choose a picture" window. New function. It only READS one public page (and, for sites that
// build their pages with JavaScript, the page's own script files to find picture names).
// It writes nothing and never changes the website.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_BYTES = 2_500_000;
const MAX_PICTURES = 60;
const IMG_EXT = /\.(?:jpe?g|png|webp|avif)(?:[?#][^\s"'<>)]*)?$/i;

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

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#38;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export interface Found { src: string; alt: string }

/** Pulls picture addresses out of page HTML (and optionally script text). */
export function extractPictures(html: string, base: URL): Found[] {
  const found = new Map<string, string>();
  const baseTag = html.match(/<base[^>]+href=["']([^"']+)["']/i);
  let root = base;
  if (baseTag) { try { root = new URL(decode(baseTag[1]), base); } catch { /* ignore */ } }
  const add = (raw: string | undefined, alt = "") => {
    if (!raw) return;
    const v = decode(raw.trim());
    if (!v || v.startsWith("data:") || v.startsWith("blob:")) return;
    let u: URL;
    try { u = new URL(v, root); } catch { return; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return;
    if (isPrivateHost(u.hostname)) return;
    if (/\.(svg|gif|ico)(\?|#|$)/i.test(u.pathname)) return;
    if (/(?:^|[\/_.-])(?:favicon|sprite|pixel|spacer|blank|tracking|1x1)(?:[\/_.-]|$)/i.test(u.pathname)) return;
    const key = u.href;
    if (!found.has(key)) found.set(key, alt.slice(0, 160));
    else if (!found.get(key) && alt) found.set(key, alt.slice(0, 160));
  };
  const metaRe = /<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]*>/gi;
  for (const m of html.matchAll(metaRe)) add(m[0].match(/content=["']([^"']+)["']/i)?.[1]);
  for (const m of html.matchAll(/<link[^>]+rel=["']image_src["'][^>]*>/gi)) add(m[0].match(/href=["']([^"']+)["']/i)?.[1]);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const alt = tag.match(/\balt=["']([^"']*)["']/i)?.[1] ?? "";
    for (const attr of ["src", "data-src", "data-lazy-src", "data-original"]) add(tag.match(new RegExp(`\\b${attr}=["']([^"']+)["']`, "i"))?.[1], decode(alt));
    const ss = tag.match(/\b(?:srcset|data-srcset)=["']([^"']+)["']/i)?.[1];
    if (ss) addSrcset(ss, alt);
  }
  for (const m of html.matchAll(/<source\b[^>]*>/gi)) {
    const ss = m[0].match(/\bsrcset=["']([^"']+)["']/i)?.[1];
    if (ss) addSrcset(ss, "");
  }
  for (const m of html.matchAll(/url\((["']?)([^"')]+)\1\)/gi)) if (IMG_EXT.test(m[2])) add(m[2]);
  function addSrcset(ss: string, alt: string) {
    // Take the largest candidate only.
    const parts = decode(ss).split(",").map((p) => p.trim().split(/\s+/)).filter((p) => p[0]);
    const best = parts.sort((a, b) => parseFloat(b[1] ?? "0") - parseFloat(a[1] ?? "0"))[0];
    if (best) add(best[0], alt);
  }
  return [...found].map(([src, alt]) => ({ src, alt }));
}

/** For pages built with JavaScript: picture names written inside the page's own script files. */
export function picturesInScript(js: string, origin: URL): Found[] {
  const out = new Map<string, string>();
  for (const m of js.matchAll(/["'`]((?:https?:)?\/\/[^"'`\s]+|\/?[A-Za-z0-9_\-./@]+)["'`]/g)) {
    const v = m[1];
    if (!IMG_EXT.test(v) || /\.(svg|gif|ico)/i.test(v)) continue;
    if (/(?:favicon|sprite|placeholder)/i.test(v)) continue;
    if (!v.startsWith("http") && !v.startsWith("//") && !v.startsWith("/") && !/^(assets|images|img|lovable-uploads|uploads|media|static)\//i.test(v)) continue;
    try {
      const u = new URL(v.startsWith("http") || v.startsWith("//") ? v : (v.startsWith("/") ? v : `/${v}`), origin);
      if (isPrivateHost(u.hostname)) continue;
      out.set(u.href, "");
    } catch { /* ignore */ }
  }
  return [...out].map(([src, alt]) => ({ src, alt }));
}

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
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to choose pictures." }, 403);
    }

    const body = await req.json();
    let target: URL;
    try {
      const raw = String(body.url ?? "").trim().slice(0, 500);
      target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      return json({ error: "That does not look like a web address." }, 400);
    }
    const bad = await checkUrl(target);
    if (bad) return json({ error: bad }, 400);

    let page;
    try {
      page = await fetchText(target, "text/html,application/xhtml+xml");
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : "The page could not be opened." }, 502);
    }

    const list = new Map<string, string>();
    for (const f of extractPictures(page.text, page.url)) list.set(f.src, f.alt);

    // Pages built with JavaScript show little in their HTML: also read the page's own scripts.
    const scripts = [...page.text.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)]
      .map((m) => { try { return new URL(decode(m[1]), page.url); } catch { return null; } })
      .filter((u): u is URL => !!u && u.origin === page.url.origin)
      .slice(0, 6);
    let fromScripts = false;
    for (const s of scripts) {
      try {
        const js = await fetchText(s, "*/*");
        for (const f of picturesInScript(js.text, page.url)) if (!list.has(f.src)) { list.set(f.src, f.alt); fromScripts = true; }
      } catch { /* a script that cannot be read is skipped */ }
    }

    const pictures = [...list].map(([src, alt]) => ({ src, alt })).filter((p) => p.src.startsWith("https://")).slice(0, MAX_PICTURES);
    return json({ pictures, page: page.url.href, fromScripts });
  } catch (e) {
    console.error("blog-agent-page-images error", e);
    return json({ error: "Something went wrong while reading the page." }, 500);
  }
});
