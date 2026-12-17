import { test } from "vitest";
import assert from "node:assert/strict";
import { openReviewFindings, readyGate, reviewerChecks, wasReviewed, withReview, type GateInput } from "./gate.ts";

const clean: GateInput = { problems: [], score: 84, targetScore: 80, redWriting: [], safetyBad: [], picturesToReview: 0, reviewerOn: true, reviewed: true, openFindings: 0 };

test("a blog with nothing open may be marked Ready", () => {
  assert.deepEqual(readyGate(clean), { ok: true, reasons: [] });
  assert.equal(readyGate({ ...clean, score: 80 }).ok, true);
  // With the reviewer off, an unreviewed blog is fine.
  assert.equal(readyGate({ ...clean, reviewerOn: false, reviewed: false }).ok, true);
});

test("each open item blocks Ready and says where to fix it", () => {
  const cases: Array<[Partial<GateInput>, string, RegExp]> = [
    [{ problems: ["The blog quotes a price. Prices change, so please remove it."] }, "check", /quotes a price/],
    [{ safetyBad: ["Contains a guarantee. A person must fix this."] }, "check", /guarantee/],
    [{ redWriting: ["Placeholder text is still in the blog"] }, "check", /Placeholder/],
    [{ score: 79 }, "check", /search score is 79; it needs 80/],
    [{ picturesToReview: 2 }, "write", /2 pictures .* still need your decision/],
    [{ picturesToReview: 1 }, "write", /1 picture .* still needs your decision/],
    [{ reviewed: false }, "publish", /has not read this blog yet/],
    [{ openFindings: 1 }, "publish", /1 finding of the AI reviewer is still open/],
    [{ openFindings: 3 }, "publish", /3 findings of the AI reviewer are still open/],
  ];
  for (const [over, step, re] of cases) {
    const g = readyGate({ ...clean, ...over });
    assert.equal(g.ok, false, JSON.stringify(over));
    assert.equal(g.reasons.length, 1);
    assert.equal(g.reasons[0].step, step);
    assert.match(g.reasons[0].text, re);
  }
  assert.equal(readyGate({ ...clean, score: 10, picturesToReview: 1, openFindings: 2, problems: ["x"] }).reasons.length, 4);
});

test("the reviewer's findings become checks; no findings is recorded as a pass", () => {
  assert.deepEqual(reviewerChecks([]), [{ source: "reviewer", level: "good", text: "AI reviewer: nothing unsupported found" }]);
  const c = reviewerChecks([
    { level: "bad", kind: "unsupported", quote: "comes with an IGI certificate", why: "The facts do not mention IGI." },
    { level: "warn", kind: "repeat", quote: "", why: "Close to 'Ring guide'." },
    { level: "bad", kind: "mystery", quote: "x y z", why: "Odd." },
  ]);
  assert.deepEqual(c[0], { source: "reviewer", level: "bad", quote: "comes with an IGI certificate", text: 'AI reviewer: Not in your business facts: "comes with an IGI certificate". The facts do not mention IGI.' });
  assert.deepEqual(c[1], { source: "reviewer", level: "warn", quote: undefined, text: "AI reviewer: Close to an existing blog. Close to 'Ring guide'." });
  assert.match(c[2].text, /^AI reviewer: Please check: "x y z"\. Odd\.$/);
});

test("a new review replaces the old reviewer checks and keeps the rule checks", () => {
  const before = [{ level: "good" as const, text: "No prices or percentages quoted" }, { source: "reviewer" as const, level: "bad" as const, quote: "old", text: "AI reviewer: old" }];
  const after = withReview(before, []);
  assert.deepEqual(after.map((x) => x.text), ["No prices or percentages quoted", "AI reviewer: nothing unsupported found"]);
  assert.equal(wasReviewed(after), true);
  assert.equal(wasReviewed([{ level: "good", text: "rule" }]), false);
  assert.equal(wasReviewed(undefined), false);
});

test("a finding is settled when its words are gone or a person marks it checked", () => {
  const checks = withReview([], [
    { level: "bad", kind: "unsupported", quote: "comes with an IGI certificate", why: "Not in the facts." },
    { level: "bad", kind: "price", quote: "start at ₹25,000", why: "A price." },
    { level: "warn", kind: "repeat", quote: "", why: "Close to another blog." },
  ]);
  const text = "Every diamond Comes with an  IGI certificate. Rings start at ₹25,000.";
  assert.equal(openReviewFindings(checks, text).length, 2); // the warning never blocks
  // The price sentence was removed.
  assert.deepEqual(openReviewFindings(checks, "Every diamond comes with an IGI certificate.").map((c) => c.quote), ["comes with an IGI certificate"]);
  // A person confirms the certificate statement is true.
  const accepted = checks.map((c) => (c.quote === "comes with an IGI certificate" ? { ...c, ok: true } : c));
  assert.equal(openReviewFindings(accepted, "Every diamond comes with an IGI certificate.").length, 0);
  assert.equal(openReviewFindings(undefined, text).length, 0);
});
