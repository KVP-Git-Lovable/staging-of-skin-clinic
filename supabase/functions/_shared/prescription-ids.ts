/**
 * Short, patient-friendly ids for prescriptions, and long replies split for WhatsApp.
 *
 * A prescription in the app is a visit (a "procedure") that has medicines on it,
 * and it has no number a person could read out. The bot therefore shows the first
 * 8 characters of the visit's id, in capitals, as the prescription ID ("3F9A21BC"),
 * next to the date. A patient can reply with that ID, or with "latest".
 * Matching is only ever done inside the patient's OWN list, so an ID that belongs
 * to someone else simply is not found.
 */

export interface PrescriptionRef {
  id: string;
  procedure_date: string | null;
}

/** "3F9A21BC" - the id the patient sees. */
export function rxCode(id: string): string {
  return (id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
}

const normalise = (ref: string) =>
  (ref || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^RX/, "");

/**
 * Choose one prescription from the patient's own list (newest first).
 * `ref` is "latest" / "last" / "recent", or an ID as shown (case, spaces, "Rx-" and "#" ignored).
 * Returns null if nothing, or more than one prescription, fits.
 */
export function pickPrescription<T extends PrescriptionRef>(list: T[], ref: string): T | null {
  const wanted = (ref || "").trim().toLowerCase();
  if (list.length === 0 || !wanted) return null;
  if (["latest", "last", "recent", "newest", "most recent"].includes(wanted)) return list[0];
  const code = normalise(ref);
  if (code.length < 4) return null;
  const hits = list.filter((p) => rxCode(p.id).startsWith(code));
  return hits.length === 1 ? hits[0] : null;
}

/**
 * Split a long reply at line breaks so no WhatsApp message passes `max` characters
 * (the sender cuts anything longer at 1,500). Nothing is dropped.
 */
export function splitForWhatsApp(text: string, max = 1400): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let current = "";
  const push = () => { if (current.trim()) parts.push(current.trimEnd()); current = ""; };
  for (const line of text.split("\n")) {
    // a single line longer than max is cut hard
    let rest = line;
    while (rest.length > max) {
      push();
      parts.push(rest.slice(0, max));
      rest = rest.slice(max);
    }
    if ((current + (current ? "\n" : "") + rest).length > max) push();
    current = current ? `${current}\n${rest}` : rest;
  }
  push();
  return parts;
}
