// Adds one patient to the Meta customer-list audience behind a journey's Meta Ad step.
// Only SHA-256 hashes of the email and the phone (with country code) ever leave this system.

export interface ContactRow { email?: string | null; phone_e164?: string | null }

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The [EMAIL, PHONE] row Meta expects, or null when the contact has neither. Phone is digits including country code. */
export async function hashedAudienceRow(c: ContactRow): Promise<[string, string] | null> {
  const email = String(c.email ?? "").trim().toLowerCase();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  const digits = String(c.phone_e164 ?? "").replace(/\D/g, "");
  const validPhone = /^\d{11,15}$/.test(digits) ? digits : "";
  if (!validEmail && !validPhone) return null;
  return [validEmail ? await sha256Hex(validEmail) : "", validPhone ? await sha256Hex(validPhone) : ""];
}

/** Body of POST /{audience-id}/users for a single contact. */
export function singleUserUpload(row: [string, string], now = Date.now(), rand = Math.random()) {
  return {
    session: { session_id: now * 1000 + Math.floor(rand * 1000), batch_seq: 1, last_batch_flag: true, estimated_num_total: 1 },
    payload: { schema: ["EMAIL", "PHONE"], data: [row] },
  };
}
