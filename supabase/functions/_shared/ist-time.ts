/**
 * India time for the WhatsApp bot's appointment tools.
 *
 * The functions run on a server clock set to UTC. `new Date("2026-12-05T11:00:00")`
 * there means 11:00 UTC, which is 4:30 PM at the clinic - so a booking for "11:00"
 * was saved 5.5 hours late, and times read back to patients were in UTC too.
 * Everything the bot reads or writes about appointment times goes through here.
 */

const IST = "Asia/Kolkata";

/** "2026-12-05" + "11:00" in India time, as a real moment. Returns null if either part is not a valid date/time. */
export function istDateTime(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec((date || "").trim());
  const t = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec((time || "").trim());
  if (!d || !t) return null;
  const hh = Number(t[1]), mm = Number(t[2]);
  if (hh > 23 || mm > 59) return null;
  const check = new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3])));
  if (check.getUTCFullYear() !== Number(d[1]) || check.getUTCMonth() !== Number(d[2]) - 1 || check.getUTCDate() !== Number(d[3])) return null;
  const out = new Date(`${d[1]}-${d[2]}-${d[3]}T${String(hh).padStart(2, "0")}:${t[2]}:00+05:30`);
  return Number.isNaN(out.getTime()) ? null : out;
}

/** The start and end of a day in India time, as ISO strings with the offset made explicit. */
export function istDayBounds(date: string): { start: string; end: string } {
  return { start: `${date}T00:00:00+05:30`, end: `${date}T23:59:59+05:30` };
}

/** "5 Dec 2026" in India time. */
export function formatIstDate(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
}

/** "11:00 AM" in India time. */
export function formatIstTime(iso: string | Date): string {
  return new Date(iso).toLocaleTimeString("en-IN", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
}

/** "Thursday, 1 October 2026" in India time - the date as the confirmation template prints it. */
export function formatIstLongDate(iso: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: IST, weekday: "long", day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")}, ${get("day")} ${get("month")} ${get("year")}`;
}

/** "2:00 PM" in India time - no leading zero, as the confirmation template prints it. */
export function formatIstTimeShort(iso: string | Date): string {
  return formatIstTime(iso).replace(/^0/, "");
}
