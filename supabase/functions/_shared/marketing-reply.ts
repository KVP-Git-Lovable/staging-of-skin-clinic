/**
 * Replies to marketing (offer) templates get one fixed answer, whatever the patient writes.
 * The bot does not discuss offers: it points the patient to the clinic's phone numbers.
 */
export const MARKETING_REPLY_WINDOW_DAYS = 7;

/** Templates whose first reply gets the fixed answer: Marketing and Utility (not Authentication codes). */
export const isCampaignCategory = (category: unknown): boolean => ["MARKETING", "UTILITY"].includes(String(category ?? "").toUpperCase());

export const marketingReplyText = (phones: string): string =>
  `Thank you for your reply. If you would like to know more about the offer, please call us at ${phones}.`;

/** True when the latest marketing template went out inside the window and the patient has not written since. */
export function isFirstReplyToMarketing(
  marketingSentAt: string | null | undefined,
  inboundTimesSince: number,
  now: Date = new Date(),
): boolean {
  if (!marketingSentAt) return false;
  const sent = new Date(marketingSentAt).getTime();
  if (Number.isNaN(sent)) return false;
  if (now.getTime() - sent > MARKETING_REPLY_WINDOW_DAYS * 86_400_000) return false;
  return inboundTimesSince === 0;
}

/**
 * A message that is about an offer: birthday offer / month, offer, discount, coupon, promotion, "10% off".
 * Normal booking messages do not match, so they go on to the booking flow.
 */
const OFFER_WORDS = /\b(birthday|bday|b'?day|offers?|discounts?|coupons?|promos?|promotions?|vouchers?)\b|\d+\s*%|percent\s*off/i;
export const mentionsOffer = (text: unknown): boolean => OFFER_WORDS.test(String(text ?? ""));
