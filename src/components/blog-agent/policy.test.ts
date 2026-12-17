import { test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_MODEL, applyLevel, defaultPolicy, isLimitMessage, describeLevel, estimateRun, levelOf, mergePolicy, monthSpend, pictureInr, reviewerOn, runChoices, withinLimits } from "./policy.ts";

test("Balanced is the Blog Agent as it was before quality levels, plus the AI reviewer", () => {
  const p = defaultPolicy();
  assert.deepEqual(applyLevel("balanced", p, { on: true, max: 5 }), {
    quality: "balanced", targetScore: 80, improveRounds: 3, picQuality: "standard", maxAiPictures: 4, autoPictures: true, pictureMode: "attach", links: { on: true, max: 5 }, reviewer: true,
  });
});

test("choosing a level copies its values and keeps the links on/off choice", () => {
  const p = defaultPolicy();
  const eco = applyLevel("economy", p, { on: false, max: 8 });
  assert.equal(eco.targetScore, 70);
  assert.equal(eco.improveRounds, 1);
  assert.equal(eco.maxAiPictures, 0);
  assert.equal(eco.picQuality, "fast");
  assert.deepEqual(eco.links, { on: false, max: 5 });
  assert.equal(eco.reviewer, false);
  const best = applyLevel("best", p, { on: true, max: 3 });
  assert.equal(best.targetScore, 90);
  assert.equal(best.picQuality, "premium");
  assert.equal(best.reviewer, true);
});

test("an admin's change to a level is what the level then applies", () => {
  const p = mergePolicy({ levels: { economy: { targetScore: 80, improveRounds: 0, maxAiPictures: 1, linkMax: 3, pictureMode: "suggest" } } });
  const eco = applyLevel("economy", p, { on: true, max: 5 });
  assert.deepEqual([eco.targetScore, eco.improveRounds, eco.maxAiPictures, eco.links.max, eco.pictureMode], [80, 0, 1, 3, "suggest"]);
  // Untouched values and levels keep their defaults.
  assert.equal(eco.picQuality, "fast");
  assert.deepEqual(p.levels.balanced, defaultPolicy().levels.balanced);
});

test("settings saved before levels existed map to the nearest level", () => {
  assert.equal(levelOf({ targetScore: 80, picQuality: "standard" }), "balanced");
  assert.equal(levelOf({}), "balanced");
  assert.equal(levelOf({ targetScore: 90, picQuality: "standard" }), "best");
  assert.equal(levelOf({ targetScore: 80, picQuality: "premium" }), "best");
  assert.equal(levelOf({ targetScore: 70, picQuality: "standard" }), "economy");
  assert.equal(levelOf({ targetScore: 80, picQuality: "fast" }), "economy");
  assert.equal(levelOf({ quality: "economy", targetScore: 90 }), "economy");
  assert.equal(levelOf({ quality: "nonsense", targetScore: 90 }), "best");
});

test("a damaged policy falls back to the defaults and can never loosen a limit", () => {
  for (const bad of [null, undefined, "x", 7, [], { levels: "x", limits: null, rates: 5 }]) assert.deepEqual(mergePolicy(bad), defaultPolicy());
  const p = mergePolicy({
    levels: { best: { targetScore: 95, improveRounds: 99, maxAiPictures: -3, picQuality: "ultra", linkMax: 50, autoPictures: "yes" } },
    limits: { maxRunCapInr: 999999, maxDailyRuns: 1000 },
    rates: { usdToInr: -5, textInUsdPerMillion: "abc", imageUsd: { premium: 1e9 } },
  });
  assert.deepEqual(p.levels.best, { ...defaultPolicy().levels.best, improveRounds: 3, maxAiPictures: 0 });
  assert.deepEqual(p.limits, { maxRunCapInr: 500, maxDailyRuns: 20, monthlyLimitInr: null });
  assert.equal(p.rates.usdToInr, 1);
  assert.equal(p.rates.textInUsdPerMillion, 0.5);
  assert.equal(p.rates.imageUsd.premium, 100);
});

test("the cap and runs a day never go above the admin's limits", () => {
  const p = mergePolicy({ limits: { maxRunCapInr: 20, maxDailyRuns: 5 } });
  assert.deepEqual(withinLimits({ runCapInr: 100, dailyRuns: 20 }, p), { runCapInr: 20, dailyRuns: 5 });
  assert.deepEqual(withinLimits({ runCapInr: 8, dailyRuns: 3 }, p), { runCapInr: 8, dailyRuns: 3 });
  assert.deepEqual(withinLimits({}, p), { runCapInr: 5, dailyRuns: 5 });
  assert.deepEqual(withinLimits({ runCapInr: 0, dailyRuns: -2 }, p), { runCapInr: 5, dailyRuns: 5 });
  assert.deepEqual(runChoices(p), [1, 3, 5]);
  assert.deepEqual(runChoices(defaultPolicy()), [1, 3, 5, 10, 20]);
});

