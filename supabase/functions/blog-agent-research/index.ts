// Blog Agent: "Find blog opportunities" for the Blog Agent button. New function.
// It reads nothing from the website or the database, writes nothing, and changes nothing.
// There is no live web search yet: it asks the Lovable AI Gateway to ESTIMATE, from its own general
// knowledge, the business profile, the blogs that already exist and the upcoming dates it is given,
// which topics people are likely to search for now. Every score is an estimate and is marked as one.
// The source is swappable: a web-search source can replace this later without changing the app.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { chatWithPolicy, openGuard } from "../_shared/blog-agent-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const score = (v: unknown) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

const RUBRIC = `You estimate blog opportunities for ONE business. You have NO live web access, so never claim to have searched, never quote statistics, search volumes, rankings or dates you were not given, and never name competitors you were not given.
Score every topic from 0 to 100 on four things, each with ONE short reason (under 120 characters):
- trend: how likely people in the business's region are searching or talking about this now, given today's date, the season, the upcoming occasions you are given and your general knowledge.
- fit: how well it matches what the business really sells or does, its customers, its tone, and the facts given. Topics that need claims beyond the facts score low.
- ease: how easy it would be for a small business site to rank. Specific, local, question-style topics are easier; broad head terms and topics large publishers dominate are harder.
- goal: how directly it helps the business goal, and whether a natural next step (visit, enquiry, booking) fits.
Rules for the topics themselves:
- Each is a clearly different question. Titles are 40 to 80 characters, plain and specific.
- Never suggest a topic already covered by an existing title below, or very close to one.
- Never suggest a topic that needs a price, rate or market prediction, a promised result, a medical or investment claim, or anything on the never-say list.
- Do not invent offers, prices, awards or facts about the business.`;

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
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to use the Blog Agent." }, 403);
    }
    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    const b = await req.json();
    const biz = b.business ?? {};
    const name = str(biz.name, 80);
    if (!name) return json({ error: "The business profile needs a name first." }, 400);

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, "research", b.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);
    const types: Array<{ id: string; name: string }> = (Array.isArray(b.types) ? b.types : [])
      .slice(0, 30)
      .map((t: any) => ({ id: str(t?.id, 60), name: str(t?.name, 40) }))
      .filter((t: { id: string; name: string }) => t.id && t.name);
    const typeIds = new Set(types.map((t) => t.id));
    const existing = (Array.isArray(b.existingTitles) ? b.existingTitles : []).slice(0, 150).map((t: unknown) => str(t, 120)).filter(Boolean);
    const occasions = (Array.isArray(b.occasions) ? b.occasions : []).slice(0, 20).map((o: any) => `- ${str(o?.name, 60)}${o?.date ? ` (${str(o.date, 10)}${o?.until ? ` to ${str(o.until, 10)}` : ""})` : ""}${o?.region ? `, ${str(o.region, 40)}` : ""}`).join("\n");
    const today = str(b.today, 10) || new Date().toISOString().slice(0, 10);
    const count = Math.max(4, Math.min(10, Math.round(Number(b.count) || 8)));

    const user = `Today's date: ${today}.
Business: ${name}. ${str(biz.summary, 600)}
Customers: ${str(biz.audience, 300) || "(not given)"}
Tone: ${str(biz.tone, 80) || "(not given)"}
Industry type: ${str(biz.kind, 20) || "general"}
Goal of the blog: ${str(biz.goals, 200) || "(not given)"}
Competitors named by the owner: ${str(biz.competitors, 300) || "(none given)"}
Never say or promise: ${str(biz.neverSay, 300) || "(nothing listed)"}
Facts the business gave (nothing beyond these may be claimed): ${str(biz.facts, 1500) || "(none)"}
Region: ${str(biz.address, 160) || "(not given)"}

Topic types (use the id in "type", or "" if none fits):
${types.map((t) => `${t.id} = ${t.name}`).join("\n") || "(none)"}

Upcoming occasions and seasons:
${occasions || "(none given)"}

Blogs that already exist (do not repeat or come close):
${existing.map((t: string) => `- ${t}`).join("\n") || "(none)"}

Give ${count} blog opportunities, scored. Return ONLY JSON:
{"topics":[{"title":"","type":"","trend":{"score":0,"why":""},"fit":{"score":0,"why":""},"ease":{"score":0,"why":""},"goal":{"score":0,"why":""}}]}`;

    const { res, model } = await chatWithPolicy(key, guard.policy, { messages: [{ role: "system", content: RUBRIC }, { role: "user", content: user }], temperature: 0.4 });
    if (!res.ok) {
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      console.error("blog-agent-research gateway error", res.status, (await res.text()).slice(0, 300));
      return json({ error: "The AI service could not find blog opportunities." }, 502);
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
    const seen = new Set<string>();
    const topics = (Array.isArray(p?.topics) ? p.topics : [])
      .map((t: any) => ({
        title: str(t?.title, 120),
        type: typeIds.has(str(t?.type, 60)) ? str(t?.type, 60) : "",
        trend: { score: score(t?.trend?.score), why: str(t?.trend?.why, 140) },
        fit: { score: score(t?.fit?.score), why: str(t?.fit?.why, 140) },
        ease: { score: score(t?.ease?.score), why: str(t?.ease?.why, 140) },
        goal: { score: score(t?.goal?.score), why: str(t?.goal?.why, 140) },
      }))
      .filter((t: { title: string }) => {
        const k = t.title.toLowerCase();
        if (t.title.length < 12 || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, count);
    if (!topics.length) return json({ error: "The AI sent no usable topics. Please try again." }, 502);
    return json({ topics, source: "ai-knowledge", estimated: true, usage: data?.usage });
  } catch (e) {
    console.error("blog-agent-research error", e);
    return json({ error: "Something went wrong while finding blog opportunities." }, 500);
  }
});
