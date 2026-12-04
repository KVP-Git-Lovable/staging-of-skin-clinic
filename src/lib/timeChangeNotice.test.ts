import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { shouldNotifyTimeChange } from "./timeChangeNotice";

const A = "2026-12-07T05:30:00Z", B = "2026-12-07T06:00:00Z";
const base = { prevStatus: "Bot Reserved", newStatus: "Bot Reserved", prevStart: A, newStart: B };

describe("telling the patient the clinic moved their bot booking", () => {
  it("notifies when only the time changed on a Bot Reserved booking", () => {
    expect(shouldNotifyTimeChange(base)).toBe(true);
    expect(shouldNotifyTimeChange({ ...base, newStart: "2026-12-08T05:30:00Z" })).toBe(true);
  });
  it("stays quiet when nothing moved or the status changed (confirming has its own message)", () => {
    expect(shouldNotifyTimeChange({ ...base, newStart: A })).toBe(false);
    expect(shouldNotifyTimeChange({ ...base, newStart: "2026-12-07T05:30:20Z" })).toBe(false);
    expect(shouldNotifyTimeChange({ ...base, newStatus: "Confirmed" })).toBe(false);
    expect(shouldNotifyTimeChange({ ...base, newStatus: "Cancelled" })).toBe(false);
  });
  it("only applies to bot bookings", () => {
    expect(shouldNotifyTimeChange({ ...base, prevStatus: "Reserved", newStatus: "Reserved" })).toBe(false);
    expect(shouldNotifyTimeChange({ ...base, prevStatus: "Confirmed", newStatus: "Confirmed" })).toBe(false);
  });
  it("ignores missing or broken times", () => {
    expect(shouldNotifyTimeChange({ ...base, prevStart: null })).toBe(false);
    expect(shouldNotifyTimeChange({ ...base, newStart: "not a date" })).toBe(false);
  });
  it("is used by the detail sheet and by moving an appointment in the calendar", () => {
    expect(readFileSync("src/components/appointments/AppointmentDetailSheet.tsx", "utf8")).toContain("shouldNotifyTimeChange(");
    expect(readFileSync("src/pages/Appointments.tsx", "utf8")).toContain("shouldNotifyTimeChange(");
  });
});
