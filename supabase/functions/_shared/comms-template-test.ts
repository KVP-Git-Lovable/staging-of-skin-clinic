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
