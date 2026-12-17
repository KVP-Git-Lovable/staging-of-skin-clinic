// Blog Agent: makes one AI picture for a blog, from a short description.
// New function. It reads nothing from the database, writes nothing, and does not touch
// the website. It asks the Lovable AI Gateway for an image and returns it, so a person
// can look at it and decide whether to use it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { openGuard } from "../_shared/blog-agent-policy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Models are tried in order, so a model name that is not available on the gateway is skipped
// instead of stopping the feature. BLOG_AGENT_IMAGE_MODEL (optional secret) is tried first.
const MODELS: Record<string, string[]> = {
  fast: ["google/gemini-3.1-flash-image", "google/gemini-2.5-flash-image"],
  standard: ["google/gemini-3.1-flash-image", "google/gemini-2.5-flash-image"],
  premium: ["google/gemini-3-pro-image", "google/gemini-3.1-flash-image", "google/gemini-2.5-flash-image"],
};

const styleFor = (business: any) => {
  const name = String(business?.name ?? "").trim().slice(0, 80);
  const about = String(business?.summary ?? "").trim().slice(0, 300);
  return `A photograph for the blog of ${name || "a business"}${about ? ` (${about})` : ""}. Soft natural light, calm and believable, shallow depth of field, high detail, landscape 16:9.
Strict rules: no text, letters, numbers, logos, brand marks, watermarks or price tags anywhere in the picture. Do not show a recognisable real person's face. Keep any product shown simple and believable; prefer mood, hands, fabric, light and settings over close-up product detail.`;
};

/** Finds the picture in the gateway reply, whichever shape it uses. */
function extractImage(data: any): string | null {
  const msg = data?.choices?.[0]?.message;
  const fromImages = msg?.images?.[0]?.image_url?.url ?? msg?.images?.[0]?.url;
  if (typeof fromImages === "string" && fromImages.startsWith("data:image")) return fromImages;
  if (Array.isArray(msg?.content)) {
    for (const part of msg.content) {
      const u = part?.image_url?.url ?? part?.url;
      if (typeof u === "string" && u.startsWith("data:image")) return u;
    }
  }
  return null;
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
      if (!rpcErr && allowed === false) return json({ error: "You do not have permission to make pictures." }, 403);
      // If the helper does not exist yet (database step not applied), a signed-in user may continue.
    }

    const body = await req.json();
    const brief = String(body.brief ?? "").trim().slice(0, 400);
    if (brief.length < 4) return json({ error: "Say what the picture should show." }, 400);
    const title = String(body.title ?? "").slice(0, 160);
    const quality = ["fast", "standard", "premium"].includes(body.quality) ? body.quality : "standard";

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return json({ error: "LOVABLE_API_KEY is not configured" }, 500);

    // The server's limits (this month, this run's cap, runs a day) and its record of what is used.
    const guard = await openGuard(authHeader, "picture", body.run_id);
    if (guard.refuse) return json({ error: guard.refuse.message, limit: true }, guard.refuse.status);

    const override = Deno.env.get("BLOG_AGENT_IMAGE_MODEL");
    const models = [...(override ? [override] : []), ...MODELS[quality]];
    const prompt = `${styleFor(body.business)}\nBlog title (for context only): ${title || "n/a"}\nThe picture should show: ${brief}`;

    let lastStatus = 0;
    for (const model of models) {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }),
      });
      lastStatus = res.status;
      if (res.status === 429) return json({ error: "Too many requests. Please try again in a minute." }, 429);
      if (res.status === 402) return json({ error: "AI credits are used up. Please add credits." }, 402);
      if (!res.ok) {
        console.error("blog-agent-picture gateway error", model, res.status, (await res.text()).slice(0, 300));
        continue; // this model may not be available; try the next one
      }
      const picJson = await res.json();
      const image = extractImage(picJson);
      if (image) {
        await guard.record({ images: 1, picQuality: quality, model });
        return json({ image, model, usage: picJson?.usage });
      }
      console.error("blog-agent-picture: no image in reply from", model);
    }
    return json({ error: `The AI service could not make a picture (last status ${lastStatus || "none"}). Please try again.` }, 502);
  } catch (e) {
    console.error("blog-agent-picture error", e);
    return json({ error: "Something went wrong while making the picture." }, 500);
  }
});
