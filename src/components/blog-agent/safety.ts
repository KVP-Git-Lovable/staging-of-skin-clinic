import { neverSayList, rulesFor } from "./rules";
import type { Blog, BlogCheck, BusinessProfile } from "./types";

/** All the words of a blog that a reader would see. */
export function blogText(b: Blog): string {
  return [b.title, b.intro, ...b.sections.flatMap((s) => [s.h, s.t]), ...b.faq.flatMap((f) => [f.q, f.a]), b.seo.title, b.seo.description].join("\n");
}

/** Wording a topic title or a blog must not use, from the industry rules and the profile's never-say list. */
export function forbiddenIn(text: string, profile?: BusinessProfile): string[] {
  const out: string[] = [];
  const rules = rulesFor(profile?.kind);
  for (const r of rules.banned) if (r.re.test(text)) out.push(r.say);
  const low = text.toLowerCase();
  for (const p of neverSayList(profile?.neverSay)) if (low.includes(p)) out.push(`"${p}" (on the never-say list)`);
  return [...new Set(out)];
}

/** Adds the industry's disclaimer to the end of the last section when it is not already there. */
export function withDisclaimer(b: Blog, profile?: BusinessProfile): Blog {
  const d = rulesFor(profile?.kind).disclaimer;
  if (!d || !b.sections.length || blogText(b).toLowerCase().includes(d.toLowerCase().slice(0, 40))) return b;
  const sections = b.sections.map((s, i) => (i === b.sections.length - 1 ? { ...s, t: `${s.t.trimEnd()}\n\n${d}` } : s));
  return { ...b, sections };
}

/** The safety and fact checks shown on a draft the Blog Agent button wrote. Plain code, no AI. */
export function safetyChecks(b: Blog, profile?: BusinessProfile): BlogCheck[] {
  const rules = rulesFor(profile?.kind);
  const text = blogText(b);
  const checks: BlogCheck[] = [];
  const hits = forbiddenIn(text, profile);
  checks.push(hits.length ? { level: "bad", text: `Contains ${hits.join(", ")}. A person must fix this.` } : { level: "good", text: "No promises, predictions or banned wording found" });
  checks.push(/(?:₹|rs\.?\s?\d|inr\s?\d|\d\s?%|\bper cent\b)/i.test(text) ? { level: "warn", text: "Quotes a price or percentage. Please check it is true." } : { level: "good", text: "No prices or percentages quoted" });
  if (rules.disclaimer) {
    checks.push(text.toLowerCase().includes(rules.disclaimer.toLowerCase().slice(0, 40)) ? { level: "good", text: "Disclaimer added" } : { level: "warn", text: "Disclaimer is missing" });
  }
  if (rules.needsApprover) checks.push({ level: "warn", text: "Needs a doctor or admin to approve before Ready" });
  const empty = b.pictures.filter((p) => p.review === "review" && !p.src && !p.suggest).length;
  if (empty) checks.push({ level: "warn", text: `${empty} picture slot${empty > 1 ? "s need" : " needs"} a photo from the company` });
  return checks;
}