test("the cost hint follows the rates: a Quick run is close to what real runs cost", () => {
  const p = defaultPolicy();
  // Real Quick runs (2 drafts, 5 AI calls, no reviewer) were estimated at about Rs 1.74.
  const noReview = estimateRun({ ...p.levels.balanced, reviewer: false }, p.rates);
  assert.ok(noReview.quickInr > 1.4 && noReview.quickInr < 2.2, `quick without reviewer ${noReview.quickInr}`);
  const bal = estimateRun(p.levels.balanced, p.rates);
  assert.ok(bal.quickInr > noReview.quickInr, "the reviewer adds to the cost");
  assert.equal(pictureInr("standard", p.rates), 6.03);
  assert.equal(bal.deepInr, Math.round((bal.quickInr + 4 * 6.03) * 100) / 100);
  const eco = estimateRun(p.levels.economy, p.rates);
  assert.equal(eco.deepInr, eco.quickInr); // no AI pictures
  // Doubling the exchange rate doubles the estimate.
  const dear = estimateRun(p.levels.balanced, { ...p.rates, usdToInr: 180 });
  assert.ok(Math.abs(dear.quickInr - bal.quickInr * 2) < 0.011, `doubled ${dear.quickInr} vs ${bal.quickInr}`);
});

test("a level is described in plain words", () => {
  const p = defaultPolicy();
  assert.deepEqual(describeLevel(p.levels.economy), ["Aims for a search score of 70", "Up to 1 AI improvement round a blog", "Pictures from your website only", "No second AI check of the facts"]);
  assert.deepEqual(describeLevel(p.levels.best), ["Aims for a search score of 90", "Up to 3 AI improvement rounds a blog", "Up to 4 AI pictures a run in Deep mode (best looking)", "A second AI checks every draft against your business facts"]);
  assert.equal(describeLevel({ ...p.levels.economy, improveRounds: 0 })[1], "Free fixes only, no AI improvement");
});

test("monthSpend adds this month's runs, by the Indian calendar", () => {
  const now = new Date("2026-12-17T06:00:00Z");
  const runs = [
    { createdAt: "2026-12-16T05:00:00Z", estimateInr: 1.74 },
    { createdAt: "2026-12-01T00:10:00Z", estimateInr: 1.68 },
    { createdAt: "2026-11-30T18:40:00Z", estimateInr: 2 }, // 1 Dec 00:10 IST: this month
    { createdAt: "2026-11-30T18:20:00Z", estimateInr: 50 }, // 30 Nov 23:50 IST: last month
    { createdAt: "not a date", estimateInr: 9 },
  ];
  assert.deepEqual(monthSpend(runs, now), { runs: 3, inr: 5.42 });
  assert.deepEqual(monthSpend([], now), { runs: 0, inr: 0 });
});

test("the AI model and creativity are kept only when they are valid", () => {
  assert.deepEqual(defaultPolicy().ai, { model: DEFAULT_MODEL, creativity: "medium" });
  assert.deepEqual(mergePolicy({ ai: { model: "google/gemini-3.1-pro-preview", creativity: "low" } }).ai, { model: "google/gemini-3.1-pro-preview", creativity: "low" });
  for (const bad of ["", "gpt", "https://x.example/y", "a/b c", 5, null]) assert.equal(mergePolicy({ ai: { model: bad } }).ai.model, DEFAULT_MODEL);
  assert.equal(mergePolicy({ ai: { creativity: "wild" } }).ai.creativity, "medium");
});

test("the monthly limit is off unless it is a real amount", () => {
  assert.equal(defaultPolicy().limits.monthlyLimitInr, null);
  for (const off of [0, -5, "", "abc", null, undefined]) assert.equal(mergePolicy({ limits: { monthlyLimitInr: off } }).limits.monthlyLimitInr, null);
  assert.equal(mergePolicy({ limits: { monthlyLimitInr: 750 } }).limits.monthlyLimitInr, 750);
  assert.equal(mergePolicy({ limits: { monthlyLimitInr: 12.6 } }).limits.monthlyLimitInr, 13);
});

test("the server's limit messages are recognised as a stop, other errors are not", () => {
  // The three messages of decide() in supabase/functions/_shared/blog-agent-policy.ts.
  assert.equal(isLimitMessage("The spending cap (₹5) for this run was reached. Drafts already written are kept."), true);
  assert.equal(isLimitMessage("Today's limit of 5 runs has been reached. It can be changed in Settings, under Spending."), true);
  assert.equal(isLimitMessage("Today's limit of 1 run has been reached. It can be changed in Settings, under Spending."), true);
  assert.equal(isLimitMessage("This month's Blog Agent limit of ₹500 has been reached. An admin can raise it in Settings, under Advanced."), true);
  assert.equal(isLimitMessage("AI credits are used up. Please add credits."), false);
  assert.equal(isLimitMessage("The AI writer could not be reached."), false);
});

test("the reviewer follows the chosen level, and old settings follow the level they map to", () => {
  assert.equal(reviewerOn({ reviewer: true }), true);
  assert.equal(reviewerOn({ reviewer: false, quality: "best" }), false);
  assert.equal(reviewerOn({}), true); // old settings are Balanced
  assert.equal(reviewerOn({ targetScore: 70 }), false); // old settings close to Economy
  assert.equal(reviewerOn({}, mergePolicy({ levels: { balanced: { reviewer: false } } })), false);
});
