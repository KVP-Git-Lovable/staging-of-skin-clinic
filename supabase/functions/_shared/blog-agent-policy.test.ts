import { assertEquals } from "jsr:@std/assert@1";
import { callCostInr, decide, DEFAULT_MODEL, DEFAULT_RATES, isModelId, modelsToTry, readServerPolicy, runIdOf, usageOf, type ServerPolicy } from "./blog-agent-policy.ts";

const base = (over: Partial<ServerPolicy> = {}): ServerPolicy => ({ ...readServerPolicy(null, null), ...over });

Deno.test("with nothing saved, the policy is the Blog Agent's built-in behaviour", () => {
  assertEquals(readServerPolicy(null, null), { model: DEFAULT_MODEL, creativity: "medium", capInr: 5, dailyRuns: 5, monthlyLimitInr: null, rates: DEFAULT_RATES });
  assertEquals(readServerPolicy("junk", 42), readServerPolicy(null, null));
});

Deno.test("the user's cap and runs a day apply, but never above the admin's limits", () => {
  assertEquals(readServerPolicy(null, { runCapInr: 12, dailyRuns: 3 }).capInr, 12);
  assertEquals(readServerPolicy(null, { runCapInr: 12, dailyRuns: 3 }).dailyRuns, 3);
  const tight = readServerPolicy({ limits: { maxRunCapInr: 10, maxDailyRuns: 3 } }, { runCapInr: 100, dailyRuns: 20 });
  assertEquals([tight.capInr, tight.dailyRuns], [10, 3]);
  // A browser cannot raise the limits by sending silly values.
  const silly = readServerPolicy({ limits: { maxRunCapInr: 999999, maxDailyRuns: 5000 } }, { runCapInr: 1e9, dailyRuns: 1e9 });
  assertEquals([silly.capInr, silly.dailyRuns], [500, 20]);
  const broken = readServerPolicy(null, { runCapInr: 0, dailyRuns: -4 });
  assertEquals([broken.capInr, broken.dailyRuns], [5, 5]);
});

Deno.test("the monthly limit is off unless an admin sets a real amount", () => {
  assertEquals(readServerPolicy({ limits: {} }, null).monthlyLimitInr, null);
  assertEquals(readServerPolicy({ limits: { monthlyLimitInr: 0 } }, null).monthlyLimitInr, null);
  assertEquals(readServerPolicy({ limits: { monthlyLimitInr: "abc" } }, null).monthlyLimitInr, null);
  assertEquals(readServerPolicy({ limits: { monthlyLimitInr: 500 } }, null).monthlyLimitInr, 500);
  // The user's own settings cannot set it.
  assertEquals(readServerPolicy(null, { limits: { monthlyLimitInr: 1 }, monthlyLimitInr: 1 }).monthlyLimitInr, null);
});

Deno.test("the model comes from the admin's settings only when it looks like a model name", () => {
  assertEquals(readServerPolicy({ ai: { model: "google/gemini-3.1-pro-preview", creativity: "low" } }, null).model, "google/gemini-3.1-pro-preview");
  assertEquals(readServerPolicy({ ai: { model: "google/gemini-3.1-pro-preview", creativity: "low" } }, null).creativity, "low");
  for (const bad of ["", "gpt", "https://evil.example/x", "google/../x y", 7, null, "a/b\nInjected: yes"]) {
    assertEquals(readServerPolicy({ ai: { model: bad } }, null).model, DEFAULT_MODEL);
    assertEquals(isModelId(bad), false);
  }
  assertEquals(readServerPolicy({ ai: { creativity: "wild" } }, null).creativity, "medium");
  // The user's settings cannot choose the model.
  assertEquals(readServerPolicy(null, { ai: { model: "openai/gpt-x" }, model: "openai/gpt-x" }).model, DEFAULT_MODEL);
});

