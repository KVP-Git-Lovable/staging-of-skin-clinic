import { assertEquals } from "jsr:@std/assert@1";
import { clinicNow, selectForEnrollment } from "./comms-enrollment.ts";
import { applyFilters } from "./list-view-engine.ts";
import { PATIENT_FIELDS, rawValue } from "./patient-view-fields.ts";

const patients = [{ id: "a" }, { id: "b" }, { id: "c" }];
const prior = [{ patient_id: "a", enrolled_at: "2026-12-05T04:30:00Z" }, { patient_id: "b", enrolled_at: "2025-12-05T04:30:00Z" }];

Deno.test("never: anyone who has been in the journey stays out", () => {
  const r = selectForEnrollment(patients, prior, "never", new Date("2027-12-05T04:30:00Z"));
  assertEquals(r.patients.map((p) => p.id), ["c"]);
  assertEquals(r.entryKey, "");
});

Deno.test("yearly: once per calendar year, and again the next year", () => {
  const same = selectForEnrollment(patients, prior, "yearly", new Date("2026-12-20T04:30:00Z"));
  assertEquals(same.patients.map((p) => p.id), ["b", "c"]);
  assertEquals(same.entryKey, "2026");
  assertEquals(selectForEnrollment(patients, prior, "yearly", new Date("2027-12-05T04:30:00Z")).patients.map((p) => p.id), ["a", "b", "c"]);
});

Deno.test("the year changes at midnight IST", () => {
  assertEquals(selectForEnrollment(patients, [], "yearly", new Date("2026-12-31T18:31:00Z")).entryKey, "2027");
  assertEquals(selectForEnrollment(patients, [], "yearly", new Date("2026-12-31T18:29:00Z")).entryKey, "2026");
});

const born = [
  { id: "nov30", date_of_birth: "1990-11-30" }, { id: "dec1", date_of_birth: "1985-12-01" },
  { id: "dec31", date_of_birth: "2001-12-31" }, { id: "jan1", date_of_birth: "1970-01-01" }, { id: "none", date_of_birth: null },
];
const matching = (operator: string, utc: string) =>
  applyFilters(born, { match: "all", conditions: [{ field: "date_of_birth", operator, value: "" }] }, PATIENT_FIELDS, rawValue, clinicNow(new Date(utc))).map((p) => p.id);

Deno.test("'This month' birthdays roll over from December to January on their own", () => {
  assertEquals(matching("this_month", "2026-12-15T06:00:00Z"), ["dec1", "dec31"]);
  assertEquals(matching("this_month", "2027-01-15T06:00:00Z"), ["jan1"]);
});

Deno.test("'Today' means the clinic's day, including just after midnight IST", () => {
  // 00:30 IST on 1 Dec is still 30 Nov in UTC.
  assertEquals(matching("today", "2026-11-30T19:00:00Z"), ["dec1"]);
  assertEquals(matching("today", "2026-11-30T06:00:00Z"), ["nov30"]);
  assertEquals(matching("today", "2026-12-31T18:45:00Z"), ["jan1"]);
});
