/**
 * When the front desk moves a bot-made booking to another date or time, the patient is told.
 *
 * The flow: the WhatsApp bot saves a request as "Bot Reserved" and tells the patient to wait.
 * The clinic then either
 *   - is happy with it and sets the status to Confirmed -> the confirmation message goes out
 *     (that path already exists), or
 *   - is not happy with the time and only changes the date or time, leaving the status alone
 *     -> the patient gets the same confirmation message with the NEW date and time.
 *
 * This is the second case. It is deliberately narrow: only a booking that is Bot Reserved before
 * AND after the edit, and only when the start really moved. Anything else (Confirmed, Cancelled,
 * an ordinary Reserved booking, an edit that left the time alone) sends nothing here.
 */
export const BOT_RESERVED_STATUS = "Bot Reserved";

export function shouldNotifyTimeChange(opts: {
  prevStatus: string | null | undefined;
  newStatus: string | null | undefined;
  prevStart: string | Date | null | undefined;
  newStart: string | Date | null | undefined;
}): boolean {
  const { prevStatus, newStatus, prevStart, newStart } = opts;
  if ((prevStatus ?? "").trim() !== BOT_RESERVED_STATUS || (newStatus ?? "").trim() !== BOT_RESERVED_STATUS) return false;
  if (!prevStart || !newStart) return false;
  const a = new Date(prevStart).getTime(), b = new Date(newStart).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return Math.floor(a / 60000) !== Math.floor(b / 60000);
}
