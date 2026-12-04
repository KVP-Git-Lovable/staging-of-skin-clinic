/**
 * Keeps the AI's WhatsApp text clean.
 *
 * WhatsApp shows bold when the words sit between SINGLE asterisks, like *Friday, 4 December*.
 * The AI sometimes writes double asterisks (**bold**), puts spaces inside (* bold *), starts a
 * line with "* " as a bullet, or leaves one asterisk unmatched. WhatsApp then prints the stray
 * asterisks. This turns good bold into single-asterisk bold and removes every other asterisk.
 */
export function cleanWhatsAppText(text: string): string {
  let t = (text || "").replace(/\*{2,}/g, "*");
  // "* item" bullets become "- item"
  t = t.replace(/^[ \t]*\*[ \t]+/gm, "- ");
  const spans: string[] = [];
  // a bold span: one asterisk, words, one asterisk, all on one line
  t = t.replace(/\*([^*\n]+)\*/g, (_m, inner: string) => {
    const words = inner.trim();
    if (!words) return "";
    spans.push(words);
    return `\u0000${spans.length - 1}\u0000`;
  });
  t = t.replace(/\*/g, "");
  return t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => `*${spans[Number(i)]}*`);
}
