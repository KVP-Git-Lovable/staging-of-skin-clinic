/**
 * Who is really on the other end of a WhatsApp number.
 *
 * About one number in five at the clinic carries more than one patient - a
 * family shares a phone. Picking one of them by guesswork and then reading out
 * that person's appointments, or cancelling their booking, is a privacy
 * problem, so on a shared number the bot asks first: the patient's name and
 * date of birth, in one message. These are the pure parts of that check
 * (reading a date, matching a person); the database parts live in the webhook.
 *
 * Honest limit: a family usually knows each other's birthdays, so this stops
 * the wrong person being picked by accident and stops strangers, but it is not
 * a lock against a determined relative. Anything more sensitive than an
 * appointment list should ask for more.
 */

export interface IdentityCandidate {
  id: string;
  first_name: string | null;
  last_name: string | null;
  date_of_birth: string | null; // "YYYY-MM-DD" as stored
}

export type IdentityMatch =
  | { status: "matched"; id: string }
  | { status: "no_date" }          // the message holds no date of birth
  | { status: "no_match" }         // a date was given but no one fits
  | { status: "cannot_verify" }    // the name fits a profile that has no date of birth on file
  | { status: "ambiguous" };       // more than one profile fits (e.g. twins)

function isRealDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** The first date of birth found in free text, as "YYYY-MM-DD", or null. Day comes first (25/03/1990). */
export function parseDateOfBirth(text: string): string | null {
  const t = text || "";
  const iso = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    if (isRealDate(y, m, d)) return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const dmy = t.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})\b/);
  if (dmy) {
    const [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
    if (isRealDate(y, m, d)) return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return null;
}

const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

function hasWord(haystack: string, word: string): boolean {
  if (!word) return false;
  return ` ${haystack} `.includes(` ${word} `);
}

/** Does this message name and date-of-birth exactly one of the people on the number? */
export function matchCandidate(text: string, candidates: IdentityCandidate[]): IdentityMatch {
  const dob = parseDateOfBirth(text);
  if (!dob) return { status: "no_date" };
  const words = norm(text);
  const named = candidates.filter((c) => hasWord(words, norm(c.first_name)));
  if (named.length === 0) return { status: "no_match" };
  const fits = named.filter((c) => c.date_of_birth && c.date_of_birth.slice(0, 10) === dob);
  if (fits.length === 1) return { status: "matched", id: fits[0].id };
  if (fits.length > 1) return { status: "ambiguous" };
  if (named.some((c) => !c.date_of_birth)) return { status: "cannot_verify" };
  return { status: "no_match" };
}

/** "switch patient", "someone else", "different person" - the patient wants to be someone else. */
const SWITCH_RE = /\b(switch|change)\s+(the\s+)?(patient|person|profile|user)\b|\b(someone|somebody)\s+else\b|\bdifferent\s+(patient|person)\b|\banother\s+(patient|family member)\b/i;
export function wantsToSwitchPatient(text: string): boolean {
  return SWITCH_RE.test(text || "");
}

/** How long a verified chat stays verified after the last message, and how many wrong tries are allowed. */
export const VERIFIED_MINUTES = 60;
export const MAX_FAILED_ATTEMPTS = 3;
export const LOCK_MINUTES = 30;

export function sessionIsFresh(lastSeenAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!lastSeenAt) return false;
  const t = new Date(lastSeenAt).getTime();
  return Number.isFinite(t) && now.getTime() - t < VERIFIED_MINUTES * 60_000;
}
