// Describes the moving date window of a saved view, e.g. "Date of Birth (Birthday): This month (1 Dec – 31 Dec 2026)".
import { format } from "date-fns";
import { dateRangeFor, OPERATORS, type FilterCondition } from "@/lib/listViews/engine";
import { fieldDef } from "@/lib/patientFields";

/** Operators whose dates move with the calendar. Fixed dates (on, before, between…) are left out. */
const MOVING = /^(today|yesterday|tomorrow|(this|last|next)_(week|month|quarter|year)|(last|next)_n_days)$/;

export function movingPeriods(conditions: FilterCondition[], now: Date = new Date()): string[] {
  const out: string[] = [];
  for (const c of conditions) {
    const def = fieldDef(c.field);
    if (def?.type !== "date" || !MOVING.test(c.operator)) continue;
    const range = dateRangeFor(c.operator, c.value, c.value2, now);
    if (!range) continue;
    const label = (OPERATORS.date.find((o) => o.value === c.operator)?.label ?? c.operator).replace("N", c.value || "N");
    const dates = range.from.getTime() === range.to.getTime()
      ? format(range.from, "d MMM yyyy")
      : `${format(range.from, range.from.getFullYear() === range.to.getFullYear() ? "d MMM" : "d MMM yyyy")} – ${format(range.to, "d MMM yyyy")}`;
    out.push(`${def.label}: ${label} (${def.anniversary ? "day and month, " : ""}${dates})`);
  }
  return out;
}
