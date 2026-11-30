import { assertEquals } from "jsr:@std/assert@1";
import { withoutExcluded } from "./comms-journey-exclusions.ts";
import { hashedAudienceRow, singleUserUpload } from "./comms-meta-audience.ts";
import { parseCanvas, validateCanvas } from "./comms-journey-graph.ts";

Deno.test("excluded patients are removed and counted", () => {
  const { kept, removed } = withoutExcluded([{ id: "a" }, { id: "b" }, { id: "c" }], new Set(["b"]));
  assertEquals(kept.map((p) => p.id), ["a", "c"]);
  assertEquals(removed, 1);
});

Deno.test("only hashes are produced, with the country code kept on the phone", async () => {
  const row = await hashedAudienceRow({ email: " Asha@Example.com ", phone_e164: "+919876543210" });
  // SHA-256 of "asha@example.com" and "919876543210".
  const hex = async (v: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  assertEquals(row, [await hex("asha@example.com"), await hex("919876543210")]);
  assertEquals(JSON.stringify(row).includes("9876543210"), false);
});

Deno.test("a bare ten digit number or an invalid email is not uploaded", async () => {
  assertEquals(await hashedAudienceRow({ email: "nope", phone_e164: "9876543210" }), null);
  assertEquals((await hashedAudienceRow({ email: "a@b.co", phone_e164: null }))?.[1], "");
});

Deno.test("upload body carries one row", () => {
  const body = singleUserUpload(["e", "p"], 1000, 0.5);
  assertEquals(body.payload, { schema: ["EMAIL", "PHONE"], data: [["e", "p"]] });
  assertEquals(body.session.estimated_num_total, 1);
});

const base = (nodes: unknown[]) => parseCanvas({
  nodes: [
    { id: "entry", type: "entry", position: { x: 0, y: 0 }, data: {} },
    { id: "m", type: "message", position: { x: 0, y: 1 }, data: { template_id: "t" } },
    ...nodes,
  ],
  edges: [{ id: "e", source: "entry", target: "m" }],
});

Deno.test("a Meta Ad step needs an ad set, and two steps cannot share one", () => {
  const node = (id: string, ad_set_id?: string) => ({ id, type: "meta_ad", position: { x: 0, y: 2 }, data: ad_set_id ? { ad_set_id } : {} });
  assertEquals(validateCanvas(base([node("a")])).some((e) => e.includes("needs an ad set")), true);
  assertEquals(validateCanvas(base([node("a", "s1")])), []);
  assertEquals(validateCanvas(base([node("a", "s1"), node("b", "s1")])).some((e) => e.includes("same ad set")), true);
});

import { metaActivationProblems } from "./comms-journey-meta.ts";

const NOW = new Date("2026-11-27T06:00:00Z");
const adNode = (data: Record<string, unknown>) => parseCanvas({ nodes: [{ id: "ad", type: "meta_ad", position: { x: 0, y: 0 }, data }], edges: [] }).nodes;
const journey = { start_date: "2026-12-01T04:00:00Z", end_date: "2026-12-10T04:00:00Z", budget_cap: 5000 };

Deno.test("activation needs the audience replacement confirmed until the step is linked", () => {
  const nodes = adNode({ ad_set_id: "s1", ad_set_name: "Skin" });
  assertEquals(metaActivationProblems(journey, nodes, [], {}, NOW).some((p) => p.includes("Confirm")), true);
  assertEquals(metaActivationProblems(journey, nodes, [{ node_id: "ad", ad_set_id: "s1" }], {}, NOW), []);
  assertEquals(metaActivationProblems(journey, adNode({ ad_set_id: "s1", audience_replace_confirmed: true }), [], {}, NOW), []);
});

Deno.test("a linked step cannot be moved to another ad set", () => {
  const p = metaActivationProblems(journey, adNode({ ad_set_id: "s2" }), [{ node_id: "ad", ad_set_id: "s1" }], {}, NOW);
  assertEquals(p.some((x) => x.includes("different ad set")), true);
});

Deno.test("bad dates and budgets block activation before anything changes on Meta", () => {
  const link = [{ node_id: "ad", ad_set_id: "s1" }];
  const past = adNode({ ad_set_id: "s1", schedule_mode: "custom", ad_end_at: "2026-11-01T00:00:00Z" });
  assertEquals(metaActivationProblems(journey, past, link, {}, NOW).some((x) => x.includes("future")), true);
  const share = adNode({ ad_set_id: "s1", budget_mode: "share", budget_share_pct: 50 });
  assertEquals(metaActivationProblems({ ...journey, budget_cap: null }, share, link, { s1: "2026-12-30T00:00:00Z" }, NOW).some((x) => x.includes("Budget Cap")), true);
  assertEquals(metaActivationProblems(journey, share, link, { s1: "2026-12-30T00:00:00Z" }, NOW), []);
});
