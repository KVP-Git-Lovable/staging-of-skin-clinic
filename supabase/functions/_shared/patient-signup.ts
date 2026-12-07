/**
 * Creating a patient profile from WhatsApp for a number the clinic does not know.
 *
 * The bot asks for name, phone, email, gender and age. Every answer is checked here, in code,
 * so a wrong or half-typed answer can never create a bad profile whatever the AI said.
 * Pure functions: no database, so they can be tested.
 *
 * - Name needs a first name; the last name is optional (saved as empty, as the clinic already does).
 * - Phone: ten digits starting 6-9 (a leading +91 / 91 / 0 is dropped).
 * - Email is required and must look like an email.
 * - Gender: Male, Female or Other (1/2/3, m/f/o also accepted).
 * - Age 1 to 110. The patient table keeps a date of birth, so the age is saved as 1 January of the
 *   birth year, and a note says it came from an age, not an exact date.
 */

export interface SignupInput {
  full_name?: unknown;
  phone?: unknown;
  email?: unknown;
  gender?: unknown;
  age?: unknown;
}

export interface SignupOk {
  ok: true;
  firstName: string;
  lastName: string;
  email: string;
  gender: "Male" | "Female" | "Other";
  dateOfBirth: string;
  age: number;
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

  const ageNum = Number(String(input.age ?? "").replace(/[^\d.]/g, ""));
  if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 110) {
    return { ok: false, error: "The age must be a whole number from 1 to 110. Ask again." };
  }

  const typed = last10(input.phone);
  if (!/^[6-9]\d{9}$/.test(typed)) {
    return { ok: false, error: "That phone number does not look right. It needs 10 digits. Ask again." };
  }

  const year = indiaYear ?? new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCFullYear();
  return {
    ok: true,
    firstName: titleCase(words[0]),
    lastName: words.slice(1).map(titleCase).join(" "), // may be empty: a last name is optional
    email,
    gender,
    dateOfBirth: `${year - ageNum}-01-01`,
    age: ageNum,
    typedLast10: typed,
  };
}
