import { describe, it, expect } from "vitest";
import {
  addDays, weekBlocks, daysInBlock, dayLabel, rangeLabel, pickableDay, parseDayChoiceId,
  weekId, dateId, listVariables, listContent, dayButtonsContent,
} from "../../supabase/functions/_shared/day-picker";

describe("day picker", () => {
  const today = "2026-12-10"; // Thursday

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays(today, 30)).toBe("2027-01-09");
  });

  it("covers today to today+30 in 7-day blocks with no gaps", () => {
    const b = weekBlocks(today);
    expect(b).toHaveLength(5);
    expect(b[0].start).toBe(today);
    expect(b[4].end).toBe("2027-01-09");
    for (let i = 1; i < b.length; i++) expect(b[i].start).toBe(addDays(b[i - 1].end, 1));
  });

  it("leaves Sundays out of a block", () => {
    const days = daysInBlock("2026-12-10", "2026-12-16");
    expect(days).not.toContain("2026-12-13");
    expect(days).toHaveLength(6);
  });

  it("every block fits a 10-row list", () => {
    for (const b of weekBlocks(today)) expect(daysInBlock(b.start, b.end).length).toBeLessThanOrEqual(10);
    expect(weekBlocks(today).length).toBeLessThanOrEqual(10);
  });

  it("labels fit the 24 character row limit", () => {
    expect(dayLabel("2026-12-11")).toBe("Fri, 11 Dec");
    expect(rangeLabel("2026-12-10", "2026-12-16")).toBe("10 - 16 Dec");
    expect(rangeLabel("2026-12-28", "2027-01-03")).toBe("28 Dec - 3 Jan");
  });

  it("only today..today+30 and not Sundays can be picked", () => {
    expect(pickableDay("2026-12-10", today)).toBe(true);
    expect(pickableDay("2026-12-09", today)).toBe(false);
    expect(pickableDay("2027-01-09", today)).toBe(true);
    expect(pickableDay("2027-01-10", today)).toBe(false);
    expect(pickableDay("2026-12-13", today)).toBe(false);
    expect(pickableDay("2026-13-45", today)).toBe(false);
  });

  it("parses the ids it produces and rejects junk", () => {
    expect(parseDayChoiceId("day:today")).toEqual({ kind: "today" });
    expect(parseDayChoiceId("day:pick")).toEqual({ kind: "pick" });
    expect(parseDayChoiceId(weekId({ start: "2026-12-10", end: "2026-12-16" }))).toEqual({ kind: "week", start: "2026-12-10", end: "2026-12-16" });
    expect(parseDayChoiceId(dateId("2026-12-11"))).toEqual({ kind: "date", ymd: "2026-12-11" });
    expect(parseDayChoiceId("date:2026-02-31")).toBeNull();
    expect(parseDayChoiceId("hello")).toBeNull();
    expect(parseDayChoiceId(undefined)).toBeNull();
  });

  it("builds twilio content within WhatsApp limits", () => {
    const btn = dayButtonsContent().types["twilio/quick-reply"] as { actions: { title: string }[] };
    expect(btn.actions).toHaveLength(3);
    btn.actions.forEach((a) => expect(a.title.length).toBeLessThanOrEqual(20));
    const c = listContent("days", 6, "Which day?", "Choose day");
    expect(c.friendly_name).toContain("days_6");
    expect(Object.keys(c.variables!)).toHaveLength(12);
    const v = listVariables([{ title: "Fri, 11 Dec", id: "date:2026-12-11" }]);
    expect(v).toEqual({ "1": "Fri, 11 Dec", "2": "date:2026-12-11" });
  });
});

import { readFileSync } from "node:fs";
describe("webhook wiring", () => {
  const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
  it("has the tool, the tap handling and the id parsing", () => {
    expect(src).toContain('name: "ask_which_day"');
    expect(src).toContain("parseDayChoiceId(buttonId)");
    expect(src).toContain("const buttonId = (payload.ButtonPayload || payload.ListId");
    expect(src).toContain("ASK FOR THE DAY WITH BUTTONS");
    expect(src).toContain("if (dayAsked)");
  });
});

describe("Specific day", () => {
  it("is a button, and asks for a typed DD/MM/YYYY date instead of opening lists", async () => {
    const { dayButtonsContent, TYPE_DATE_QUESTION } = await import("../../supabase/functions/_shared/day-picker");
    const titles = (dayButtonsContent().types["twilio/quick-reply"] as any).actions.map((a: any) => a.title);
    expect(titles).toEqual(["Today", "Tomorrow", "Specific day"]);
    expect(TYPE_DATE_QUESTION).toContain("DD/MM/YYYY");
  });
});
