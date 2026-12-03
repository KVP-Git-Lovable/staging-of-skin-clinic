import type { AgentSettings, Blog } from "./types";

// Words in a blog that link to pages of the website come from the business profile
// (Settings). Nothing here talks to the website.
export type LinkTerm = { term: string; to: string; label: string };

export interface FoundLink {
  phrase: string;
  to: string;
  label: string;
  where: string;
  removed: boolean;
}

function chunks(b: Blog): Array<{ text: string; where: string }> {
  const out: Array<{ text: string; where: string }> = [];
  String(b.intro || "")
    .split(/\n\s*\n/)
    .filter(Boolean)
    .forEach((p) => out.push({ text: p, where: "Introduction" }));
  b.sections.forEach((s, i) => {
    String(s.t || "")
      .split("\n")
      .forEach((line) => {
        const t = line.replace(/^- /, "").replace(/\*\*/g, "").trim();
        if (t && !t.includes(" | ")) out.push({ text: t, where: `Section ${i + 1}` });
      });
  });
  return out;
}

/** The earliest remaining collection word in some text (longest word wins a tie). */
function nextMatch(rest: string, used: Set<string>, terms: LinkTerm[]) {
  let best: { idx: number; len: number; t: LinkTerm } | null = null;
  for (const t of terms) {
    if (used.has(t.to)) continue;
    const m = new RegExp(`(^|[^A-Za-z])(${t.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![A-Za-z])`, "i").exec(rest);
    if (!m) continue;
    const idx = m.index + m[1].length;
    if (!best || idx < best.idx || (idx === best.idx && t.term.length > best.t.term.length)) {
      best = { idx, len: m[2].length, t };
    }
  }
  return best;
}

/**
 * First mention of each collection only, up to the maximum in Settings.
 * Removed links are still listed (flagged) so they can be added back.
 */
export function findLinks(b: Blog, settings: AgentSettings): FoundLink[] {
  if (!settings.links.on) return [];
  const used = new Set<string>();
  const found: FoundLink[] = [];
  let active = 0;
  for (const c of chunks(b)) {
    let rest = c.text;
    for (;;) {
      const best = nextMatch(rest, used, settings.profile?.links ?? []);
      if (!best) break;
      const removed = !!b.noLink[best.t.to];
      if (!removed && active >= settings.links.max) break;
      used.add(best.t.to);
      if (!removed) active += 1;
      found.push({ phrase: rest.slice(best.idx, best.idx + best.len), to: best.t.to, label: best.t.label, where: c.where, removed });
      rest = rest.slice(best.idx + best.len);
    }
  }
  return found;
}

export interface LinkSegment {
  text: string;
  /** Set when this piece of text is a link. */
  to?: string;
  label?: string;
}

/**
 * Turns text into pieces with the same links findLinks would find. Call it on each line
 * in reading order (introduction first, then each section) so the "first mention only"
 * and "most links" rules match the Check step.
 */
export function makeLinker(b: Blog, settings: AgentSettings) {
  const used = new Set<string>();
  let active = 0;
  return (text: string): LinkSegment[] => {
    if (!settings.links.on) return [{ text }];
    const out: LinkSegment[] = [];
    let rest = text;
    for (;;) {
      const best = nextMatch(rest, used, settings.profile?.links ?? []);
      if (!best) break;
      const removed = !!b.noLink[best.t.to];
      if (!removed && active >= settings.links.max) break;
      used.add(best.t.to);
      if (!removed) active += 1;
      if (best.idx > 0) out.push({ text: rest.slice(0, best.idx) });
      out.push({ text: rest.slice(best.idx, best.idx + best.len), ...(removed ? {} : { to: best.t.to, label: best.t.label }) });
      rest = rest.slice(best.idx + best.len);
    }
    if (rest) out.push({ text: rest });
    return out;
  };
}

export const activeLinkCount = (b: Blog, s: AgentSettings) => findLinks(b, s).filter((l) => !l.removed).length;
