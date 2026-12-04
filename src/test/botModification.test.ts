import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { CHANGEABLE_STATUSES, whyNotChangeable } from "../../supabase/functions/_shared/appointment-status";

const now = new Date("2026-12-04T11:00:00+05:30");
const later = "2026-12-05T11:00:00+05:30";

describe("which appointments the bot may change", () => {
  it("allows upcoming Reserved and Confirmed ones", () => {
    expect(CHANGEABLE_STATUSES).toEqual(["Reserved", "Confirmed"]);
    expect(whyNotChangeable({ status: "Reserved", start_time: later }, now)).toBeNull();
    expect(whyNotChangeable({ status: "Confirmed", start_time: later }, now)).toBeNull();
  });
  it("refuses cancelled, finished and past ones", () => {
    expect(whyNotChangeable({ status: "Cancelled", start_time: later }, now)).toBe("This appointment is already cancelled.");
    for (const st of ["Completed", "Checked In", "No Show"]) expect(whyNotChangeable({ status: st, start_time: later }, now)).toContain("call the clinic");
    expect(whyNotChangeable({ status: "Reserved", start_time: "2026-12-04T10:00:00+05:30" }, now)).toBe("This appointment time has already passed.");
  });
});

describe("the bot's change and cancel tools", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  const body = (name: string) => { const i = src.indexOf(`case "${name}": {`); return src.slice(i, src.indexOf("\n    }\n", i)); };
  it("refuse appointments that cannot be changed", () => {
    expect(body("cancel_appointment")).toContain("whyNotChangeable(");
    expect(body("reschedule_appointment")).toContain("whyNotChangeable(");
  });
  it("can move an appointment to another doctor under the same rules", () => {
    const b = body("reschedule_appointment");
    expect(b).toContain("args.new_doctor_id || appt.staff_id");
    expect(b).toContain("changes.staff_id = doctorId");
    expect(b).toContain("checkSlot(");
    expect(src).toContain("new_doctor_id");
  });
  it("tells the AI to confirm before changing or cancelling", () => {
    expect(src).toContain("CHANGING OR CANCELLING AN APPOINTMENT");
    expect(src).toContain('Shall I change it?');
    expect(src).toContain('Shall I cancel it?');
  });
});
