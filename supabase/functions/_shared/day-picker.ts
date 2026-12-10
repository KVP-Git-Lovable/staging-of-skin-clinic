/**
 * The "which day?" picker for WhatsApp.
 *
 * WhatsApp has no calendar widget in a normal chat, so the next 30 days are offered as:
 *   1. three buttons:   [Today] [Tomorrow] [Specific day]
 *   2. a list of weeks: "10 - 16 Dec", "17 - 23 Dec" ... (7-day blocks from today, up to today + 30)
 *   3. a list of days in the chosen week (Sundays left out, the clinic is closed)
 * Each tap comes back to the webhook as an id such as "day:today", "week:2026-12-17:2026-12-23"
 * or "date:2026-12-18". Pure functions only, so they can be tested.
 */

export const WINDOW_DAYS = 30;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const utc = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const toYmd = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number): string {
  const d = utc(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return toYmd(d);
}
export const weekdayOf = (ymd: string) => utc(ymd).getUTCDay();
export const isValidYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && toYmd(utc(s)) === s;

/** "Fri, 11 Dec" */
export function dayLabel(ymd: string): string {
  const d = utc(ymd);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
/** "Friday, 11 December" */
export function longDayLabel(ymd: string): string {
  const d = utc(ymd);
  return `${LONG_WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${LONG_MONTHS[d.getUTCMonth()]}`;
}
/** "11 - 17 Dec", or "28 Dec - 3 Jan" across a month end. */
export function rangeLabel(start: string, end: string): string {
  const a = utc(start), b = utc(end);
  if (start === end) return `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]}`;
  const left = a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}` : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]}`;
  return `${left} - ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
}

export interface WeekBlock { start: string; end: string }

/** 7-day blocks beginning today and ending on today + 30 (five blocks, the last one shorter). */
export function weekBlocks(today: string): WeekBlock[] {
  const last = addDays(today, WINDOW_DAYS);
  const out: WeekBlock[] = [];
  for (let s = today; s <= last; s = addDays(s, 7)) {
    const e = addDays(s, 6);
    out.push({ start: s, end: e > last ? last : e });
  }
  return out;
}

/** The bookable days of a block: Sundays are left out. */
export function daysInBlock(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) if (weekdayOf(d) !== 0) out.push(d);
  return out;
}

/** Is this day one the patient may pick: today up to today + 30, not a Sunday. */
export function pickableDay(ymd: string, today: string): boolean {
  return isValidYmd(ymd) && ymd >= today && ymd <= addDays(today, WINDOW_DAYS) && weekdayOf(ymd) !== 0;
}

// ---- ids carried by the buttons and list rows ----
export const ID_TODAY = "day:today";
export const ID_TOMORROW = "day:tomorrow";
export const ID_PICK = "day:pick";
export const weekId = (b: WeekBlock) => `week:${b.start}:${b.end}`;
export const dateId = (ymd: string) => `date:${ymd}`;

export type DayChoice =
  | { kind: "today" } | { kind: "tomorrow" } | { kind: "pick" }
  | { kind: "week"; start: string; end: string }
  | { kind: "date"; ymd: string };

export function parseDayChoiceId(raw: string | null | undefined): DayChoice | null {
  const id = String(raw ?? "").trim();
  if (id === ID_TODAY) return { kind: "today" };
  if (id === ID_TOMORROW) return { kind: "tomorrow" };
  if (id === ID_PICK) return { kind: "pick" };
  let m = id.match(/^week:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/);
  if (m && isValidYmd(m[1]) && isValidYmd(m[2])) return { kind: "week", start: m[1], end: m[2] };
  m = id.match(/^date:(\d{4}-\d{2}-\d{2})$/);
  if (m && isValidYmd(m[1])) return { kind: "date", ymd: m[1] };
  return null;
}

// ---- Twilio Content API definitions (created once, then reused by friendly name) ----
export const CONTENT_VERSION = "v2";

export interface ContentDef { friendly_name: string; language: "en"; variables?: Record<string, string>; types: Record<string, unknown> }

/** Sent when the patient taps "Specific day". */
export const TYPE_DATE_QUESTION = "Please type the date you would like in *DD/MM/YYYY* format, for example 15/12/2026.";

export const DAY_QUESTION = "Which *day* would you like?";

export function dayButtonsContent(): ContentDef {
  return {
    friendly_name: `kvp_${CONTENT_VERSION}_day_buttons`,
    language: "en",
    types: { "twilio/quick-reply": { body: DAY_QUESTION, actions: [
      { title: "Today", id: ID_TODAY },
      { title: "Tomorrow", id: ID_TOMORROW },
      { title: "Specific day", id: ID_PICK },
    ] } },
  };
}

/** A list picker with `count` rows whose titles and ids are filled in when it is sent ({{1}} title, {{2}} id, ...). */
export function listContent(kind: "weeks" | "days", count: number, body: string, button: string): ContentDef {
  const variables: Record<string, string> = {};
  const items: { item: string; id: string }[] = [];
  for (let i = 0; i < count; i++) {
    variables[String(2 * i + 1)] = "x";
    variables[String(2 * i + 2)] = "x";
    items.push({ item: `{{${2 * i + 1}}}`, id: `{{${2 * i + 2}}}` });
  }
  return {
    friendly_name: `kvp_${CONTENT_VERSION}_${kind}_${count}`,
    language: "en",
    variables,
    types: { "twilio/list-picker": { body, button, items } },
  };
}

export function listVariables(rows: { title: string; id: string }[]): Record<string, string> {
  const v: Record<string, string> = {};
  rows.forEach((r, i) => { v[String(2 * i + 1)] = r.title.slice(0, 24); v[String(2 * i + 2)] = r.id; });
  return v;
}

export const WEEK_QUESTION = "Which *week* would you like?";
export const DAY_LIST_QUESTION = "Which *day* would you like?";

/** What the chat log shows for a picker, so the history stays readable. */
export const loggedPicker = (what: string) => `[${what}]`;
