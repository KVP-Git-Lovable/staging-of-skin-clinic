/**
 * What an appointment's status means to the WhatsApp bot.
 *
 * The clinic's flow: a booking starts as RESERVED; the front desk phones the
 * patient the day before (or the same day) and moves it to CONFIRMED; when the
 * patient arrives they should move it to CHECKED IN. In practice the front desk
 * does not reliably do that last step, so a past CONFIRMED appointment is taken
 * to mean the patient came. (Staff also cannot pick "Scheduled" or
 * "Rescheduled" - the only statuses in the app are the ones below.)
 */

/** A booking made or changed through WhatsApp waits for the front desk's confirmation call. */
export const BOT_BOOKED_STATUS = "Bot Reserved";

/**
 * Past appointments that count as a visit the patient actually had.
 * Not included: Reserved (never confirmed), Cancelled, No Show.
 */
export const PAST_VISIT_STATUSES = ["Completed", "Checked In", "Confirmed"] as const;

/** What the patient is told: "Bot Reserved" is only the front desk's label, patients just hear "reserved". */
export const statusForPatient = (status: string): string => (status === BOT_BOOKED_STATUS ? "Reserved" : status);

/** Only a booking that is still waiting for the visit can be changed or cancelled on WhatsApp. */
export const CHANGEABLE_STATUSES = ["Reserved", "Bot Reserved", "Confirmed"] as const;

/** Why a patient cannot change this appointment on WhatsApp, or null if they can. */
export function whyNotChangeable(appt: { status: string; start_time: string }, now: Date = new Date()): string | null {
  if (!(CHANGEABLE_STATUSES as readonly string[]).includes(appt.status)) {
    return appt.status === "Cancelled"
      ? "This appointment is already cancelled."
      : `This appointment is marked ${appt.status}, so it cannot be changed here. Please call the clinic.`;
  }
  if (new Date(appt.start_time).getTime() <= now.getTime()) return "This appointment time has already passed.";
  return null;
}
