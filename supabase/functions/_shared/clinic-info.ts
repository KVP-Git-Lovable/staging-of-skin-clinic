/**
 * The clinic's facts, in one place, for the WhatsApp bot.
 *
 * Change the address, hours, map link, phones or email HERE and nothing else:
 * the bot reads this block when it answers "where are you?", "what time do you
 * open?", "how do I reach you?". (The website and the portal keep their own
 * copy in src/lib/clinicContact.ts, which cannot be imported from a function.)
 */

export const CLINIC_INFO = {
  name: "The Skin Clinic",
  address: "Vyasa Rao Road, Kadri Kambla Rd, Mallikatte, Kadri, Mangaluru, Karnataka 575003",
  mapsUrl: "https://maps.google.com/?cid=5768419635675091400",
  phones: ["+91 96201 23030", "+91 63607 53030"],
  email: "theskinclinic30@gmail.com",
  hours: "Monday to Saturday, 10:00 AM to 8:00 PM",
  closed: "Sunday",
} as const;

/** "+91 96201 23030 / +91 63607 53030" */
export const CLINIC_PHONES_TEXT = CLINIC_INFO.phones.join(" / ");

/** Whether the clinic is open at this moment (India time). */
export function isClinicOpenNow(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  if (get("weekday") === "Sun") return false;
  const minutes = parseInt(get("hour"), 10) * 60 + parseInt(get("minute"), 10);
  return minutes >= 10 * 60 && minutes < 20 * 60;
}

/** The block placed in the bot's instructions. */
export function clinicInfoPrompt(now: Date = new Date()): string {
  const c = CLINIC_INFO;
  return `CLINIC INFORMATION (use exactly this; never guess or invent any detail):
- Name: ${c.name}
- Address: ${c.address}
- Google Maps: ${c.mapsUrl}
- Working hours: ${c.hours}. Closed on ${c.closed}.
- Phone / call: ${CLINIC_PHONES_TEXT}
- Email: ${c.email}
- Right now the clinic is ${isClinicOpenNow(now) ? "OPEN" : "CLOSED"} (India time).
If asked for a detail that is not listed here (parking, public holidays, fees), say you are not sure and give the phone numbers.`;
}

/** What a number that is not registered in the app is told: where to reach the clinic. */
export function unregisteredNumberReply(): string {
  const c = CLINIC_INFO;
  return `Hi! 👋 I couldn't find this number in our patient records, so I can't share patient details here.

For any queries, please contact ${c.name}:
📞 ${c.phones.join("\n📞 ")}
💬 https://wa.me/${c.phones[0].replace(/\D/g, "")}
✉️ ${c.email}
📍 ${c.mapsUrl}
🕙 ${c.hours}`;
}

/** "Good morning" / "Good afternoon" / "Good evening" for India time. */
export function timeOfDayGreeting(now: Date = new Date()): string {
  const hour = parseInt(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(now),
    10,
  ) % 24;
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The first reply to a registered patient who says hi. */
export function greetingReply(firstName: string, now: Date = new Date()): string {
  const name = (firstName || "").trim();
  return `${timeOfDayGreeting(now)}${name ? `, ${name}` : ""}! 👋
Welcome to ${CLINIC_INFO.name}, Mangalore. I'm the clinic's WhatsApp assistant.

I can help you with:
1. Your appointments - view, book, change or cancel
2. Send invoice, Prescriptions
3. Clinic address, timings and contact details

How can I help you today?`;
}
