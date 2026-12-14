import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { checkSlot, doctorHours, formatMinutes, freeSlotMinutes, istParts, nextFreeMinutes, offerByPart, partOfDay } from "../../supabase/functions/_shared/booking-rules";

const at = (ymd: string, hhmm: string) => new Date(`${ymd}T${hhmm}:00+05:30`);
// Thursday 3 Dec 2026, 3:07 PM at the clinic
const now = at("2026-12-03", "15:07");
const VINDYA = "Dr. Vindhya Pai", PUNYA = "Dr. Punya Suvarna", ASHWINI = "Dr. Ashwini Ashokan";
const slot = (d: string, t: string, doc: string, busy: Array<[string, string]> = []) =>
  checkSlot({ start: at(d, t), doctorName: doc, now, busy: busy.map(([a, b]) => ({ start: at(d, a), end: at(d, b) })) });
const code = (r: ReturnType<typeof checkSlot>) => (r.ok ? "ok" : r.code);

describe("booking rules", () => {
  it("reads India time correctly", () => {
    expect(istParts(at("2026-12-04", "00:30"))).toMatchObject({ ymd: "2026-12-04", minutes: 30, weekday: 5 });
  });
  it("accepts a normal free slot", () => {
    expect(code(slot("2026-12-04", "15:00", PUNYA))).toBe("ok");
  });
  it("refuses Sundays", () => {
    expect(code(slot("2026-12-06", "11:00", VINDYA))).toBe("closed");
  });
  it("refuses times that have passed, today and earlier", () => {
    expect(code(slot("2026-12-03", "14:00", VINDYA))).toBe("past");
    expect(code(slot("2026-12-03", "15:00", VINDYA))).toBe("past");
    expect(code(slot("2026-12-02", "11:00", VINDYA))).toBe("past");
    expect(code(slot("2026-12-03", "15:15", VINDYA))).toBe("ok");
  });
  it("only allows the quarter hour", () => {
    expect(code(slot("2026-12-04", "15:10", VINDYA))).toBe("grid");
    for (const t of ["15:00", "15:15", "15:30", "15:45"]) expect(code(slot("2026-12-04", t, VINDYA))).toBe("ok");
  });
  it("keeps to 10:00 AM - 7:15 PM", () => {
    expect(code(slot("2026-12-04", "09:45", VINDYA))).toBe("window");
    expect(code(slot("2026-12-04", "10:00", VINDYA))).toBe("ok");
    expect(code(slot("2026-12-04", "19:15", VINDYA))).toBe("ok");
    expect(code(slot("2026-12-04", "19:30", VINDYA))).toBe("window");
  });
  it("follows each doctor's hours and the visit must end inside them", () => {
    expect(doctorHours(ASHWINI)).toEqual({ from: 11 * 60, to: 19 * 60 + 30 });
    expect(code(slot("2026-12-04", "10:30", ASHWINI))).toBe("doctor_hours");
    expect(code(slot("2026-12-04", "11:00", ASHWINI))).toBe("ok");
    expect(code(slot("2026-12-04", "19:15", ASHWINI))).toBe("ok");
    expect(code(slot("2026-12-04", "18:45", PUNYA))).toBe("ok");
    expect(code(slot("2026-12-04", "19:00", PUNYA))).toBe("doctor_hours");
    expect(code(slot("2026-12-04", "19:15", PUNYA))).toBe("doctor_hours");
  });
  it("allows one patient per doctor per slot", () => {
    const busy: Array<[string, string]> = [["11:00", "11:15"]];
    expect(code(slot("2026-12-04", "11:00", ASHWINI, busy))).toBe("taken");
    expect(code(slot("2026-12-04", "11:15", ASHWINI, busy))).toBe("ok");
    // an older 30 minute visit blocks both of its quarter hours
    const long: Array<[string, string]> = [["11:00", "11:30"]];
    expect(code(slot("2026-12-04", "11:15", ASHWINI, long))).toBe("taken");
    expect(code(slot("2026-12-04", "11:30", ASHWINI, long))).toBe("ok");
  });
  it("names the doctor in the refusal", () => {
    const r = slot("2026-12-04", "11:00", ASHWINI, [["11:00", "11:15"]]);
    expect(r.ok ? "" : r.message).toBe("Dr. Ashwini Ashokan is not available at that time.");
  });
  it("lists free slots and the next two", () => {
    const free = freeSlotMinutes({ ymd: "2026-12-04", doctorName: ASHWINI, now, busy: [{ start: at("2026-12-04", "11:00"), end: at("2026-12-04", "11:30") }] });
    expect(free[0]).toBe(11 * 60 + 30);
    expect(free[free.length - 1]).toBe(19 * 60 + 15);
    expect(nextFreeMinutes(free, 11 * 60, 2).map(formatMinutes)).toEqual(["11:30 AM", "11:45 AM"]);
    // near the end of the day it falls back to the closest ones
    expect(nextFreeMinutes([18 * 60 + 45, 19 * 60], 19 * 60 + 15, 2)).toEqual([18 * 60 + 45, 19 * 60]);
  });
  it("today's list starts after the current time", () => {
    const free = freeSlotMinutes({ ymd: "2026-12-03", doctorName: VINDYA, now, busy: [] });
    expect(free[0]).toBe(15 * 60 + 15);
  });
});

