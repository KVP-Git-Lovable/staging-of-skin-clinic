// Blog Agent: writes a blog draft for the Website Configurator "Blog Agent" tab.
// New function. It reads nothing from the database, writes nothing, and does not
// touch the website. It only asks the Lovable AI Gateway for a draft and returns it
// so a person can read, edit and check it.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { chatWithPolicy, openGuard, TEMPERATURE } from "../_shared/blog-agent-policy.ts";
import { asKind, draftText, forbiddenIn, rulesForPrompt } from "../_shared/blog-agent-rules.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** The business details come from the business profile the person filled in. Nothing is built in. */
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
function business(body: any) {
  const b = body?.business ?? {};
  const name = str(b.name, 80);
  const lines = [
    name && `Business: ${name}.`,
    str(b.summary, 600) && `About the business: ${str(b.summary, 600)}`,
    str(b.audience, 300) && `Customers: ${str(b.audience, 300)}`,
    str(b.tone, 80) && `Tone of voice: ${str(b.tone, 80)}`,
    str(b.address, 200) && `Address: ${str(b.address, 200)}.`,
    str(b.timings, 120) && `Timings: ${str(b.timings, 120)}.`,
    str(b.facts, 1500) && `Facts you may use (nothing beyond these): ${str(b.facts, 1500)}`,
  ].filter(Boolean);
  return { name: name || "the business", facts: lines.length ? lines.join("\n") : "No business details were given. Keep to general advice and do not make claims about the business." };
}

/** How the website's own blogs are built, counted by the website reader. Empty when it was never read. */
function houseFormat(body: any) {
  const f = body?.business?.format;
  if (!f || typeof f !== "object") return null;
  const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
  const words = n(f.words, 80, 2500);
  if (!words) return null;
  return { words, sections: n(f.sections, 1, 12) || 4, faq: n(f.faq, 0, 10), table: f.table === true, list: f.list === true, notes: str(f.notes, 300) };
}

const RULES = `Rules you must follow:
- Write in British English, in plain, warm words a first-time buyer understands.
- Never quote a price, discount, percentage or offer.
- Never say "lifetime", "guaranteed", "cheap" or "best price".
- Never invent certificate numbers, grades, awards, results, guarantees or policy terms. Describe such things only in cautious general terms.
- Do not describe religious or cultural customs. Keep to general advice.
- Do not make health, medical or investment claims, and do not promise results.
- Do not invent facts about the business beyond the details given.`;

const FORMATS = `
Formats you may use inside a section "t" (plain text, one per line):
- A bullet list: every line starts with "- ".
- A table: every line is cells joined by " | ", and the first line is the header row (for example "Metal | Looks | Good for"). Keep tables to 2 to 4 columns and 3 to 6 rows, with short cells.
- Short paragraphs separated by a blank line.
Never put a price, discount or percentage in a table or list.`;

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
      const { data: allowed, error: rpcErr } = await userClient.rpc("blog_agent_can", { _action: "create" });
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to write blogs." }, 403);
    }

    const body = await req.json();
    const title = String(body.title ?? "").slice(0, 200);
    if (!title.trim()) return json({ error: "A title is needed" }, 400);
    const type = String(body.type ?? "guide").slice(0, 40);
    const keyword = String(body.keyword ?? "").slice(0, 120);
    const style = String(body.style ?? "Warm and clear").slice(0, 80);
    const language = String(body.language ?? "English").slice(0, 40);
    const useWords = String(body.useWords ?? "").slice(0, 300);
    const avoidWords = String(body.avoidWords ?? "").slice(0, 300);
    const headings: string[] = Array.isArray(body.headings) ? body.headings.map((h: unknown) => String(h).slice(0, 120)).slice(0, 14) : [];

    const biz = business(body);
    const fmt = houseFormat(body);
    // The fixed rules of the business type and the business's own never-say list go to the writer itself.
    const kind = asKind(body?.business?.kind);
    const neverSay = String(body?.business?.neverSay ?? "").trim().slice(0, 300);
    const industryRules = rulesForPrompt(kind, neverSay);
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, body.mode === "section" ? "write-section" : "write", body.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);

    // One section only: used by "Write this section with AI" in the editor.
    const sectionMode = body.mode === "section";
    const sectionHeading = String(body.heading ?? "").slice(0, 160).trim();
    const intro = String(body.intro ?? "").slice(0, 1500);

    const system = `You write blog posts for the website blog of ${biz.name}.
${biz.facts}
${industryRules}
${RULES}${FORMATS}
Style: ${style}. Language: ${language}.
Words to use where natural: ${useWords || "none"}.
Words to avoid completely: ${avoidWords || "none"}.
Return ONLY a JSON object with this exact shape, no other text:
{"intro":"2 short paragraphs separated by a blank line","sections":[{"h":"heading","t":"short paragraphs, a bullet list or a table, see the formats above"}],"faq":[{"q":"question","a":"short answer"}],"seo":{"title":"60 characters or fewer, contains the search phrase","description":"120 to 160 characters"},"pictures":[{"brief":"what the picture shows, no brand logos or text","alt":"a clear description for screen readers"}]}`;

    const user = `Write a blog titled "${title}". Topic type: ${type}.
Main search phrase: ${keyword || "choose one that fits the title"}. Use it naturally in the first paragraph and in one heading.
${fmt
  ? `${headings.length ? `These are starting headings, you may rename, merge or drop them so the blog has about ${fmt.sections} sections: ${headings.join(" | ")}.` : `Use about ${fmt.sections} clear section headings.`}
