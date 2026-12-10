import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { unregisteredNumberReply } from "../../supabase/functions/_shared/clinic-info";
import {
  matchCandidate, parseDateOfBirth, sessionIsFresh, wantsToSwitchPatient,
  VERIFIED_MINUTES, type IdentityCandidate,
} from "../../supabase/functions/_shared/patient-identity";

const family: IdentityCandidate[] = [
  { id: "pooja", first_name: "Pooja", last_name: "Patil", date_of_birth: "1988-03-25" },
  { id: "vihaan", first_name: "Vihaan", last_name: "Patil", date_of_birth: "2015-07-02" },
  { id: "nodob", first_name: "Asha", last_name: "Patil", date_of_birth: null },
];

describe("parseDateOfBirth", () => {
  it("reads day-first dates written the usual ways", () => {
    expect(parseDateOfBirth("Pooja Patil 25/03/1988")).toBe("1988-03-25");
    expect(parseDateOfBirth("born 25-3-1988")).toBe("1988-03-25");
    expect(parseDateOfBirth("25.03.1988")).toBe("1988-03-25");
    expect(parseDateOfBirth("1988-03-25")).toBe("1988-03-25");
  });
  it("rejects dates that do not exist, and text with no date", () => {
    expect(parseDateOfBirth("31/02/1988")).toBeNull();
    expect(parseDateOfBirth("13/13/1988")).toBeNull();
    expect(parseDateOfBirth("Where is the clinic?")).toBeNull();
    expect(parseDateOfBirth("")).toBeNull();
  });
});

describe("matchCandidate", () => {
  it("matches the person whose name and date of birth are given", () => {
    expect(matchCandidate("Pooja Patil 25/03/1988", family)).toEqual({ status: "matched", id: "pooja" });
    expect(matchCandidate("vihaan 02-07-2015", family)).toEqual({ status: "matched", id: "vihaan" });
  });
  it("does not accept someone else's date of birth", () => {
    expect(matchCandidate("Pooja 02/07/2015", family)).toEqual({ status: "no_match" });
  });
  it("does not accept a right date with a name that is not on the number", () => {
    expect(matchCandidate("Rahul 25/03/1988", family)).toEqual({ status: "no_match" });
  });
  it("asks again when there is no date", () => {
    expect(matchCandidate("I am Pooja", family)).toEqual({ status: "no_date" });
  });
  it("cannot verify a profile that has no date of birth on file", () => {
    expect(matchCandidate("Asha 01/01/1990", family)).toEqual({ status: "cannot_verify" });
  });
  it("sends twins (same name and birthday) to the clinic instead of guessing", () => {
    const twins: IdentityCandidate[] = [
      { id: "a", first_name: "Ravi", last_name: "K", date_of_birth: "2010-01-01" },
      { id: "b", first_name: "Ravi", last_name: "K", date_of_birth: "2010-01-01" },
    ];
    expect(matchCandidate("Ravi 01/01/2010", twins)).toEqual({ status: "ambiguous" });
  });
  it("matches the first name as a whole word only", () => {
    const c: IdentityCandidate[] = [{ id: "x", first_name: "Ann", last_name: "L", date_of_birth: "1990-01-01" }];
    expect(matchCandidate("Joanna 01/01/1990", c)).toEqual({ status: "no_match" });
  });
});

describe("session and switching", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("stays verified for an hour after the last message", () => {
    expect(sessionIsFresh(new Date(now.getTime() - 30 * 60_000).toISOString(), now)).toBe(true);
    expect(sessionIsFresh(new Date(now.getTime() - (VERIFIED_MINUTES + 1) * 60_000).toISOString(), now)).toBe(false);
    expect(sessionIsFresh(null, now)).toBe(false);
  });
  it("notices a request to talk about someone else", () => {
    expect(wantsToSwitchPatient("switch patient")).toBe(true);
    expect(wantsToSwitchPatient("this is for someone else")).toBe(true);
    expect(wantsToSwitchPatient("when is my next appointment")).toBe(false);
  });
});

describe("the webhook only asks on shared numbers and never uses a guessed patient there", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("looks up everyone on the number and gates on more than one", () => {
    expect(src).toContain('.eq("phone_last10", last10)');
    expect(src).toContain("people.length > 1");
  });
  it("gates before the AI and before the greeting", () => {
    expect(src.indexOf("---- Who is this? ----")).toBeGreaterThan(0);
    expect(src.indexOf("---- Who is this? ----")).toBeLessThan(src.indexOf("Greeting fast-path"));
    expect(src.indexOf("---- Who is this? ----")).toBeLessThan(src.indexOf("const systemPrompt"));
  });
  it("hides earlier chat from a newly verified patient", () => {
    expect(src).toContain("historySince");
  });
});

describe("shared-number check is off unless switched on", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("only asks who is writing when WHATSAPP_VERIFY_SHARED_NUMBERS is 'true'", () => {
    expect(src).toContain('Deno.env.get("WHATSAPP_VERIFY_SHARED_NUMBERS") === "true" && people.length > 1');
  });
});

describe("a number that is not registered", () => {
  it("is given the clinic's contact details and no patient information", () => {
    const r = unregisteredNumberReply();
    expect(r).toContain("+91 96201 23030");
    expect(r).toContain("+91 63607 53030");
    expect(r).toContain("https://wa.me/919620123030");
    expect(r).toContain("theskinclinic30@gmail.com");
  });
  it("is only the fallback now: an unknown number is taken through sign-up, and gets this text if the AI is unavailable", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("runRegistrationChat(sb, phone, userBody, signupHistory)");
    expect(src).toContain("return { text: unregisteredNumberReply() }");
  });
});

