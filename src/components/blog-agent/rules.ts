import type { IndustryKind } from "./types";

// Fixed rules by industry type. They are plain code, not AI, so every company gets the same checks
// without extra set-up. A company's own "never say" list (in the business profile) is added to these.
export interface IndustryRules {
  kind: IndustryKind;
  label: string;
  /** Shown to people: what the agent will always follow. */
  rules: string[];
  /** Wording a blog must not contain. `say` names the problem in plain words. */
  banned: Array<{ re: RegExp; say: string }>;
  /** A picture brief with one of these words must come from the company's own photos, never from AI. */
  realOnly: RegExp | null;
  /** Needs a person to approve before it counts as Ready. */
  needsApprover: boolean;
  /** Added to the end of every blog, when set. */
  disclaimer: string | null;
}

const COMMON = [
  { re: /\b(guaranteed|guarantee[sd]?|100% (?:safe|pure|genuine|certain))\b/i, say: "a guarantee" },
  { re: /\b(lifetime|cheapest|lowest price|best price)\b/i, say: "a price or lifetime promise" },
];

export const INDUSTRIES: Record<IndustryKind, IndustryRules> = {
  jewellery: {
    kind: "jewellery",
    label: "Jewellery",
    rules: [
      "Do not predict gold, silver or diamond prices or rates",
      "Do not promise investment returns",
      "Only state purity, hallmark or certificate facts that are in the business profile",
      "Product pictures must be the shop's own photos, never made by AI",
      "Never copy text from other sites",
    ],
    banned: [
      ...COMMON,
      { re: /\b(gold|silver|diamond|platinum)\s+(?:rates?|prices?)\b[^.]{0,60}\b(?:will|going to|expected to|likely to|set to)\s+(?:rise|increase|go up|fall|drop|decrease|go down|cross|touch|reach)/i, say: "a price or rate prediction" },
      { re: /\b(?:invest(?:ment)?s?|returns?)\b[^.]{0,50}\b(?:guaranteed|assured|risk[- ]free|double|safe bet)/i, say: "an investment promise" },
    ],
    realOnly: /\b(ring|necklace|chain|bangle|bracelet|earring|pendant|mangalsutra|anklet|nose ?pin|solitaire|diamond|gold|silver|platinum|jewel(?:lery|ry)|gem|stone|hallmark|bridal set|coin)\b/i,
    needsApprover: false,
    disclaimer: null,
  },
  clinic: {
    kind: "clinic",
    label: "Clinic",
    rules: [
      "A doctor or admin must approve before a blog is Ready",
      "Never promise a result or a cure",
      "Never give dosage or medicine advice",
      "No before-and-after claims and no AI-made faces of patients or doctors",
      "A medical disclaimer is added to every blog",
    ],
    banned: [
      ...COMMON,
      { re: /\b(cures?|cured|miracle|permanent(?:ly)? (?:removes?|removal|gone)|100% results?)\b/i, say: "a promised result or cure" },
      { re: /\bbefore and after\b/i, say: "a before-and-after claim" },
      { re: /\b\d+(?:\.\d+)?\s?(?:mg|mcg|ml|iu)\b/i, say: "a dosage" },
    ],
    realOnly: /\b(face|faces|patient|patients|doctor|doctors|before and after|result|results|skin of|scar)\b/i,
    needsApprover: true,
    disclaimer: "This article is general information and is not medical advice. Please speak to a doctor about your own health.",
  },
  general: {
    kind: "general",
    label: "General business",
    rules: ["Do not promise fixed prices or timelines that are not in the business profile", "Never invent facts, awards or results", "Never copy text from other sites"],
    banned: [...COMMON, { re: /\bbest in (?:the )?(?:city|country|world|india)\b/i, say: "a 'best in' claim" }],
    realOnly: null,
    needsApprover: false,
    disclaimer: null,
  },
};

export const rulesFor = (kind?: IndustryKind): IndustryRules => INDUSTRIES[kind ?? "general"] ?? INDUSTRIES.general;

/** The never-say list from the profile, as separate phrases. */
export const neverSayList = (raw?: string): string[] =>
  (raw ?? "")
    .split(/[,;\n]/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.length >= 3);