Match the format of this website's own blogs: about ${fmt.words} words in total (do not write much more), about ${fmt.sections} sections, ${fmt.faq ? `${fmt.faq} FAQ questions` : "no FAQ (return an empty faq list)"}, ${fmt.table ? "a comparison table where it helps" : "no tables"}, ${fmt.list ? "bullet lists where they help" : "no bullet lists"}. ${fmt.notes ? `How they read: ${fmt.notes}` : ""}`
  : `${headings.length ? `Use these section headings, in this order: ${headings.join(" | ")}.` : "Use 5 to 7 clear section headings."}
Aim for about 900 to 1,200 words in total. Use a mix of formats like a good magazine article: at least one comparison table, at least one bullet list, and short paragraphs elsewhere. Do not make every section the same shape. Give 4 to 6 FAQ questions.`}
Give exactly one picture idea for each section (at most 5): idea 1 is the main picture at the top of the blog, idea 2 sits above section 2, idea 3 above section 3, and so on. Each idea describes a calm, realistic scene that fits that part of the blog.`;

    const sectionSystem = `You write one section of a blog post for the website blog of ${biz.name}.
${biz.facts}
${industryRules}
${RULES}${FORMATS}
Style: ${style}. Language: ${language}.
Words to use where natural: ${useWords || "none"}.
Words to avoid completely: ${avoidWords || "none"}.
Choose the format that suits this section best: a table for comparisons, a list for steps or checklists, paragraphs for explanations.
Return ONLY a JSON object, no other text: {"h":"heading","t":"${fmt ? `about ${Math.max(40, Math.min(300, Math.round(fmt.words / fmt.sections)))} words` : "about 120 to 200 words"}, in one of the formats above","picture":{"brief":"what a picture above this section shows, a calm realistic scene, no brand logos or text","alt":"a clear description for screen readers"}}`;
    const sectionUser = `Blog title: "${title}". Topic type: ${type}. Main search phrase: ${keyword || "none"}.
Introduction so far: ${intro || "(none yet)"}
Sections already in the blog: ${headings.length ? headings.join(" | ") : "none"}.
${sectionHeading ? `Write the section with this heading: "${sectionHeading}". Keep the heading as given.` : "Choose a clear heading for a new section that is not already covered, and write it."}
Do not repeat what the other sections cover.`;

    // The model and how creative it is come from the admin's settings, never from the request.
    const { res, model } = await chatWithPolicy(key, guard.policy, {
      messages: [
        { role: "system", content: sectionMode ? sectionSystem : system },
        { role: "user", content: sectionMode ? sectionUser : user },
      ],
      temperature: TEMPERATURE[guard.policy.creativity],
    });

    if (!res.ok) {
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      console.error("blog-agent-write gateway error", res.status, await res.text());
      return json({ error: "The AI service could not write the blog." }, 502);
    }

    const data = await res.json();
    await guard.record({ usage: data?.usage, model });
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    const raw = (fenced ? fenced[1] : content).trim();
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
      parsed = JSON.parse(m[0]);
    }

    const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
    if (sectionMode) {
      const section = { h: sectionHeading || str(parsed?.h, 160), t: str(parsed?.t, 4000), picture: { brief: str(parsed?.picture?.brief, 300), alt: str(parsed?.picture?.alt, 200) } };
      if (!section.t.trim()) return json({ error: "The AI reply was empty. Please try again." }, 502);
      // The server reads its own output once against the same rules; what it finds is reported, not hidden.
      return json({ section, warnings: forbiddenIn(draftText({ sections: [section] }), kind, neverSay), usage: data?.usage });
    }
    const draft = {
      intro: str(parsed.intro, 4000),
      sections: (Array.isArray(parsed.sections) ? parsed.sections : []).slice(0, 12).map((s: any) => ({ h: str(s?.h, 160), t: str(s?.t, 4000) })),
      faq: (Array.isArray(parsed.faq) ? parsed.faq : []).slice(0, 10).map((f: any) => ({ q: str(f?.q, 200), a: str(f?.a, 800) })),
      seo: { title: str(parsed?.seo?.title, 90), description: str(parsed?.seo?.description, 220) },
      pictures: (Array.isArray(parsed.pictures) ? parsed.pictures : []).slice(0, 5).map((p: any) => ({ brief: str(p?.brief, 300), alt: str(p?.alt, 200) })),
    };
    if (!draft.intro || !draft.sections.length) return json({ error: "The AI reply was empty. Please try again." }, 502);
    // The server reads its own output once against the same rules; what it finds is reported, not hidden.
    return json({ draft, warnings: forbiddenIn(draftText({ title, ...draft }), kind, neverSay), usage: data?.usage });
  } catch (e) {
    console.error("blog-agent-write error", e);
    return json({ error: "Something went wrong while writing the blog." }, 500);
  }
});