Deno.test("the admin's model is tried first, then the built-in one", () => {
  assertEquals(modelsToTry(base({ model: "openai/gpt-x" })), ["openai/gpt-x", DEFAULT_MODEL]);
  assertEquals(modelsToTry(base()), [DEFAULT_MODEL]);
});

Deno.test("usageOf reads the gateway's token counts and guesses a typical size without them", () => {
  assertEquals(usageOf({ prompt_tokens: 2400, completion_tokens: 900 }), { tokensIn: 2400, tokensOut: 900, guessed: false });
  assertEquals(usageOf(undefined), { tokensIn: 6000, tokensOut: 3000, guessed: true });
  assertEquals(usageOf({ prompt_tokens: 0, completion_tokens: 0 }), { tokensIn: 6000, tokensOut: 3000, guessed: true });
});

Deno.test("callCostInr prices text by tokens and pictures by quality", () => {
  // 2,400 read and 900 written at $0.50 and $3.00 a million, Rs 90 a dollar.
  assertEquals(callCostInr({ tokensIn: 2400, tokensOut: 900 }, DEFAULT_RATES), 0.35);
  assertEquals(callCostInr({ tokensIn: 0, tokensOut: 0, images: 1, picQuality: "standard" }, DEFAULT_RATES), 6.03);
  assertEquals(callCostInr({ tokensIn: 0, tokensOut: 0, images: 1, picQuality: "premium" }, DEFAULT_RATES), 12.06);
  assertEquals(callCostInr({ tokensIn: 1e6, tokensOut: 0 }, { ...DEFAULT_RATES, usdToInr: 100 }), 50);
});

Deno.test("a call outside a run is checked against the monthly limit only", () => {
  const p = base({ monthlyLimitInr: 100, capInr: 5, dailyRuns: 1 });
  assertEquals(decide(p, { monthInr: 99.99, runInr: null, otherRunsToday: 50, runStarted: false }), { ok: true });
  const over = decide(p, { monthInr: 100, runInr: null, otherRunsToday: 0, runStarted: false });
  assertEquals(over.ok, false);
  if (!over.ok) {
    assertEquals(over.status, 402);
    assertEquals(over.message.includes("₹100"), true);
  }
  // No monthly limit set: never refused on that ground.
  assertEquals(decide(base(), { monthInr: 1e9, runInr: null, otherRunsToday: 0, runStarted: false }), { ok: true });
});

Deno.test("a run stops at its cap, and a new run is refused once the day's runs are used", () => {
  const p = base({ capInr: 5, dailyRuns: 2 });
  assertEquals(decide(p, { monthInr: 0, runInr: 4.99, otherRunsToday: 1, runStarted: true }), { ok: true });
  const capped = decide(p, { monthInr: 0, runInr: 5, otherRunsToday: 0, runStarted: true });
  assertEquals(capped.ok === false && capped.status === 402 && capped.message.includes("₹5"), true);
  // Third run of the day: refused before it starts.
  const third = decide(p, { monthInr: 0, runInr: 0, otherRunsToday: 2, runStarted: false });
  assertEquals(third.ok === false && third.status === 429 && third.message.includes("2 runs"), true);
  // A run that had already started before the limit was lowered may finish (up to its cap).
  assertEquals(decide(p, { monthInr: 0, runInr: 1, otherRunsToday: 5, runStarted: true }), { ok: true });
  // The monthly limit wins over everything.
  const month = decide(base({ capInr: 5, dailyRuns: 2, monthlyLimitInr: 10 }), { monthInr: 10, runInr: 0, otherRunsToday: 0, runStarted: false });
  assertEquals(month.ok === false && month.message.includes("month"), true);
});

Deno.test("only a real run id is accepted from the browser", () => {
  assertEquals(runIdOf("3F2504E0-4F89-41D3-9A0C-0305E82C3301"), "3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  for (const bad of [undefined, null, "", "run-1", 5, "3f2504e0-4f89-41d3-9a0c-0305e82c3301; drop table x", {}]) assertEquals(runIdOf(bad), null);
});
