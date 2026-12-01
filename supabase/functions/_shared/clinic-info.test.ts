import { assert, assertEquals } from "jsr:@std/assert@1";
import { CLINIC_INFO, CLINIC_PHONES_TEXT, clinicInfoPrompt, isClinicOpenNow } from "./clinic-info.ts";

// 2026-12-01 is a Tuesday. IST = UTC + 5:30.
const ist = (iso: string) => new Date(`${iso}+05:30`);

Deno.test("open Monday to Saturday, 10 AM to 8 PM (India time)", () => {
  assertEquals(isClinicOpenNow(ist("2026-12-01T10:00:00")), true);
  assertEquals(isClinicOpenNow(ist("2026-12-01T19:59:00")), true);
  assertEquals(isClinicOpenNow(ist("2026-12-01T09:59:00")), false);
  assertEquals(isClinicOpenNow(ist("2026-12-01T20:00:00")), false);
  assertEquals(isClinicOpenNow(ist("2026-12-05T12:00:00")), true); // Saturday
});

Deno.test("closed on Sunday", () => {
  assertEquals(isClinicOpenNow(ist("2026-12-06T12:00:00")), false);
});

Deno.test("every detail reaches the bot's instructions", () => {
  const p = clinicInfoPrompt(ist("2026-12-01T12:00:00"));
  for (const t of [CLINIC_INFO.address, CLINIC_INFO.mapsUrl, "theskinclinic30@gmail.com", "+91 96201 23030", "+91 63607 53030", "Monday to Saturday, 10:00 AM to 8:00 PM", "is OPEN"]) {
    assert(p.includes(t), `missing: ${t}`);
  }
  assertEquals(CLINIC_PHONES_TEXT, "+91 96201 23030 / +91 63607 53030");
});
