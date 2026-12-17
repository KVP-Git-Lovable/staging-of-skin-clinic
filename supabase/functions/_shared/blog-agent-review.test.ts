import { assertEquals } from "jsr:@std/assert@1";
import { keepRealFindings } from "./blog-agent-review.ts";

const BLOG = `TITLE: Choosing a solitaire ring
INTRODUCTION:
Every Trayi diamond comes with an IGI certificate. Our rings start at ₹25,000 and we offer a lifetime buyback.

SECTION: Cut and sparkle
A well cut stone returns more light, which is why "cut" matters most.`;

Deno.test("keeps findings whose quote is in the blog, drops misquotes and empty ones", () => {
  const out = keepRealFindings([
    { level: "bad", kind: "unsupported", quote: "Every Trayi diamond comes with an IGI certificate", why: "The facts do not mention IGI." },
    { level: "bad", kind: "price", quote: "Our rings start at ₹25,000", why: "A price is quoted." },
    { level: "bad", kind: "unsupported", quote: "We won the Best Jeweller award in 2024", why: "Invented award." },
    { level: "bad", kind: "promise", quote: "lifetime buyback", why: "" },
    { level: "bad", kind: "promise", quote: "ok", why: "Too short to find." },
  ], BLOG);
  assertEquals(out.map((f) => [f.kind, f.level, f.quote]), [
    ["unsupported", "bad", "Every Trayi diamond comes with an IGI certificate"],
    ["price", "bad", "Our rings start at ₹25,000"],
  ]);
});

Deno.test("matching ignores case, quote marks and line breaks", () => {
  const out = keepRealFindings([{ level: "warn", kind: "claim", quote: 'which is why “cut”   matters MOST', why: "Vague." }], BLOG);
  assertEquals(out.length, 1);
  assertEquals(out[0].level, "warn");
});

Deno.test("a repeat needs no quote and is always a warning; duplicates and extras are dropped", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ level: "bad", kind: "repeat", quote: "", why: `Close to existing blog ${i}` }));
  const out = keepRealFindings([{ level: "bad", kind: "repeat", quote: "", why: "Close to an existing blog" }, { level: "bad", kind: "repeat", quote: "", why: "Close to an existing blog" }, ...many], BLOG, 5);
  assertEquals(out.length, 5);
  assertEquals(out.every((f) => f.level === "warn" && f.kind === "repeat"), true);
});

Deno.test("an unknown kind or level is made safe; junk input gives an empty list", () => {
  const out = keepRealFindings([{ level: "catastrophic", kind: "weird", quote: "Our rings start at ₹25,000", why: "x" }], BLOG);
  assertEquals([out[0].kind, out[0].level], ["unsupported", "bad"]);
  for (const junk of [null, undefined, "text", 5, {}, [null, 3, "x"]]) assertEquals(keepRealFindings(junk, BLOG), []);
});
