// Blog Agent: the Ready check, and the AI reviewer's findings as checks on a blog.
// One place decides whether a blog may be marked Ready (or sent for approval), and says why not
// in plain words. It has no imports from the app, so the rules can be tested on their own.

/** A check stored on a blog (the same shape as BlogCheck in types.ts). */
export interface Check {
  text: string;
  level: "good" | "warn" | "bad";
  source?: "reviewer";
  quote?: string;
  ok?: boolean;
}

/** A finding as the AI reviewer function returns it. */
export interface ReviewFinding {
  level: "bad" | "warn";
  kind: string;
  quote: string;
  why: string;
}

const KIND_WORDS: Record<string, string> = {
  unsupported: "Not in your business facts",
  price: "A price or offer",
  promise: "A promise",
  claim: "A health or money claim",
  rule: "Against a fixed rule",
  repeat: "Close to an existing blog",
};

/** The reviewer's findings as checks. No findings is recorded too, so it is known the review ran. */
export function reviewerChecks(findings: ReviewFinding[]): Check[] {
  if (!findings.length) return [{ source: "reviewer", level: "good", text: "AI reviewer: nothing unsupported found" }];
  return findings.map((f) => ({
    source: "reviewer" as const,
    level: f.level,
    quote: f.quote || undefined,
    text: `AI reviewer: ${KIND_WORDS[f.kind] ?? "Please check"}${f.quote ? `: "${f.quote}"` : ""}. ${f.why}`,
  }));
}

/** A blog's checks with the reviewer's part replaced by a new review. */
export const withReview = (checks: Check[] | undefined, findings: ReviewFinding[]): Check[] => [...(checks ?? []).filter((c) => c.source !== "reviewer"), ...reviewerChecks(findings)];

const squash = (s: string) => s.toLowerCase().replace(/[“”"'‘’`*_]/g, "").replace(/\s+/g, " ").trim();

/**
 * Reviewer findings still open: marked "must fix", not accepted by a person, and the quoted
 * words are still in the blog. Rewording or removing the sentence settles a finding by itself.
 */
export function openReviewFindings(checks: Check[] | undefined, blogText: string): Check[] {
  const text = squash(blogText);
  return (checks ?? []).filter((c) => c.source === "reviewer" && c.level === "bad" && !c.ok && (!c.quote || text.includes(squash(c.quote))));
}

/** True once the AI reviewer has read the blog at least once. */
export const wasReviewed = (checks: Check[] | undefined): boolean => (checks ?? []).some((c) => c.source === "reviewer");

export interface GateInput {
  /** Must-fix problems of the search checklist (a price, a percentage, an avoided word, no title). */
  problems: string[];
  score: number;
  targetScore: number;
  /** Titles of the red writing checks (for example placeholder text). */
  redWriting: string[];
  /** "Must fix" results of the fixed safety rules. */
  safetyBad: string[];
  picturesToReview: number;
  /** Whether the quality level asks for the AI reviewer. */
  reviewerOn: boolean;
  reviewed: boolean;
  openFindings: number;
}

export interface GateReason {
  /** The editor step where it is fixed. */
  step: "write" | "check" | "publish";
  text: string;
}

/** Whether a blog may be marked Ready or sent for approval. Every reason is something a person can act on. */
export function readyGate(i: GateInput): { ok: boolean; reasons: GateReason[] } {
  const reasons: GateReason[] = [];
  for (const p of i.problems) reasons.push({ step: "check", text: p });
  for (const s of i.safetyBad) reasons.push({ step: "check", text: s });
  for (const w of i.redWriting) reasons.push({ step: "check", text: w });
  if (i.score < i.targetScore) reasons.push({ step: "check", text: `The search score is ${i.score}; it needs ${i.targetScore}. Open Check and press Improve with AI.` });
  if (i.picturesToReview > 0) reasons.push({ step: "write", text: `${i.picturesToReview} picture${i.picturesToReview > 1 ? "s" : ""} the Blog Agent picked still need${i.picturesToReview > 1 ? "" : "s"} your decision.` });
  if (i.reviewerOn && !i.reviewed) reasons.push({ step: "publish", text: "The AI reviewer has not read this blog yet. Press Ask the AI reviewer." });
  if (i.openFindings > 0) reasons.push({ step: "publish", text: `${i.openFindings} finding${i.openFindings > 1 ? "s" : ""} of the AI reviewer ${i.openFindings > 1 ? "are" : "is"} still open. Change the wording, or mark each one as checked if it is true.` });
  return { ok: reasons.length === 0, reasons };
}
