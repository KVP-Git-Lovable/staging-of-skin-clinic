// Blog Agent button: where the picture for one slot of a draft comes from, and what to tell the
// person when Deep mode cannot make the AI pictures they expect. No imports from the app, so the
// rules can be tested on their own.

export type PictureSource = "ai" | "website" | "none";
/** Why a slot that could have had an AI picture did not get one. */
export type AiSkip = "must-be-real" | "no-brief" | "limit" | "cap";

export interface SlotFacts {
  mode: "quick" | "deep";
  /** The industry rules say this picture must be the company's own photo (a product, a person). */
  mustBeReal: boolean;
  /** The slot says what the picture should show. */
  hasBrief: boolean;
  /** A picture of the company's website fits the slot. */
  hasWebsiteMatch: boolean;
  /** AI pictures this run may still make. */
  aiLeft: number;
  /** One more AI picture still fits under the run's spending cap. */
  canAfford: boolean;
}

/**
 * Quick mode uses the website's pictures only. Deep mode makes an AI picture for every general
 * scene it may (that is what Deep is for), and falls back to a website picture when it may not
 * or the picture cannot be made. A picture that must be real is never made by AI in either mode.
 */
export function choosePictureSource(f: SlotFacts): { first: PictureSource; fallback: PictureSource; aiSkipped: AiSkip | null } {
  const website: PictureSource = f.hasWebsiteMatch ? "website" : "none";
  if (f.mode === "quick") return { first: website, fallback: "none", aiSkipped: null };
  if (f.mustBeReal) return { first: website, fallback: "none", aiSkipped: "must-be-real" };
  const skip: AiSkip | null = !f.hasBrief ? "no-brief" : f.aiLeft <= 0 ? "limit" : !f.canAfford ? "cap" : null;
  if (skip) return { first: website, fallback: "none", aiSkipped: skip };
  return { first: "ai", fallback: website, aiSkipped: null };
}

const rupees = (n: number) => `₹${n < 10 ? (Math.round(n * 100) / 100).toString() : Math.round(n)}`;

/**
 * What to say beside the Mode choice when Deep is selected: nothing when the cap covers every AI
 * picture the quality level allows, otherwise how many it covers and the cap that would be needed.
 * `writingInr` is about what the run spends on text before the pictures.
 */
export function deepModeAdvice(i: { capInr: number; pictureInr: number; maxAiPictures: number; writingInr: number }): { level: "warn" | "info"; text: string } | null {
  if (i.maxAiPictures <= 0) {
    return { level: "warn", text: "Your quality level makes no AI pictures, so Deep mode will use your website pictures like Quick mode. Choose Balanced or Best in Settings to get AI pictures." };
  }
  if (i.pictureInr <= 0) return null;
  const fits = Math.max(0, Math.min(i.maxAiPictures, Math.floor((i.capInr - i.writingInr) / i.pictureInr + 1e-9)));
  if (fits >= i.maxAiPictures) return null;
  const forAll = Math.ceil(i.writingInr + i.maxAiPictures * i.pictureInr);
  const forOne = Math.ceil(i.writingInr + i.pictureInr);
  if (fits === 0) {
    return {
      level: "warn",
      text: `With a spending cap of ${rupees(i.capInr)}, Deep mode cannot make any AI picture: one costs about ${rupees(i.pictureInr)}, on top of about ${rupees(i.writingInr)} for the writing. Raise the cap in Settings (Spending) to at least ${rupees(forOne)} for one picture, or ${rupees(forAll)} for all ${i.maxAiPictures}. Until then your website pictures are used.`,
    };
  }
  return {
    level: "info",
    text: `This cap covers about ${fits} of the ${i.maxAiPictures} AI pictures a run may make (about ${rupees(i.pictureInr)} each). For all of them, set the cap to about ${rupees(forAll)} in Settings (Spending).`,
  };
}

/** The sentence added to the run's "Choosing pictures" step about AI pictures that were not made. */
export function aiSkipNote(skipped: Partial<Record<AiSkip, number>>, i: { capInr: number; pictureInr: number; maxAiPictures: number }): string {
  const parts: string[] = [];
  const n = (k: AiSkip) => skipped[k] ?? 0;
  const pics = (x: number) => `${x} picture${x === 1 ? "" : "s"}`;
  if (n("cap")) parts.push(`${pics(n("cap"))} not made with AI because the spending cap (${rupees(i.capInr)}) would be passed (one costs about ${rupees(i.pictureInr)}); raise the cap in Settings`);
  if (n("limit")) parts.push(`${pics(n("limit"))} not made with AI because ${i.maxAiPictures === 0 ? "your quality level makes no AI pictures" : `a run makes at most ${i.maxAiPictures}`}`);
  if (n("must-be-real")) parts.push(`${pics(n("must-be-real"))} must be your own photo${n("must-be-real") === 1 ? "" : "s"} (a product or a person), so AI was not used`);
  return parts.length ? ` ${parts.join(". ")}.` : "";
}
