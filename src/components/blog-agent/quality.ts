import type { AgentSettings, Blog } from "./types";

// Free writing checks for the Check step (no AI, no credits). They look for typing slips,
// American spellings, very long sentences and left-over placeholder text. Some can be fixed
// with one press. "red" must be fixed, "amber" is a tip.

export interface QualityItem {
  id: string;
  level: "red" | "amber";
  title: string;
  /** Where it is and a short example, so you can find it. */
  detail: string;
  /** Present when one press can fix it. */
  fix?: (b: Blog) => Blog;
}

type Field = { where: string; text: string };

function fields(b: Blog): Field[] {
  return [
    { where: "Introduction", text: b.intro },
    ...b.sections.flatMap((s, i) => [
      { where: `Section ${i + 1} heading`, text: s.h },
      { where: `Section ${i + 1}`, text: s.t },
    ]),
    ...b.faq.flatMap((f, i) => [
      { where: `Question ${i + 1}`, text: f.q },
      { where: `Answer ${i + 1}`, text: f.a },
    ]),
  ].filter((f) => f.text && f.text.trim());
}

/** Applies a text change to every written field (not to web addresses, slug or picture notes). */
export function mapText(b: Blog, fn: (t: string) => string): Blog {
  return {
    ...b,
    intro: fn(b.intro),
    sections: b.sections.map((s) => ({ h: fn(s.h), t: fn(s.t) })),
    faq: b.faq.map((f) => ({ q: fn(f.q), a: fn(f.a) })),
  };
}

const DOUBLED = /\b([A-Za-z]{2,})(\s+)\1\b/gi;
const US_UK: Array<[RegExp, string, string]> = [
  [/\bjewelry\b/gi, "jewellery", "jewelry"],
  [/\bcolor(s|ed|ful)?\b/gi, "colour$1", "color"],
  [/\bfavorite(s)?\b/gi, "favourite$1", "favorite"],
  [/\bcenter(s|ed)?\b/gi, "centre$1", "center"],
  [/\bgray\b/gi, "grey", "gray"],
  [/\bbehavior\b/gi, "behaviour", "behavior"],
  [/\bcustomize(d|s)?\b/gi, "customise$1", "customize"],
  [/\bpersonalize(d|s)?\b/gi, "personalise$1", "personalise"],
];
const PLACEHOLDER = /\b(lorem ipsum|todo|tbd|xxx+|insert (?:text|picture|image) here)\b|\[[^\]\n]{0,40}\]/i;

