import type { Blog, TopicType } from "./types";

const STOP = new Set(
  "a an the of and or to for in on at with your you our is are what how why which do does about from this that guide guides simple plain words really explained between choose choosing every one more it its be can will before after into by as vs".split(
    " ",
  ),
);

export function tokens(text: string): string[] {
  const out = new Set<string>();
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .forEach((raw) => {
      let w = raw;
      if (!w || STOP.has(w)) return;
      w = w.replace(/(ing|es|s|ed)$/, "");
      if (w === "mine") w = "mined";
      if (w === "differ" || w === "difference") w = "diff";
      out.add(w);
    });
  return [...out];
}

/** 0..1: how much of the shorter title is found in the other. */
export function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.length || !B.length) return 0;
  const n = A.filter((x) => B.includes(x)).length;
  return n / Math.min(A.length, B.length);
}

/** The existing blog (any status) that is too close to this title, if any. */
export function similarBlog(title: string, blogs: Blog[]): Blog | null {
  let best: { r: number; b: Blog } | null = null;
  for (const b of blogs) {
    const r = similarity(title, b.title);
    if (r >= 0.6 && (!best || r > best.r)) best = { r, b };
  }
  return best ? best.b : null;
}

/** A topic type that fits a title (by shared words with its name), else the first one in use. */
export function guessType(title: string, types: TopicType[]): string {
  const on = types.filter((x) => x.on);
  const T = tokens(title);
  const best = on
    .map((t) => ({ t, n: tokens(t.name).filter((w) => T.includes(w)).length }))
    .sort((x, y) => y.n - x.n)[0];
  return best && best.n > 0 ? best.t.id : (on[0]?.id ?? "");
}
