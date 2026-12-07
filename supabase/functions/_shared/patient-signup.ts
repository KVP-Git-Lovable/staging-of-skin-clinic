/**
 * Creating a patient profile from WhatsApp for a number the clinic does not know.
 *
 * The bot asks for name, phone, email, gender and date of birth. Every answer is checked here, in code,
 * so a wrong or half-typed answer can never create a bad profile whatever the AI said.
 * Pure functions: no database, so they can be tested.
 *
 * - Name needs a first name; the last name is optional (saved as empty, as the clinic already does).
 * - Phone: ten digits starting 6-9 (a leading +91 / 91 / 0 is dropped).
 * - Email is required and must look like an email.
 * - Gender: Male, Female or Other (1/2/3, m/f/o also accepted).
 * - Date of birth as DD/MM/YY (DD/MM/YYYY and - . separators also work). A two-digit year is read as
 *   20YY, unless that would be in the future, then 19YY. It must be a real date, not in the future,
 *   and not more than 110 years ago.
 */

export interface SignupInput {
  full_name?: unknown;
  phone?: unknown;
  email?: unknown;
  gender?: unknown;
  date_of_birth?: unknown;
}

export interface SignupOk {
  ok: true;
  firstName: string;
  lastName: string;
  email: string;
  gender: "Male" | "Female" | "Other";
  dateOfBirth: string;
  /** Shown back to the patient as DD/MM/YYYY. */
  dobText: string;
  /** Ten digits of the number the patient typed. */
  typedLast10: string;
}
export interface SignupBad { ok: false; error: string }

/** "suyog" and "SUYOG" become "Suyog"; a name already mixed-case ("D'Souza", "McDonald") is left alone. */
const titleCase = (w: string) => (w === w.toLowerCase() || w === w.toUpperCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;

export function last10(raw: unknown): string {
  return String(raw ?? "").replace(/\D/g, "").slice(-10);
}

export function parseGender(raw: unknown): "Male" | "Female" | "Other" | null {
  const g = String(raw ?? "").trim().toLowerCase().replace(/[.!]/g, "");
  if (["1", "male", "m", "man", "boy"].includes(g)) return "Male";
  if (["2", "female", "f", "woman", "girl"].includes(g)) return "Female";
  if (["3", "other", "o", "others", "non-binary", "nonbinary"].includes(g)) return "Other";
  return null;
}

export function validateSignup(input: SignupInput, now: Date = new Date(), indiaYear?: number): SignupOk | SignupBad {
  const name = String(input.full_name ?? "").trim().replace(/\s+/g, " ");
  const words = name.split(" ").filter(Boolean);
  if (words.length < 1) return { ok: false, error: "I need the patient's name. Ask for it." };
  if (!words.every((w) => /^[\p{L}][\p{L}.'-]*$/u.test(w)) || name.length > 80) {
    return { ok: false, error: "That name does not look right. Ask for the full name again, letters only." };
  }

  const email = String(input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
    return { ok: false, error: "That email id does not look right. Ask for it again, for example name@gmail.com. An email is required." };
  }

  const gender = parseGender(input.gender);
  if (!gender) return { ok: false, error: "Gender must be Male, Female or Other. Ask again." };

  const dob = parseSignupDob(input.date_of_birth, now, indiaYear);
  if ("error" in dob) return { ok: false, error: dob.error };

  const typed = last10(input.phone);
  if (!/^[6-9]\d{9}$/.test(typed)) {
    return { ok: false, error: "That phone number does not look right. It needs 10 digits. Ask again." };
  }

  return {
    ok: true,
    firstName: titleCase(words[0]),
    lastName: words.slice(1).map(titleCase).join(" "), // may be empty: a last name is optional
    email,
    gender,
    dateOfBirth: dob.iso,
    dobText: dob.text,
    typedLast10: typed,
  };
}

/** DD/MM/YY or DD/MM/YYYY (separators / - .) to an ISO date. */
export function parseSignupDob(raw: unknown, now: Date = new Date(), indiaYear?: number): { ok: true; iso: string; text: string } | SignupBad {
  const bad: SignupBad = { ok: false, error: "The date of birth must be a real date as DD/MM/YY, for example 25/03/95. Ask again." };
  const m = String(raw ?? "").trim().match(/^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{2}|\d{4})$/);
  if (!m) return bad;
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const thisYear = indiaYear ?? ist.getUTCFullYear();
  const day = Number(m[1]), month = Number(m[2]);
  let year = Number(m[3]);
  if (m[3].length === 2) year = 2000 + year > thisYear ? 1900 + year : 2000 + year;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return bad;
  const today = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  if (d.getTime() > today) return { ok: false, error: "That date of birth is in the future. Ask again." };
  if (thisYear - year > 110) return bad;
  const p = (n: number) => String(n).padStart(2, "0");
  return { ok: true, iso: `${year}-${p(month)}-${p(day)}`, text: `${p(day)}/${p(month)}/${year}` };
}
