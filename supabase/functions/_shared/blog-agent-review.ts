// Blog Agent reviewer: tidying what the AI reviewer returns. Kept apart so it can be tested.

export interface Finding {
  level: "bad" | "warn";
  kind: "unsupported" | "price" | "promise" | "claim" | "rule" | "repeat";
  /** Words copied from the blog, so a person can find the place. */
  quote: string;
  why: string;
}

const KINDS = ["unsupported", "price", "promise", "claim", "rule", "repeat"] as const;
const squash = (s: string) => s.toLowerCase().replace(/[“”"'‘’`*_]/g, "").replace(/\s+/g, " ").trim();

/**
 * The reviewer's findings, cleaned: only those whose quote really appears in the blog are kept
 * (an AI can misquote; a finding nobody can find is noise), each once, at most `max`.
 * A "repeat" finding has no quote to match and is kept as a warning.
 */
export function keepRealFindings(raw: unknown, blogText: string, max = 8): Finding[] {
  const text = squash(blogText);
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const f of Array.isArray(raw) ? raw : []) {
    const kind = (KINDS as readonly string[]).includes(f?.kind) ? (f.kind as Finding["kind"]) : "unsupported";
    const quote = String(f?.quote ?? "").trim().slice(0, 240);
    const why = String(f?.why ?? "").trim().slice(0, 200);
    if (!why) continue;
    const q = squash(quote);
    if (kind !== "repeat" && (q.length < 8 || !text.includes(q))) continue;
    const id = `${kind}:${q || squash(why)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ level: kind === "repeat" ? "warn" : f?.level === "warn" ? "warn" : "bad", kind, quote, why });
    if (out.length >= max) break;
  }
  return out;
}
