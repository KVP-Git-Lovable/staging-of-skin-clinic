import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { last10, parseGender, validateSignup } from "../../supabase/functions/_shared/patient-signup";

const good = { full_name: "suyog hegde", phone: "+91 91481 81465", email: "Suyog@Gmail.com", gender: "1", age: "23" };

describe("new patient sign-up rules", () => {
  it("accepts good answers and tidies them", () => {
    const v = validateSignup(good, new Date("2026-12-07T10:00:00Z"));
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.firstName).toBe("Suyog");
      expect(v.lastName).toBe("Hegde");
      expect(v.email).toBe("suyog@gmail.com");
      expect(v.gender).toBe("Male");
      expect(v.dateOfBirth).toBe("2003-01-01");
      expect(v.typedLast10).toBe("9148181465");
    }
  });
  it("needs a first name; the last name is optional", () => {
    const one = validateSignup({ ...good, full_name: "Megha" });
    expect(one.ok && one.firstName).toBe("Megha");
    expect(one.ok && one.lastName).toBe("");
    expect(validateSignup({ ...good, full_name: "" }).ok).toBe(false);
    expect(validateSignup({ ...good, full_name: "Suyog 123" }).ok).toBe(false);
  });
  it("keeps names that are already mixed case", () => {
    const v = validateSignup({ ...good, full_name: "Rahul D'Souza" });
    expect(v.ok && v.lastName).toBe("D'Souza");
  });
  it("requires a real email", () => {
    for (const e of ["", "abc@", "abc", "a b@c.com", "a@b"]) expect(validateSignup({ ...good, email: e }).ok).toBe(false);
  });
  it("only accepts Male, Female or Other (also 1/2/3)", () => {
    expect(parseGender("2")).toBe("Female");
    expect(parseGender("Other")).toBe("Other");
    expect(parseGender("robot")).toBeNull();
    expect(validateSignup({ ...good, gender: "x" }).ok).toBe(false);
  });
  it("keeps age between 1 and 110", () => {
    for (const a of ["0", "111", "abc", "", "2.5"]) expect(validateSignup({ ...good, age: a }).ok).toBe(false);
    expect(validateSignup({ ...good, age: "110" }).ok).toBe(true);
  });
  it("needs a ten digit Indian mobile number and drops +91 / 0", () => {
    expect(last10("+91 98765 43210")).toBe("9876543210");
    expect(validateSignup({ ...good, phone: "12345" }).ok).toBe(false);
    expect(validateSignup({ ...good, phone: "5550100001" }).ok).toBe(false);
    expect(validateSignup({ ...good, phone: "09876543210" }).ok).toBe(true);
  });
});

describe("the bot's sign-up chat", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("runs for a number with no patient, instead of the 'not registered' text", () => {
    expect(src).toContain("runRegistrationChat(sb, phone, userBody, signupHistory)");
  });
  it("creates the profile only through the checked tool, after a duplicate check", () => {
    expect(src).toContain('name: "register_patient"');
    expect(src).toContain("validateSignup(args || {})");
    expect(src).toContain('.in("phone_last10", numbers)');
    expect(src).toContain('.ilike("email", v.email)');
  });
  it("marks the profile as made by the WhatsApp bot, and never says whose profile a duplicate is", () => {
    expect(src).toContain('const SIGNUP_SOURCE = "WhatsApp Bot"');
    // registered_at is filled in by the database itself; writing it makes the insert fail
    expect(src.slice(src.indexOf("const row: any"), src.indexOf("const row: any") + 400)).not.toContain("registered_at");
    expect(src).toContain("Do not say whose profile it is");
  });
  it("ends with the normal welcome and its three options once the profile exists", () => {
    expect(src).toContain("Your profile is created, ${created.first_name}. ✅\\n\\n${greetingReply(created.first_name)}");
  });
});