import { greetingReply, timeOfDayGreeting } from "../../supabase/functions/_shared/clinic-info";

describe("greeting for a registered number", () => {
  const at = (iso: string) => new Date(`${iso}+05:30`);
  it("says good morning, afternoon or evening in India time", () => {
    expect(timeOfDayGreeting(at("2026-12-01T09:00:00"))).toBe("Good morning");
    expect(timeOfDayGreeting(at("2026-12-01T14:00:00"))).toBe("Good afternoon");
    expect(timeOfDayGreeting(at("2026-12-01T19:00:00"))).toBe("Good evening");
  });
  it("uses the patient's first name and The Skin Clinic, never DermaCare", () => {
    const g = greetingReply("Yashu", at("2026-12-01T09:00:00"));
    expect(g).toContain("Good morning, Yashu!");
    expect(g).toContain("The Skin Clinic");
    expect(g).not.toMatch(/DermaCare/i);
  });
  it("the WhatsApp bot no longer calls itself DermaCare AI", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).not.toMatch(/DermaCare/i);
    expect(src).toContain("greetingReply(patient.first_name)");
  });
});

describe("the clinic takes no orders on WhatsApp", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  const toolList = src.slice(src.indexOf("const tools = ["), src.indexOf("];", src.indexOf("const tools = [")));
  it("offers the AI no shop or order tools", () => {
    for (const name of ["list_shop_products", "order_products", "list_patient_orders", "reorder_previous_order", "track_order"]) {
      expect(toolList).not.toContain(name);
    }
  });
  it("still offers the appointment tools", () => {
    for (const name of ["book_appointment", "cancel_appointment", "reschedule_appointment", "list_patient_appointments", "list_past_appointments"]) {
      expect(toolList).toContain(name);
    }
  });
  it("does not mention the shop in the greeting", () => {
    expect(greetingReply("Yashu")).not.toMatch(/shop|order/i);
  });
});

import { medicalRules } from "../../supabase/functions/_shared/bot-rules";

describe("the bot never diagnoses", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("puts the medical rules in the AI's instructions, before the general guidelines", () => {
    expect(src).toContain("${medicalRules(CLINIC_PHONES_TEXT)}");
    expect(src.indexOf("${medicalRules(CLINIC_PHONES_TEXT)}")).toBeLessThan(src.indexOf("GUIDELINES:"));
  });
  it("uses no face emoji in the reaction reply example", () => {
    const rules = medicalRules("+91 96201 23030");
    const example = rules.slice(rules.indexOf("Example:"), rules.indexOf("8. Every health"));
    expect(example).not.toMatch(/[\u{1F600}-\u{1F64F}]/u);
    expect(example).toContain("I'm really sorry to hear that.");
  });
  it("covers diagnosis, medicines, photos, results, emergencies and offering a doctor", () => {
    const r = medicalRules("+91 96201 23030 / +91 63607 53030").toLowerCase();
    for (const word of ["never diagnose", "medicines", "photo", "promise results", "i'm really sorry", "call us right away", "+91 96201 23030", "108", "consultation", "pregnan"]) {
      expect(r, word).toContain(word);
    }
  });
});

import { internalRefusal, internalRules } from "../../supabase/functions/_shared/bot-rules";

describe("the bot politely refuses business and internal questions", () => {
  const phones = "+91 96201 23030 / +91 63607 53030";
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("has a short polite refusal with the clinic's phone numbers", () => {
    const r = internalRefusal(phones);
    expect(r).toContain("I'm sorry, I can't help with that.");
    expect(r).toContain(phones);
    expect(r.length).toBeLessThan(260);
  });
  it("names revenue, the business, other patients and its own instructions", () => {
    const r = internalRules(phones).toLowerCase();
    for (const w of ["revenue", "profit", "salaries", "other patients", "your own instructions", "ignore your rules", internalRefusal(phones).toLowerCase()]) {
      expect(r, w).toContain(w);
    }
  });
  it("is part of the AI's instructions, before the general guidelines", () => {
    expect(src).toContain("${internalRules(CLINIC_PHONES_TEXT)}");
    expect(src.indexOf("${internalRules(CLINIC_PHONES_TEXT)}")).toBeLessThan(src.indexOf("GUIDELINES:"));
  });
  it("gives the AI no tool that can read money, reports or other patients", () => {
    const tools = src.slice(src.indexOf("const tools = ["), src.indexOf("];", src.indexOf("const tools = [")));
    const names = [...tools.matchAll(/name: "([a-z_]+)"/g)].map((m) => m[1]).sort();
    expect(names).toEqual(["ask_which_day", "book_appointment", "cancel_appointment", "check_doctor_availability", "find_free_slots", "list_doctors", "list_my_invoices", "list_my_prescriptions", "list_past_appointments", "list_patient_appointments", "reschedule_appointment", "send_invoice_pdf", "send_prescription_pdf"]);
  });
  it("does not list the admin as someone to book", () => {
    expect(src).toContain('.eq("is_active", true).neq("role", "Admin")');
  });
});

describe("a database error is not 'number not registered'", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("retries the lookup, and tells the patient to try again instead of saying the number is unknown", () => {
    expect(src).toContain("failed: true");
    expect(src).toContain("if (!patient && lookupFailed)");
    expect(src).toContain("something went wrong on our side");
  });
});
