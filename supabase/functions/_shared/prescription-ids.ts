/**
 * The number a patient uses to ask for a prescription: the APPOINTMENT NUMBER.
 *
 * A prescription in the app is a visit (a "procedure") that has medicines on it.
 * The printed prescription already carries "Appointment No: A-1234", worked out
 * from the visit's appointment id (or from the visit itself when it has none).
 * The bot uses exactly that number, so what the patient reads on the document
 * is what they can type. Matching is only ever done inside the patient's OWN
 * list, so a number that belongs to someone else simply is not found.
 *
 * `shortNumFromUuid` is a copy of the one in generate-prescription-pdf, which
 * must not be changed; a test keeps the two in step.
 */

export interface PrescriptionRef {
  id: string;
  appointment_id?: string | null;
  procedure_date: string | null;
}

export function shortNumFromUuid(uuid: string, digits = 4): string {
  const hex = uuid.replace(/-/g, "").slice(0, 8) || "0";
  const number = Number.parseInt(hex, 16) % Math.pow(10, digits);
  return String(number).padStart(digits, "0");
}

/** "A-1234" - as printed on the prescription. */
export function appointmentNo(p: { id: string; appointment_id?: string | null }): string {
  return `A-${shortNumFromUuid(p.appointment_id || p.id, 4)}`;
}

/** What was typed, reduced to its digits: "A-1234", "a1234", "#1234", "1234" all give "1234". */
const digitsOf = (ref: string) => (ref || "").replace(/\D/g, "");

/**
 * Choose one prescription from the patient's own list (newest first).
 * `ref` is "latest" / "last" / "recent", or an appointment number as printed.
 * Returns null if nothing, or more than one prescription, fits.
 */
export function pickPrescription<T extends PrescriptionRef>(list: T[], ref: string): T | null {
  const wanted = (ref || "").trim().toLowerCase();
  if (list.length === 0 || !wanted) return null;
  if (["latest", "last", "recent", "newest", "most recent"].includes(wanted)) return list[0];
  const digits = digitsOf(ref);
  if (digits.length < 1 || digits.length > 4) return null;
  const hits = list.filter((p) => appointmentNo(p) === `A-${digits.padStart(4, "0")}`);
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
