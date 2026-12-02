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
export const BOT_BOOKED_STATUS = "Reserved";

/**
 * Past appointments that count as a visit the patient actually had.
 * Not included: Reserved (never confirmed), Cancelled, No Show.
 */
export const PAST_VISIT_STATUSES = ["Completed", "Checked In", "Confirmed"] as const;
