import { describe, expect, it } from "vitest";
import { movingPeriods } from "./audiencePeriod";

const c = (operator: string, extra: Record<string, string> = {}) => [{ field: "date_of_birth", operator, value: "", ...extra }];

describe("movingPeriods", () => {
  it("shows the current window of a rolling filter and moves with the month", () => {
    expect(movingPeriods(c("this_month"), new Date(2026, 11, 15))[0]).toContain("This month (day and month, 1 Dec – 31 Dec 2026)");
    expect(movingPeriods(c("this_month"), new Date(2027, 0, 2))[0]).toContain("1 Jan – 31 Jan 2027");
  });
  it("shows a single day for Today", () => {
    expect(movingPeriods(c("today"), new Date(2026, 10, 30))[0]).toContain("Today (day and month, 30 Nov 2026)");
  });
  it("ignores fixed dates, which do not roll over", () => {
    expect(movingPeriods(c("between", { value: "2026-12-01", value2: "2026-12-31" }))).toEqual([]);
  });
});
