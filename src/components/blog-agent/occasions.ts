import { addDays, format, parseISO } from "date-fns";
import type { Occasion } from "./types";

export const todayISO = () => format(new Date(), "yyyy-MM-dd");

/** Next date range for an occasion, from today onwards. */
export function nextOccurrence(o: Occasion, today = todayISO()): { start: string; end: string } | null {
  if (!o.date) return null;
  const y0 = Number(o.date.slice(0, 4));
  const out: Array<{ start: string; end: string }> = [];
  for (let y = y0; y <= y0 + 4; y++) {
    if (!o.yearly && y !== y0) continue;
    const start = `${y}${o.date.slice(4)}`;
    let end = start;
    if (o.until) {
      const ey = o.until.slice(5) < o.date.slice(5) ? y + 1 : y;
      end = o.yearly ? `${ey}${o.until.slice(4)}` : o.until;
    }
    out.push({ start, end });
  }
  return out.find((x) => x.end >= today) ?? null;
}

export const daysAway = (start: string, today = todayISO()) =>
  Math.round((parseISO(start).getTime() - parseISO(today).getTime()) / 86_400_000);

export const startWritingOn = (start: string, lead: number) => format(addDays(parseISO(start), -lead), "yyyy-MM-dd");

/** An occasion is "active" when today is inside its writing window. */
export function isActive(o: Occasion, today = todayISO()): boolean {
  if (!o.on) return false;
  const n = nextOccurrence(o, today);
  return !!n && today >= startWritingOn(n.start, o.lead) && today <= n.end;
}

export const fmtDate = (iso: string) => (iso ? format(parseISO(iso), "d MMM yyyy") : "Date not set");

/** Every occurrence of an occasion that overlaps a date range (yyyy-mm-dd, inclusive). */
export function occurrencesBetween(o: Occasion, from: string, to: string): Array<{ start: string; end: string }> {
  if (!o.date) return [];
  const y0 = Number(o.date.slice(0, 4));
  const y1 = Number(to.slice(0, 4));
  const out: Array<{ start: string; end: string }> = [];
  for (let y = Math.min(y0, Number(from.slice(0, 4)) - 1); y <= y1 + 1; y++) {
    if (!o.yearly && y !== y0) continue;
    if (o.yearly && y < y0) continue;
    const start = `${y}${o.date.slice(4)}`;
    let end = start;
    if (o.until) {
      const ey = o.until.slice(5) < o.date.slice(5) ? y + 1 : y;
      end = o.yearly ? `${ey}${o.until.slice(4)}` : o.until;
    }
    if (end >= from && start <= to) out.push({ start, end });
  }
  return out;
}
