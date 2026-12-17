// Blog Agent: the AI reviewer, a second reader. It reads a finished draft against the facts the
// business gave and lists what a reader could take as a fact, a price, a promise or a health or
// money claim that those facts do not support. It rewrites nothing and saves nothing; a person
// decides what to do with each finding.
// New function. Limits and the AI model come from the admin's settings (_shared/blog-agent-policy.ts).
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { chatWithPolicy, openGuard } from "../_shared/blog-agent-policy.ts";
import { asKind, rulesForPrompt } from "../_shared/blog-agent-rules.ts";
import { keepRealFindings, type Finding } from "../_shared/blog-agent-review.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

const SYSTEM = `You are a careful checker of blog posts written for a business website. You do not rewrite anything. You only list problems.

Read the blog and compare it with "Facts the business gave". List every place where the blog:
- states something specific about THIS business, its products, services, staff, certificates, awards, policies, guarantees, results or history that the facts do not say ("unsupported");
- quotes a price, discount, percentage, rate or offer ("price");
- promises or guarantees an outcome ("promise");
- makes a health, medical, legal, investment or financial claim ("claim");
- breaks one of the rules given for this type of business ("rule");
- covers the same ground as one of the existing blogs listed ("repeat").

General background that is widely known and not about this business is fine and must NOT be listed.
Use level "bad" for an invented specific fact, a price, a promise, a claim or a broken rule. Use level "warn" for something vague that a person should look at, and for "repeat".
"quote" must be copied EXACTLY from the blog, word for word, at most 25 words, so a person can find it. "why" is one short plain sentence.
If nothing is wrong, return an empty list. Do not invent problems to fill the list.
Return ONLY JSON: {"findings":[{"level":"bad","kind":"unsupported","quote":"","why":""}]}`;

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
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to check blogs." }, 403);
    }
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    const b = await req.json();
    const title = str(b.title, 200);
    const intro = str(b.intro, 4000);
    const sections = (Array.isArray(b.sections) ? b.sections : []).slice(0, 12).map((s: any) => ({ h: str(s?.h, 160), t: str(s?.t, 4000) }));
    const faq = (Array.isArray(b.faq) ? b.faq : []).slice(0, 10).map((f: any) => ({ q: str(f?.q, 200), a: str(f?.a, 800) }));
    if (!title || (!intro && !sections.length)) return json({ error: "There is nothing to check yet." }, 400);

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, "review", b.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);

    const biz = b.business ?? {};
    const facts = [
      str(biz.name, 80) && `Business: ${str(biz.name, 80)}.`,
      str(biz.summary, 600) && `About the business: ${str(biz.summary, 600)}`,
      str(biz.address, 200) && `Address: ${str(biz.address, 200)}.`,
      str(biz.timings, 120) && `Timings: ${str(biz.timings, 120)}.`,
      str(biz.facts, 1500) && `Facts: ${str(biz.facts, 1500)}`,
    ].filter(Boolean).join("\n") || "(the business gave no facts, so nothing specific about it may be stated)";
    const existing = (Array.isArray(b.existingTitles) ? b.existingTitles : []).slice(0, 80).map((t: unknown) => str(t, 120)).filter(Boolean);
    const blogText = [
      `TITLE: ${title}`,
      `SEARCH TITLE: ${str(b?.seo?.title, 90)}`,
      `SEARCH DESCRIPTION: ${str(b?.seo?.description, 220)}`,
      `INTRODUCTION:\n${intro}`,
      ...sections.map((s: { h: string; t: string }) => `SECTION: ${s.h}\n${s.t}`),
      ...faq.map((f: { q: string; a: string }) => `QUESTION: ${f.q}\nANSWER: ${f.a}`),
    ].join("\n\n");

    const user = `Facts the business gave (the only things that may be stated about it):
${facts}

${rulesForPrompt(asKind(biz.kind), str(biz.neverSay, 300))}

Existing blogs (titles):
${existing.map((t: string) => `- ${t}`).join("\n") || "(none)"}

The blog to check:
${blogText}`;

    // A checker should be steady, not creative: the lowest setting, whatever the writer uses.
    const { res, model } = await chatWithPolicy(key, guard.policy, { messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }], temperature: 0.1 });
    if (!res.ok) {
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      console.error("blog-agent-review gateway error", res.status, (await res.text()).slice(0, 300));
      return json({ error: "The AI service could not check the blog." }, 502);
    }
    const data = await res.json();
    await guard.record({ usage: data?.usage, model });
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    const raw = (content.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? content).trim();
    let p: any;
    try {
      p = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (!m) return json({ error: "The AI reply could not be read. Please try again." }, 502);
      p = JSON.parse(m[0]);
    }
    // Only findings whose quote is really in the blog are kept, so a person can always find them.
    const findings: Finding[] = keepRealFindings(p?.findings, blogText);
    return json({ findings, usage: data?.usage });
  } catch (e) {
    console.error("blog-agent-review error", e);
    return json({ error: "Something went wrong while checking the blog." }, 500);
  }
});
