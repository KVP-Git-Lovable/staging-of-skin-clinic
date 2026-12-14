/**
 * What the bot may say about a campaign offer. Facts are tied to the TEMPLATE the patient received,
 * by template name: a different campaign template gets its own facts (or none, and then only the
 * fixed "please call us" reply). Add a new offer by adding an entry to OFFERS.
 */

export type OfferInfo = {
  /** Template names (comms_whatsapp_templates.name) this offer applies to. */
  templates: string[];
  title: string;
  /** Plain-language facts the bot may state. Anything not listed here must be answered with "please call us". */
  facts: string[];
  /** Offer is personal and runs from the patient's birthday to the same date next month. */
  birthdayWindow?: boolean;
};

export const OFFERS: OfferInfo[] = [
  {
    templates: ["birthday_message", "skin_birthday_message"],
    title: "Celebrate Your Birthday Month with Glowing Skin",
    birthdayWindow: true,
    facts: [
      "The offer is 10% OFF on the Hydrafacial treatment. It applies to the Hydrafacial only, not to any other treatment.",
      "It is a birthday offer for the person who received the message. It applies only to that person: it cannot be shared, passed on, gifted or used by family or friends.",
      "It is valid for one month from the patient's birthday: a birthday on 3 December means the offer is valid until 3 January.",
      "To use it, book a Hydrafacial appointment (it can be done in this chat) on a date inside the valid period.",
      "Terms and conditions apply.",
    ],
  },
];

export const OFFER_CONTEXT_DAYS = 35;

/**
 * OFF for now: every offer reply gets the one fixed "Thank you for your reply... please call us" message.
 * Set to true to let the bot answer offer questions from the facts above (the code and tests are kept ready).
 */
export const OFFER_ANSWERS_ENABLED = false;

export function offerForTemplate(name: unknown): OfferInfo | null {
  const n = String(name ?? "").trim().toLowerCase();
  return OFFERS.find((o) => o.templates.includes(n)) ?? null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

export type OfferWindow = { start: string; end: string; status: "active" | "upcoming" | "expired" };

/** One birthday window: from the birthday to the same day next month (clamped, e.g. 31 Jan -> 28 Feb). */
function windowFor(year: number, month: number, day: number): { start: string; end: string } {
  const startDay = Math.min(day, daysIn(year, month)); // 29 Feb in a non-leap year -> 28 Feb
  const em = month === 12 ? 1 : month + 1;
  const ey = month === 12 ? year + 1 : year;
  return { start: ymd(year, month, startDay), end: ymd(ey, em, Math.min(day, daysIn(ey, em))) };
}

/**
 * The window the patient is in (or the closest one). `dob` and `today` are YYYY-MM-DD. The end date is included.
 * Returns null when the date of birth is missing or not a real date.
 */
export function birthdayOfferWindow(dob: string | null | undefined, today: string): OfferWindow | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob ?? ""));
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m || !t) return null;
  const month = Number(m[2]), day = Number(m[3]), year = Number(t[1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const wins = [year - 1, year, year + 1].map((y) => windowFor(y, month, day));
  const active = wins.find((w) => w.start <= today && today <= w.end);
  if (active) return { ...active, status: "active" };
  const past = wins.filter((w) => w.end < today).pop();
  const next = wins.find((w) => w.start > today);
  // Right after a window closes, say it has ended; otherwise point at the coming one.
  const daysSinceEnd = past ? (Date.parse(today) - Date.parse(past.end)) / 86_400_000 : Infinity;
  if (past && (daysSinceEnd <= 60 || !next)) return { ...past, status: "expired" };
  return next ? { ...next, status: "upcoming" } : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const prettyDate = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

/** The block added to the bot's instructions while the patient is replying to this offer. */
export function offerPrompt(offer: OfferInfo, dob: string | null | undefined, today: string, phones: string): string {
  const lines: string[] = [];
  lines.push(`OFFER THIS PATIENT WAS SENT: "${offer.title}"`);
  lines.push("The patient is replying to this campaign message. Answer their questions about the offer using ONLY these facts:");
  for (const f of offer.facts) lines.push(`- ${f}`);
  if (offer.birthdayWindow) {
    const w = birthdayOfferWindow(dob, today);
    if (!w) {
      lines.push("- This patient's date of birth is not on file, so do NOT say any validity dates. Say the clinic will confirm their dates and ask them to call.");
    } else if (w.status === "active") {
      lines.push(`- THIS PATIENT'S OFFER IS VALID from ${prettyDate(w.start)} to ${prettyDate(w.end)} (both days included). Today is inside this period.`);
    } else if (w.status === "upcoming") {
      lines.push(`- THIS PATIENT'S OFFER STARTS on ${prettyDate(w.start)} and is valid until ${prettyDate(w.end)}. It is not valid before ${prettyDate(w.start)}.`);
    } else {
      lines.push(`- THIS PATIENT'S OFFER HAS ENDED. It was valid from ${prettyDate(w.start)} to ${prettyDate(w.end)}. Say politely that it has ended and ask them to call the clinic if they have a question. Do not promise the discount.`);
    }
  }
  lines.push(`HOW TO ANSWER OFFER QUESTIONS
- Short and friendly, in the patient's own words. Never say a fact that is not in the list above. Do not invent the price, the discount for other treatments, extra conditions, how the discount is applied at the visit, or whether it can be combined with other offers.
- If asked something the list does not cover (price, combining offers, refunds, the full terms, how it is applied, exceptions), say you are not sure and ask them to call ${phones}.
- "How do I get it / how to claim": explain it is 10% off the Hydrafacial for their birthday month period and offer to book the appointment right here.
- Sharing, gifting, using it for family or friends, or asking for another person's offer: say politely it is personal and valid only for the person it was sent to.
- If they want to book for the offer: use the normal booking steps. The appointment date must be inside their valid period; if the date they choose is outside it, tell them so, do not promise the offer for that date, and offer dates inside the period. Book it as a Hydrafacial and put "birthday offer" in the concern.
- If they ask for terms and conditions: say terms and conditions apply and give the facts above, and ask them to call ${phones} for the full terms.
- If they say they are not interested or ask to stop offers: acknowledge kindly. If they say STOP or unsubscribe, the opt-out is handled separately.
- Do not argue about the date of birth on file. If they say it is wrong, ask them to call the clinic.`);
  return lines.join("\n");
}
