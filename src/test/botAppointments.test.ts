import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { formatIstDate, formatIstTime, istDateTime, istDayBounds } from "../../supabase/functions/_shared/ist-time";

const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
const caseBody = (name: string) => {
  const start = src.indexOf(`case "${name}": {`);
  return src.slice(start, src.indexOf("\n    }\n", start));
};

describe("India time for the bot's appointments", () => {
  it("reads 11:00 at the clinic as 05:30 UTC", () => {
    expect(istDateTime("2026-12-05", "11:00")?.toISOString()).toBe("2026-12-05T05:30:00.000Z");
    expect(istDateTime("2026-12-05", "9:05")?.toISOString()).toBe("2026-12-05T03:35:00.000Z");
  });
  it("refuses dates and times that do not exist", () => {
    for (const [d, t] of [["2026-02-30", "10:00"], ["2026-12-05", "25:00"], ["2026-12-05", "10:75"], ["5/12/2026", "10:00"], ["2026-12-05", "ten"]]) {
      expect(istDateTime(d, t), `${d} ${t}`).toBeNull();
    }
  });
  it("writes times back the way the clinic reads them", () => {
    const d = istDateTime("2026-12-05", "16:30")!;
    expect(formatIstTime(d)).toBe("04:30 PM");
    expect(formatIstDate(d)).toBe("5 Dec 2026");
    // a late-night IST time falls on the next UTC day but must keep its India date
    expect(formatIstDate(istDateTime("2026-12-05", "00:30")!)).toBe("5 Dec 2026");
  });
  it("looks up a doctor's day in India time", () => {
    expect(istDayBounds("2026-12-05")).toEqual({ start: "2026-12-05T00:00:00+05:30", end: "2026-12-05T23:59:59+05:30" });
  });
  it("the webhook no longer builds appointment times from a bare date and time", () => {
    expect(src).not.toMatch(/new Date\(`\$\{(date|new_date)\}T/);
    expect(src).toContain("istDateTime(date, time)");
    expect(src).toContain("istDateTime(new_date, new_time)");
  });
});

describe("past visits", () => {
  const past = caseBody("list_past_appointments");
  it("is offered to the AI as a tool", () => {
    expect(src).toContain('name: "list_past_appointments"');
  });
  it("shows only this patient's completed visits, newest first, at most 5", () => {
    expect(past).toContain('.eq("patient_id", patientId)');
    expect(past).toContain('.eq("status", "Completed")');
    expect(past).toContain('.lt("start_time", new Date().toISOString())');
    expect(past).toContain('.order("start_time", { ascending: false })');
    expect(past).toContain(".limit(5)");
  });
  it("reads no notes, prices or payments", () => {
    const select = past.slice(past.indexOf(".select("), past.indexOf(")", past.indexOf(".select(") + 8));
    for (const word of ["price", "amount", "payment", "notes", "diagnosis", "invoice", "total"]) {
      expect(select.toLowerCase(), word).not.toContain(word);
    }
  });
  it("the instructions tell the AI how to show it", () => {
    expect(src).toContain("use list_past_appointments");
    expect(src).toContain("last 5 completed visits");
  });
});
