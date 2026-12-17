import { test } from "vitest";
import assert from "node:assert/strict";
import { aiSkipNote, choosePictureSource, deepModeAdvice, type SlotFacts } from "./picture-plan.ts";

const slot = (over: Partial<SlotFacts> = {}): SlotFacts => ({ mode: "deep", mustBeReal: false, hasBrief: true, hasWebsiteMatch: true, aiLeft: 4, canAfford: true, ...over });

test("Deep mode makes an AI picture for a general scene, even when a website picture also fits", () => {
  assert.deepEqual(choosePictureSource(slot()), { first: "ai", fallback: "website", aiSkipped: null });
  assert.deepEqual(choosePictureSource(slot({ hasWebsiteMatch: false })), { first: "ai", fallback: "none", aiSkipped: null });
});

test("Quick mode uses website pictures only", () => {
  assert.deepEqual(choosePictureSource(slot({ mode: "quick" })), { first: "website", fallback: "none", aiSkipped: null });
  assert.deepEqual(choosePictureSource(slot({ mode: "quick", hasWebsiteMatch: false })), { first: "none", fallback: "none", aiSkipped: null });
});

test("a picture that must be real is never made by AI", () => {
  assert.deepEqual(choosePictureSource(slot({ mustBeReal: true })), { first: "website", fallback: "none", aiSkipped: "must-be-real" });
  assert.deepEqual(choosePictureSource(slot({ mustBeReal: true, hasWebsiteMatch: false })), { first: "none", fallback: "none", aiSkipped: "must-be-real" });
  assert.equal(choosePictureSource(slot({ mode: "quick", mustBeReal: true })).first, "website");
});

test("Deep mode falls back to the website when AI is not allowed, and says why", () => {
  assert.deepEqual(choosePictureSource(slot({ aiLeft: 0 })), { first: "website", fallback: "none", aiSkipped: "limit" });
  assert.deepEqual(choosePictureSource(slot({ canAfford: false })), { first: "website", fallback: "none", aiSkipped: "cap" });
  assert.deepEqual(choosePictureSource(slot({ hasBrief: false })), { first: "website", fallback: "none", aiSkipped: "no-brief" });
  // The run's limit is named before the cap when both apply.
  assert.equal(choosePictureSource(slot({ aiLeft: 0, canAfford: false })).aiSkipped, "limit");
});

test("no advice when the cap covers every AI picture the level allows", () => {
  assert.equal(deepModeAdvice({ capInr: 30, pictureInr: 6.03, maxAiPictures: 4, writingInr: 2.68 }), null);
  assert.equal(deepModeAdvice({ capInr: 27, pictureInr: 6.03, maxAiPictures: 4, writingInr: 2.68 }), null);
});

test("a cap too small for one AI picture is a warning with the cap that is needed", () => {
  const a = deepModeAdvice({ capInr: 5, pictureInr: 6.03, maxAiPictures: 4, writingInr: 2.68 });
  assert.equal(a?.level, "warn");
  assert.match(a!.text, /cap of ₹5, Deep mode cannot make any AI picture/);
  assert.match(a!.text, /one costs about ₹6\.03/);
  assert.match(a!.text, /at least ₹9 for one picture, or ₹27 for all 4/);
});

test("a cap that covers some AI pictures says how many", () => {
  const a = deepModeAdvice({ capInr: 15, pictureInr: 6.03, maxAiPictures: 4, writingInr: 2.68 });
  assert.equal(a?.level, "info");
  assert.match(a!.text, /covers about 2 of the 4 AI pictures/);
  assert.match(a!.text, /about ₹27/);
});

test("a quality level without AI pictures says so", () => {
  const a = deepModeAdvice({ capInr: 100, pictureInr: 6.03, maxAiPictures: 0, writingInr: 1.15 });
  assert.equal(a?.level, "warn");
  assert.match(a!.text, /makes no AI pictures/);
});

test("the run's note explains each reason an AI picture was not made", () => {
  assert.equal(aiSkipNote({}, { capInr: 5, pictureInr: 6.03, maxAiPictures: 4 }), "");
  assert.equal(
    aiSkipNote({ cap: 3 }, { capInr: 5, pictureInr: 6.03, maxAiPictures: 4 }),
    " 3 pictures not made with AI because the spending cap (₹5) would be passed (one costs about ₹6.03); raise the cap in Settings.",
  );
  assert.equal(aiSkipNote({ limit: 1 }, { capInr: 50, pictureInr: 6.03, maxAiPictures: 4 }), " 1 picture not made with AI because a run makes at most 4.");
  assert.equal(aiSkipNote({ limit: 2 }, { capInr: 50, pictureInr: 6.03, maxAiPictures: 0 }), " 2 pictures not made with AI because your quality level makes no AI pictures.");
  assert.equal(aiSkipNote({ "must-be-real": 1 }, { capInr: 50, pictureInr: 6.03, maxAiPictures: 4 }), " 1 picture must be your own photo (a product or a person), so AI was not used.");
  assert.match(aiSkipNote({ cap: 1, "must-be-real": 2 }, { capInr: 5, pictureInr: 6.03, maxAiPictures: 4 }), /would be passed.*raise the cap in Settings\. 2 pictures must be your own photos/);
});