describe("the bot uses the booking rules", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  const body = (name: string) => { const i = src.indexOf(`case "${name}": {`); return src.slice(i, src.indexOf("\n    }\n", i)); };
  it("checks the rules when booking and again right before saving", () => {
    expect(body("book_appointment")).toContain("checkSlot(");
    expect(body("reschedule_appointment")).toContain("checkSlot(");
    expect(body("check_doctor_availability")).toContain("checkSlot(");
  });
  it("saves 15 minute Reserved bookings from the bot, with the concern in the Investigation field", () => {
    const b = body("book_appointment");
    expect(b).toContain("SLOT_MINUTES");
    expect(b).toContain("reason_for_consultation");
    expect(b).toContain("BOT_BOOKED_STATUS");
    expect(b).toContain("source: BOT_SOURCE");
    expect(src).toContain('BOT_SOURCE = "WhatsApp Bot"');
  });
  it("offers a free-slot lookup and tells the bot how to handle partial requests", () => {
    expect(src).toContain('name: "find_free_slots"');
    expect(src).toContain("BOOKING AN APPOINTMENT");
    expect(src).toContain("offerByPart(res.code, r.free");
  });
});

describe("waiting for the clinic to confirm", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  const body = (name: string) => { const i = src.indexOf(`case "${name}": {`); return src.slice(i, src.indexOf("\n    }\n", i)); };
  it("does not send a confirmation template itself - the clinic confirms first", () => {
    expect(src).not.toContain("sendConfirmationTemplate");
    // The only templates the bot sends are the day pickers, from sendInteractive (a single ContentSid use).
    expect(src.split("ContentSid: contentSid").length - 1).toBe(1);
    expect(body("book_appointment")).not.toContain("sendInteractive");
    expect(body("book_appointment")).not.toContain("sendAndLogConfirmation");
    expect(body("reschedule_appointment")).not.toContain("sendAndLogConfirmation");
  });
  it("tells the patient to wait while the clinic checks, and never that it is confirmed", () => {
    expect(src).toContain("Please wait, I will check with the clinic and get back to you.");
    expect(src).toContain("Never say it is confirmed or booked.");
  });
  it("saves the request as Bot Reserved", () => {
    expect(body("book_appointment")).toContain("status: BOT_BOOKED_STATUS");
    expect(body("reschedule_appointment")).toContain("status: BOT_BOOKED_STATUS");
  });
});

describe("the three booking doctors", () => {
  it("shows the three doctors by their full names, and nobody else", async () => {
    const { bookingDoctorName, bookingDoctorRank } = await import("../../supabase/functions/_shared/booking-rules");
    expect(bookingDoctorName("Vindya", "Pai")).toBe("Dr. Vindhya Pai");
    expect(bookingDoctorName("Vindhya", "Pai")).toBe("Dr. Vindhya Pai");
    expect(bookingDoctorName("Punya", "Suvarna")).toBe("Dr. Punya Suvarna");
    expect(bookingDoctorName("Ashwini", "(test)")).toBe("Dr. Ashwini Ashokan");
    expect(bookingDoctorName("Ashwini", "Ashokan")).toBe("Dr. Ashwini Ashokan");
    expect(bookingDoctorName("Devona", "Sequeira")).toBeNull();
    expect(bookingDoctorName("Chandrakumar", "Shetty")).toBeNull();
    expect(bookingDoctorName("P", "Suraksha")).toBeNull();
  });
  it("lists the doctors in the order Vindhya, Punya, Ashwini", async () => {
    const { bookingDoctorRank } = await import("../../supabase/functions/_shared/booking-rules");
    const staff = [["Ashwini", "Ashokan"], ["P", "Suraksha"], ["Punya", "Suvarna"], ["Vindhya", "Pai"]];
    const sorted = staff.filter(([f, l]) => bookingDoctorRank(f, l) < 3).sort((a, b) => bookingDoctorRank(a[0], a[1]) - bookingDoctorRank(b[0], b[1]));
    expect(sorted.map((d) => d[0])).toEqual(["Vindhya", "Punya", "Ashwini"]);
    expect(bookingDoctorRank("P", "Suraksha")).toBe(3);
  });
  it("the bot lists only those doctors, offers 'Any doctor' as option 4, and keeps bold clean", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("bookingDoctorName(d.first_name, d.last_name)");
    expect(src).toContain("4. Any doctor (not sure, you choose for me)");
    expect(src).not.toContain('NEVER offer an "any doctor" option');
    expect(src).toContain("WhatsApp bold is ONE asterisk");
    expect(src).toContain("assistantText = cleanWhatsAppText(assistantText)");
  });
  it("shows every free time, not just the first few", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("free_times: free.map(formatMinutes)");
    expect(src).toContain("show ONLY the times in free_times_in_requested_part");
  });
});