const keepCase = (from: string, to: string) => (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to);

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function qualityItems(b: Blog, _settings?: AgentSettings): QualityItem[] {
  const out: QualityItem[] = [];
  const fs = fields(b);

  // Placeholder text left in (must fix).
  for (const f of fs) {
    const m = f.text.match(PLACEHOLDER);
    if (m) out.push({ id: `placeholder:${f.where}`, level: "red", title: "Placeholder text is still in the blog", detail: `${f.where}: "${m[0]}"` });
  }

  // Doubled words ("the the").
  const dbl = fs.flatMap((f) => [...f.text.matchAll(DOUBLED)].filter((m) => !/^\d+$/.test(m[1])).map((m) => ({ where: f.where, w: m[0] })));
  if (dbl.length)
    out.push({
      id: "doubled",
      level: "amber",
      title: `${dbl.length} repeated word${dbl.length > 1 ? "s" : ""}`,
      detail: dbl.slice(0, 3).map((d) => `${d.where}: "${d.w}"`).join(" · "),
      fix: (x) => mapText(x, (t) => t.replace(DOUBLED, "$1")),
    });

  // Double spaces.
  const spaces = fs.filter((f) => /[^\S\n]{2,}/.test(f.text.replace(/^\s+/gm, "")));
  if (spaces.length)
    out.push({
      id: "spaces",
      level: "amber",
      title: "Extra spaces between words",
      detail: spaces.slice(0, 4).map((f) => f.where).join(", "),
      fix: (x) => mapText(x, (t) => t.replace(/([^\s])[^\S\n]{2,}/g, "$1 ")),
    });

  // American spellings (the blog is written in British English).
  const us: string[] = [];
  for (const f of fs) for (const [re, , label] of US_UK) if (new RegExp(re.source, "i").test(f.text)) us.push(`${f.where}: "${label}"`);
  if (us.length)
    out.push({
      id: "british",
      level: "amber",
      title: "American spelling (the blog is in British English)",
      detail: [...new Set(us)].slice(0, 4).join(" · "),
      fix: (x) =>
        mapText(x, (t) => {
          let r = t;
          for (const [re, to] of US_UK) r = r.replace(re, (m, g1) => keepCase(m, to.replace("$1", g1 ?? "")));
          return r;
        }),
    });

  // The business name, if the profile lists wrong spellings of it.
  const word = _settings?.profile?.brandWord?.trim();
  const wrong = (_settings?.profile?.brandSpellings ?? []).filter((w) => w && w !== word);
  if (word && wrong.length) {
    const re = new RegExp(`\\b(${wrong.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g");
    const hit = fs.filter((f) => new RegExp(re.source).test(f.text.split(word).join("")));
    if (hit.length)
      out.push({
        id: "brand",
        level: "amber",
        title: `The name should be written "${word}"`,
        detail: hit.slice(0, 4).map((f) => f.where).join(", "),
        fix: (x) => mapText(x, (t) => t.replace(re, word)),
      });
  }

  // Very long sentences.
  const long = fs.flatMap((f) => sentences(f.text).filter((s) => s.split(/\s+/).length > 35).map((s) => ({ where: f.where, s })));
  if (long.length)
    out.push({
      id: "long",
      level: "amber",
      title: `${long.length} very long sentence${long.length > 1 ? "s" : ""} (over 35 words)`,
      detail: long.slice(0, 2).map((l) => `${l.where}: "${l.s.split(/\s+/).slice(0, 8).join(" ")}…"`).join(" · "),
    });

  // Shouting and too many exclamation marks.
  const okCaps = [...(_settings?.profile?.allowedCaps ?? []), (_settings?.profile?.brandWord ?? "").toUpperCase()];
  const shout = fs.flatMap((f) => [...f.text.matchAll(/\b[A-Z]{4,}\b/g)].map((m) => ({ where: f.where, w: m[0] }))).filter((s) => !okCaps.includes(s.w));
  if (shout.length) out.push({ id: "caps", level: "amber", title: "Words in capital letters", detail: shout.slice(0, 4).map((s) => `${s.where}: "${s.w}"`).join(" · ") });
  const bangs = fs.reduce((n, f) => n + (f.text.match(/!/g)?.length ?? 0), 0);
  if (bangs > 3) out.push({ id: "bangs", level: "amber", title: `${bangs} exclamation marks`, detail: "A calm tone feels more trustworthy. Three or fewer is a good limit." });

  // Thin sections, pictures with nothing in them.
  b.sections.forEach((s, i) => {
    const words = s.t.split(/\s+/).filter(Boolean).length;
    if (!s.h.trim() && s.t.trim()) out.push({ id: `nohead:${i}`, level: "amber", title: `Section ${i + 1} has no heading`, detail: "Every section needs a heading." });
    else if (s.h.trim() && words < 25) out.push({ id: `thin:${i}`, level: "amber", title: `Section ${i + 1} is very short (${words} words)`, detail: `"${s.h}"` });
  });
  const empty = b.pictures.map((p, i) => ({ p, i })).filter(({ p }) => !p.src);
  if (empty.length) out.push({ id: "nopic", level: "amber", title: `${empty.length} picture slot${empty.length > 1 ? "s have" : " has"} no picture yet`, detail: "Choose a picture, or remove the empty slot." });

  return out;
}
