// Run with: deno test --no-check supabase/functions/_shared/blog-agent-rules.test.ts
// (--no-check because the app's rules.ts imports its types the way the app's bundler allows,
// without a file extension, which Deno's type checker does not accept. The test itself runs.)
import { assertEquals } from "jsr:@std/assert@1";
import * as server from "./blog-agent-rules.ts";
import * as app from "../../../src/components/blog-agent/rules.ts";

// deno-lint-ignore no-explicit-any
const shape = (all: Record<string, any>) =>
  Object.fromEntries(Object.entries(all).map(([k, r]) => [k, {
    kind: r.kind, label: r.label, rules: r.rules, needsApprover: r.needsApprover, disclaimer: r.disclaimer,
    realOnly: r.realOnly ? [r.realOnly.source, r.realOnly.flags] : null,
    banned: r.banned.map((b: { re: RegExp; say: string }) => [b.re.source, b.re.flags, b.say]),
  }]));

Deno.test("the server's industry rules are identical to the app's", () => {
  assertEquals(shape(server.INDUSTRIES), shape(app.INDUSTRIES));
  assertEquals(server.neverSayList("No Buyback, x; Free delivery\nab"), app.neverSayList("No Buyback, x; Free delivery\nab"));
});

Deno.test("forbiddenIn finds the industry's banned wording and the never-say list", () => {
  assertEquals(server.forbiddenIn("Gold prices will rise next month, guaranteed.", "jewellery"), ["a guarantee", "a price or rate prediction"]);
  assertEquals(server.forbiddenIn("This treatment cures acne. Take 500 mg daily.", "clinic"), ["a promised result or cure", "a dosage"]);
  assertEquals(server.forbiddenIn("We offer free resizing for a year.", "jewellery", "free resizing, buyback"), ['"free resizing" (on the never-say list)']);
  assertEquals(server.forbiddenIn("A calm guide to choosing a ring.", "jewellery", "buyback"), []);
  assertEquals(server.forbiddenIn("We are the best in the city.", undefined), ["a 'best in' claim"]);
});

Deno.test("rulesForPrompt lists the industry's rules and the never-say list", () => {
  const p = server.rulesForPrompt("clinic", "instant results, no side effects");
  assertEquals(p.includes("(Clinic)"), true);
  assertEquals(p.includes("- Never promise a result or a cure."), true);
  assertEquals(p.includes("- Never say or promise any of these: instant results; no side effects."), true);
  assertEquals(server.rulesForPrompt(undefined).includes("(General business)"), true);
  assertEquals(server.rulesForPrompt("jewellery").includes("Never say or promise any of these"), false);
});

Deno.test("draftText joins everything a reader sees; asKind accepts only known kinds", () => {
  assertEquals(server.draftText({ title: "T", intro: "I", sections: [{ h: "H", t: "S" }], faq: [{ q: "Q", a: "A" }], seo: { title: "ST", description: "SD" } }), "T\nI\nH\nS\nQ\nA\nST\nSD");
  assertEquals([server.asKind("clinic"), server.asKind("bank"), server.asKind(undefined)], ["clinic", "general", "general"]);
});
