// Blog Agent: suggests small edits that raise a blog's search score ("Improve with AI").
// New function. It reads nothing from the database, writes nothing, and does not touch the
// website. It returns a list of suggested edits; the app checks them before applying any.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { chatWithPolicy, openGuard } from "../_shared/blog-agent-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);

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
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to improve blogs." }, 403);
    }

    const b = await req.json();
    const title = str(b.title, 200);
    if (!title.trim()) return json({ error: "A title is needed" }, 400);
    const keyword = str(b.keyword, 120);
    const failing = (Array.isArray(b.failing) ? b.failing : []).slice(0, 12).map((f: any) => `- ${str(f?.label, 80)}: ${str(f?.tip, 200)}`).join("\n");
    if (!failing) return json({ error: "Nothing to fix." }, 400);
    const sections = (Array.isArray(b.sections) ? b.sections : [])
      .slice(0, 12)
      .map((s: any, i: number) => `[${i}] ${str(s?.h, 160)}\n${str(s?.t, 900)}`)
      .join("\n\n");
    const faq = (Array.isArray(b.faq) ? b.faq : []).slice(0, 8).map((f: any) => `- ${str(f?.q, 200)}`).join("\n");
    const pics = (Array.isArray(b.pictures) ? b.pictures : []).slice(0, 8).map((p: any, i: number) => `[${i}] brief: ${str(p?.brief, 160)} | alt: ${str(p?.alt, 160)}`).join("\n");

    const biz = b.business ?? {};
    const bizName = str(biz.name, 80) || "a business";
    const bizFacts = [str(biz.summary, 600) && `About the business: ${str(biz.summary, 600)}`, str(biz.facts, 1500) && `Facts you may use (nothing beyond these): ${str(biz.facts, 1500)}`].filter(Boolean).join("\n") || "No business details were given; keep to general advice.";
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, "fix", b.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);

    const system = `You edit blog posts for ${bizName} so their search checklist score improves. You make the SMALLEST edits that fix the failing checks. You never rewrite a whole blog.
${bizFacts}
Rules you must follow:
- Keep every fact as it is. Do not invent facts, prices, discounts, percentages, certificate details, policy terms or customs.
- Never use these words: ${str(b.avoidWords, 300) || "none"}.
- Style: ${str(b.style, 80) || "Warm and clear"}. Language: ${str(b.language, 40) || "English"}. Plain, warm words.
- The main search phrase is "${keyword}". Use it naturally, not stuffed.
Return ONLY a JSON object, with only the keys you need:
{"seo":{"title":"25 to 60 characters and contains the main phrase","description":"120 to 160 characters and contains the main phrase"},
"intro":"the introduction, nearly the same as before, with the main phrase worked into the first paragraph",
"headings":[{"index":0,"h":"a heading that contains the main phrase naturally"}],
"additions":[{"index":0,"text":"one or two helpful paragraphs of general advice (no invented facts) to add under that section"}],
"faq":[{"q":"a question people really ask","a":"a short, safe answer"}],
"alts":[{"index":0,"alt":"a clear description of the picture, more than 10 characters"}]}
Use "headings" for at most one or two headings. Use "additions" only when the blog is too short (aim for about 600 words in total, at most 3 additions). Use "faq" only to reach 3 or more questions. Use "alts" only for pictures with no description.`;

    const user = `Blog title: ${title}
Topic type: ${str(b.type, 40)}
Words now: ${Number(b.words) || 0}
Current search title: ${str(b.seo?.title, 120)}
Current search description: ${str(b.seo?.description, 240)}
Current introduction:
${str(b.intro, 1800)}

Sections:
${sections}

FAQ questions now:
${faq || "(none)"}

Pictures:
${pics || "(none)"}

Failing checks to fix:
${failing}`;

    // Small, careful edits: the model is the admin's choice, the low creativity is fixed.
    const { res, model } = await chatWithPolicy(key, guard.policy, { messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature: 0.3 });
    if (!res.ok) {
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      console.error("blog-agent-fix gateway error", res.status, (await res.text()).slice(0, 300));
      return json({ error: "The AI service could not suggest fixes." }, 502);
    }
    const fixJson = await res.json();
    await guard.record({ usage: fixJson?.usage, model });
    const content: string = fixJson?.choices?.[0]?.message?.content ?? "";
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
    const patch = {
      seo: p?.seo ? { title: str(p.seo.title, 90), description: str(p.seo.description, 220) } : undefined,
      intro: p?.intro ? str(p.intro, 4000) : undefined,
      headings: arr(p?.headings).slice(0, 3).map((h: any) => ({ index: Number(h?.index), h: str(h?.h, 160) })),
      additions: arr(p?.additions).slice(0, 3).map((a: any) => ({ index: Number(a?.index), text: str(a?.text, 1600) })),
      faq: arr(p?.faq).slice(0, 6).map((f: any) => ({ q: str(f?.q, 200), a: str(f?.a, 800) })),
      alts: arr(p?.alts).slice(0, 8).map((a: any) => ({ index: Number(a?.index), alt: str(a?.alt, 200) })),
    };
    return json({ patch, usage: fixJson?.usage });
  } catch (e) {
    console.error("blog-agent-fix error", e);
    return json({ error: "Something went wrong while improving the blog." }, 500);
  }
});
