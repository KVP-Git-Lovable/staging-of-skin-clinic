// Who a journey takes in on a run, and the clinic's local time. The selection rules are pure and unit-tested.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type Reentry = "never" | "yearly";

const IST_OFFSET_MIN = 330;

/**
 * A Date whose local fields read as the clinic's wall-clock time (IST), whatever time zone the
 * server runs in. Date filters such as "today" and "this month" are evaluated against this, so a run
 * at 01:00 IST does not use yesterday's date.
 */
export function clinicNow(now: Date = new Date()): Date {
  return new Date(now.getTime() + (IST_OFFSET_MIN + now.getTimezoneOffset()) * 60_000);
}

export function istYear(at: Date): number {
  return new Date(at.getTime() + IST_OFFSET_MIN * 60_000).getUTCFullYear();
}

export interface PriorEnrollment { patient_id: string; enrolled_at: string }

/**
 * "never": a patient enters a journey once, ever. "yearly": once per calendar year (IST), which is
 * what a birthday greeting needs. entryKey is stored with the enrollment, and the database allows one
 * row per journey, patient and key, so two runs at the same moment cannot enter someone twice.
 */
export function selectForEnrollment<T extends { id: string }>(
  patients: T[], prior: PriorEnrollment[], reentry: Reentry | string | null | undefined, now: Date = new Date(),
): { patients: T[]; entryKey: string } {
  const yearly = reentry === "yearly";
  const year = istYear(now);
  const blocked = new Set(prior.filter((p) => !yearly || istYear(new Date(p.enrolled_at)) === year).map((p) => p.patient_id));
  return { patients: patients.filter((p) => !blocked.has(p.id)), entryKey: yearly ? String(year) : "" };
}

/** Everyone who has already entered this journey, with when they did. */
export async function loadPriorEnrollments(admin: SupabaseClient, journeyId: string): Promise<PriorEnrollment[]> {
  const rows: PriorEnrollment[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("comms_journey_enrollments").select("patient_id, enrolled_at").eq("journey_id", journeyId).order("id").range(from, from + 999);
    if (error) throw new Error(`enrollment load failed: ${error.message}`);
    rows.push(...((data ?? []) as PriorEnrollment[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}
