/**
 * When the WhatsApp bot may book an appointment.
 *
 * - Open Monday to Saturday. Sunday is closed.
 * - Appointments start on the quarter hour (:00 :15 :30 :45), 10:00 AM to 7:15 PM.
 * - Each appointment is 15 minutes and must finish inside the doctor's hours.
 * - Never in the past.
 * - One patient per doctor per slot.
 * - Doctor leave is NOT checked (clinic decision).
 *
 * Pure functions so they can be tested without a database. All times are India time.
 */

export const SLOT_MINUTES = 15;
export const OPEN_MINUTE = 10 * 60;            // 10:00 AM
export const LAST_START_MINUTE = 19 * 60 + 15; // 7:15 PM

export interface DoctorHours { from: number; to: number }

/** Working hours by the doctor's first name. Anyone else gets the clinic window. */
const HOURS_BY_NAME: Array<[RegExp, DoctorHours]> = [
  [/vindh?ya/i, { from: 10 * 60, to: 19 * 60 + 30 }],
  [/punya/i, { from: 10 * 60, to: 19 * 60 }],
  [/ashwini/i, { from: 11 * 60, to: 19 * 60 + 30 }],
];

/** The three doctors patients can book, in the order the bot lists them, with their full names. */
const BOOKING_DOCTORS: Array<[RegExp, string]> = [
  [/vindh?ya/i, "Dr. Vindhya Pai"],
  [/punya/i, "Dr. Punya Suvarna"],
  [/ashwini/i, "Dr. Ashwini Ashokan"],
];

/** Position of a booking doctor in the list (0, 1, 2) so lists always read Vindhya, Punya, Ashwini. */
export function bookingDoctorRank(firstName: string | null | undefined, lastName?: string | null): number {
  const full = `${firstName || ""} ${lastName || ""}`;
  const i = BOOKING_DOCTORS.findIndex(([re]) => re.test(full));
  return i < 0 ? BOOKING_DOCTORS.length : i;
}

/** The name to show for a staff member, or null if they are not one of the three booking doctors. */
export function bookingDoctorName(firstName: string | null | undefined, lastName?: string | null): string | null {
  const full = `${firstName || ""} ${lastName || ""}`;
  for (const [re, shown] of BOOKING_DOCTORS) if (re.test(full)) return shown;
  return null;
}

export function doctorHours(name: string | null | undefined): DoctorHours {
  const n = name || "";
  for (const [re, h] of HOURS_BY_NAME) if (re.test(n)) return h;
  return { from: OPEN_MINUTE, to: LAST_START_MINUTE + SLOT_MINUTES };
}

const IST = "Asia/Kolkata";

/** The India date (YYYY-MM-DD), minutes since midnight and weekday (0 = Sunday) of a moment. */
export function istParts(d: Date): { ymd: string; minutes: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { ymd: `${get("year")}-${get("month")}-${get("day")}`, minutes: hour * 60 + Number(get("minute")), weekday };
}

export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60), mm = m % 60;
  return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export function toHHMM(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export interface Busy { start: Date; end: Date }

export type SlotCode = "closed" | "past" | "grid" | "window" | "doctor_hours" | "taken";
export interface SlotCheck { ok: boolean; code?: SlotCode; message?: string }

/** The slot starts at `start`; `busy` are the doctor's other (not cancelled) appointments. */
export function checkSlot(opts: { start: Date; doctorName: string; busy: Busy[]; now: Date }): SlotCheck {
  const { start, doctorName, busy, now } = opts;
  const p = istParts(start);
  if (p.weekday === 0) return { ok: false, code: "closed", message: "The clinic is closed on Sundays." };
  if (start.getTime() <= now.getTime()) return { ok: false, code: "past", message: "That time has already passed." };
  if (p.minutes % SLOT_MINUTES !== 0) return { ok: false, code: "grid", message: "Appointments are on the quarter hour (:00, :15, :30, :45)." };
  if (p.minutes < OPEN_MINUTE || p.minutes > LAST_START_MINUTE) {
    return { ok: false, code: "window", message: "We are open from 10:00 AM to 7:15 PM." };
  }
  const h = doctorHours(doctorName);
  if (p.minutes < h.from || p.minutes + SLOT_MINUTES > h.to) {
    return { ok: false, code: "doctor_hours", message: `${doctorName} works ${formatMinutes(h.from)} to ${formatMinutes(h.to)}.` };
  }
  const end = new Date(start.getTime() + SLOT_MINUTES * 60000);
  if (busy.some((b) => start.getTime() < b.end.getTime() && end.getTime() > b.start.getTime())) {
    return { ok: false, code: "taken", message: `${doctorName} is not available at that time.` };
  }
  return { ok: true };
}

/** Start minutes of every free slot on one India day, in order. */
export function freeSlotMinutes(opts: { ymd: string; doctorName: string; busy: Busy[]; now: Date }): number[] {
  const out: number[] = [];
  for (let m = OPEN_MINUTE; m <= LAST_START_MINUTE; m += SLOT_MINUTES) {
    const start = new Date(`${opts.ymd}T${toHHMM(m)}:00+05:30`);
    if (checkSlot({ start, doctorName: opts.doctorName, busy: opts.busy, now: opts.now }).ok) out.push(m);
  }
  return out;
}

/** The next `count` free slots after `afterMinute` (falls back to the nearest ones if fewer remain). */
export function nextFreeMinutes(free: number[], afterMinute: number, count = 2): number[] {
  const later = free.filter((m) => m > afterMinute).slice(0, count);
  if (later.length === count) return later;
  return [...free].sort((a, b) => Math.abs(a - afterMinute) - Math.abs(b - afterMinute) || a - b).slice(0, count).sort((a, b) => a - b);
}

/** Morning is before 12:00, afternoon 12:00 to 3:59 PM, evening from 4:00 PM. */
export const partOfDay = (m: number): "Morning" | "Afternoon" | "Evening" => m < 12 * 60 ? "Morning" : m < 16 * 60 ? "Afternoon" : "Evening";

/**
 * After a refusal: show the free times only in the part of the day the patient asked for, and
 * only name the other parts that still have room, so the bot can say "we also have slots in the afternoon".
 */
export function offerByPart(code: string | undefined, free: number[], requestedMinute: number) {
  if (code === "closed" || code === "window" || code === "grid") return { requested_part: null, free_times_in_requested_part: [] as string[], other_parts_with_free_slots: [] as string[] };
  const part = partOfDay(requestedMinute);
  const same = free.filter((m) => partOfDay(m) === part).map(formatMinutes);
  const others = (["Morning", "Afternoon", "Evening"] as const).filter((x) => x !== part && free.some((m) => partOfDay(m) === x));
  return { requested_part: part, free_times_in_requested_part: same, other_parts_with_free_slots: others as string[] };
}

/** The free time closest to the asked time, before or after it. A tie goes to the earlier time. */
export function nearestMinute(free: number[], requested: number): number | null {
  let best: number | null = null;
  for (const m of free) {
    if (best === null) { best = m; continue; }
    const d = Math.abs(m - requested), bd = Math.abs(best - requested);
    if (d < bd || (d === bd && m < best)) best = m;
  }
  return best;
}