describe("asking for the time first", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("asks for the time before listing any, and lists free times one per line only after a refusal", () => {
    expect(src).toContain("ASK FOR THE TIME FIRST");
    expect(src).toContain("one time per line");
  });
  it("answers an out-of-hours time with the opening hours instead of a list", () => {
    expect(src).toContain("Say we are open from 10:00 AM to 7:15 PM");
    const r = checkSlot({ start: new Date("2026-12-04T09:00:00+05:30"), doctorName: "Dr. Vindya Pai", busy: [], now: new Date("2026-12-03T15:07:00+05:30") });
    expect(r.message).toBe("We are open from 10:00 AM to 7:15 PM.");
    expect(src).toContain('code === "window"');
  });
});

describe("clean WhatsApp bold", () => {
  it("keeps single-asterisk bold and fixes or removes everything else", async () => {
    const { cleanWhatsAppText: c } = await import("../../supabase/functions/_shared/whatsapp-format");
    expect(c("Which *day* would you like?")).toBe("Which *day* would you like?");
    expect(c("Dr. **Punya** on **Friday, 4 December**")).toBe("Dr. *Punya* on *Friday, 4 December*");
    expect(c("at * 3:00 PM *")).toBe("at *3:00 PM*");
    expect(c("* first\n* second")).toBe("- first\n- second");
    expect(c("one stray * star here")).toBe("one stray  star here");
    expect(c("***triple***")).toBe("*triple*");
    expect(c("no stars here")).toBe("no stars here");
  });
});

describe("free times are offered by part of the day", () => {
  const free = [10 * 60, 10 * 60 + 30, 11 * 60, 13 * 60, 15 * 60 + 45, 17 * 60, 18 * 60 + 15];
  it("splits the day into morning, afternoon and evening", () => {
    expect(partOfDay(11 * 60 + 45)).toBe("Morning");
    expect(partOfDay(12 * 60)).toBe("Afternoon");
    expect(partOfDay(15 * 60 + 59)).toBe("Afternoon");
    expect(partOfDay(16 * 60)).toBe("Evening");
  });
  it("shows only the asked-for part and names the other parts that have room", () => {
    const r = offerByPart("taken", free, 10 * 60 + 15);
    expect(r.requested_part).toBe("Morning");
    expect(r.free_times_in_requested_part).toEqual(["10:00 AM", "10:30 AM", "11:00 AM"]);
    expect(r.other_parts_with_free_slots).toEqual(["Afternoon", "Evening"]);
  });
  it("omits a part with no free slots", () => {
    const r = offerByPart("taken", [10 * 60, 11 * 60], 14 * 60);
    expect(r.free_times_in_requested_part).toEqual([]);
    expect(r.other_parts_with_free_slots).toEqual(["Morning"]);
  });
  it("lists nothing when the day is closed or the time is outside opening hours", () => {
    expect(offerByPart("window", free, 9 * 60).free_times_in_requested_part).toEqual([]);
    expect(offerByPart("closed", free, 11 * 60).other_parts_with_free_slots).toEqual([]);
  });
});

describe("a part-of-day answer", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("makes the bot show the free times, and an empty AI reply is retried instead of sent vaguely", () => {
    expect(src).toContain("IMMEDIATELY call find_free_slots");
    expect(src).toContain("retriedEmpty");
  });
});

describe("doctor given by name", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("is turned into the doctor's id, and an unknown doctor is an error, not 'no slots'", () => {
    expect(src).toContain("async function resolveDoctorId");
    expect(src).toContain("Unknown doctor. Use list_doctors");
    expect(src).toContain('["find_free_slots", "check_doctor_availability", "book_appointment"]');
  });
});

describe("details given together", () => {
  it("tells the bot to read the whole chat and combine the pieces", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("READ THE WHOLE CHAT");
    expect(src).toContain("Vindya 5.30pm");
  });
});

describe("Any doctor", () => {
  const nearest = (free: number[], at: number) => import("../../supabase/functions/_shared/booking-rules").then((m) => m.nearestMinute(free, at));
  it("finds the closest free time on either side, and the earlier one on a tie", async () => {
    expect(await nearest([10 * 60 + 45, 11 * 60 + 15, 14 * 60], 11 * 60)).toBe(10 * 60 + 45);
    expect(await nearest([11 * 60 + 15, 14 * 60], 11 * 60)).toBe(11 * 60 + 15);
    expect(await nearest([10 * 60, 12 * 60], 11 * 60 + 5)).toBe(12 * 60);
    expect(await nearest([], 11 * 60)).toBeNull();
  });
  it("is wired: picks a doctor in list order, offers the nearest time, then the next day", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("async function pickAnyDoctor(");
    expect(src).toContain("nearest_free_time");
    expect(src).toContain("next_day_with_free_times");
    expect(src).toContain("other_doctor_offer");
    expect(src).toContain('if (doctor_id === "any")');
    expect(src).toContain('if (args.doctor_id === "any")');
    expect(src).toContain("The nearest time is *<nearest time>* with *<doctor_name>*. Would you like me to book that? Or reply with another time.");
  });
});
