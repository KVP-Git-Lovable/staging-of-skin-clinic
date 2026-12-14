/** Helpers for the staff "Send Test Message" button on a WhatsApp template. */

/** "+91 98765-43210" -> "+919876543210"; null when it is not a plausible international number. */
export function normalizeTestNumber(input: unknown): string | null {
  const cleaned = String(input ?? "").replace(/[\s\-().]/g, "");
  return /^\+[1-9]\d{9,14}$/.test(cleaned) ? cleaned : null;
}

/** The template text as the patient will see it, with each {{n}} replaced. */
export function fillTemplateBody(body: string, variables: Record<string, string>): string {
  return body.replace(/\{\{(\d+)\}\}/g, (m, n) => variables[n] ?? m);
}

const REASONS: Record<string, string> = {
  "63049": "WhatsApp (Meta) chose not to deliver this marketing message to this person. This usually happens when a number has received several marketing messages without replying.",
  "63012": "WhatsApp's service returned an internal error. This is usually temporary on WhatsApp's side: wait a few minutes and send again. If it keeps happening, send Twilio support the message ID.",
  "63016": "WhatsApp only allows this kind of message inside 24 hours of the person's last message, or as an approved template.",
  "63003": "This number could not be found on WhatsApp.",
  "63024": "This is not a valid WhatsApp number.",
};

/** A plain-language reason for a failed send, or null when nothing failed. */
export function explainTwilioError(code: string | null, message: string | null): string | null {
  if (!code) return null;
  return REASONS[code] ?? (message ? `${message} (error ${code})` : `Twilio error ${code}`);
}
