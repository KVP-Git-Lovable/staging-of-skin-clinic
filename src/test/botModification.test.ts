import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { CHANGEABLE_STATUSES, whyNotChangeable } from "../../supabase/functions/_shared/appointment-status";

const now = new Date("2026-12-04T11:00:00+05:30");
const later = "2026-12-05T11:00:00+05:30";

describe("which appointments the bot may change", () => {
  it("allows upcoming Reserved and Confirmed ones", () => {
    expect(CHANGEABLE_STATUSES).toEqual(["Reserved", "Bot Reserved", "Confirmed"]);
    expect(whyNotChangeable({ status: "Bot Reserved", start_time: later }, now)).toBeNull();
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
  it("changes only the date and time, keeping the same doctor", () => {
    const b = body("reschedule_appointment");
    expect(b).toContain("const doctorId: string | null = appt.staff_id;");
    expect(b).not.toContain("staff_id =");
    expect(b).not.toContain("new_doctor_id");
    expect(b).toContain("checkSlot(");
    expect(src).not.toContain("new_doctor_id");
    expect(src).toContain("Only the DATE and TIME can be changed here");
  });
  it("asks when to move it, and says a taken time is already booked", () => {
    expect(src).toContain("When would you like to move it to?");
    expect(src).toContain("Sorry, that time is already booked with Dr. <name>.");
  });
  it("tells the AI to confirm before changing or cancelling", () => {
    expect(src).toContain("CHANGING OR CANCELLING AN APPOINTMENT");
    expect(src).toContain('Shall I change it?');
    expect(src).toContain('Shall I cancel it?');
  });
});

describe("confirmation messages are laid out line by line", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("gives the AI an exact layout for booking and for changing", () => {
    expect(src).toContain("Please confirm your appointment:\nDoctor: *Dr. Vindhya Pai*\nDate: *Monday, 7 December*\nTime: *11:00 AM*");
    expect(src).toContain("Please confirm the change:\nDoctor:");
    expect(src).toContain("Shall I book it?");
  });
});

describe("the Bot Reserved status", () => {
  it("is what the bot saves, shown to patients as plain 'Reserved', and offered in the app", async () => {
    const { BOT_BOOKED_STATUS, statusForPatient } = await import("../../supabase/functions/_shared/appointment-status");
    const { MANUAL_APPOINTMENT_STATUSES, APPOINTMENT_STATUS_STYLES } = await import("../lib/appointmentStatus");
    expect(BOT_BOOKED_STATUS).toBe("Bot Reserved");
    expect(statusForPatient("Bot Reserved")).toBe("Reserved");
    expect(statusForPatient("Confirmed")).toBe("Confirmed");
    expect(MANUAL_APPOINTMENT_STATUSES).toContain("Bot Reserved");
    expect(APPOINTMENT_STATUS_STYLES["Bot Reserved"]).toBeTruthy();
  });
  it("is coloured on every screen that colours statuses", () => {
    for (const f of ["src/pages/Appointments.tsx", "src/pages/Index.tsx", "src/components/appointments/AppointmentDetailSheet.tsx", "src/components/dashboard/DashboardCharts.tsx"]) {
      expect(readFileSync(f, "utf8"), f).toContain('"Bot Reserved"');
    }
  });
});

describe("the Modify and Cancel buttons (and the same words typed)", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("go to the AI as real requests instead of telling the patient to call", () => {
    expect(src).toContain('if (buttonIntent === "modify") aiUserBody = "I want to change the date and time of my appointment."');
    expect(src).toContain('if (buttonIntent === "cancel") aiUserBody = "I want to cancel my appointment."');
    expect(src).toContain('{ role: "user", content: aiUserBody }');
    expect(src).not.toContain("happy to help you change your appointment");
  });
  it("keep the fixed thank-you for Confirm only", () => {
    expect(src).toContain('if (buttonIntent === "confirm") {');
  });
});
