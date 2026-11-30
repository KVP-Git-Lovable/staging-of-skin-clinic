// Patients left out of one journey (comms_journey_exclusions). Checked when patients are enrolled and
// again just before anything is sent or uploaded, so excluding someone mid-journey takes effect.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Before the migration is applied there is nothing to exclude; any other failure stops the run.
const missingTable = (code: string | undefined) => code === "42P01" || code === "PGRST205";

export async function loadExcludedPatientIds(admin: SupabaseClient, journeyId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("comms_journey_exclusions").select("patient_id").eq("journey_id", journeyId).order("patient_id").range(from, from + 999);
    if (error) {
      if (missingTable(error.code)) return ids;
      throw new Error(`exclusion list load failed: ${error.message}`);
    }
    for (const r of data ?? []) ids.add(String(r.patient_id));
    if (!data || data.length < 1000) break;
  }
  return ids;
}

export async function isExcluded(admin: SupabaseClient, journeyId: string, patientId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("comms_journey_exclusions").select("id").eq("journey_id", journeyId).eq("patient_id", patientId).maybeSingle();
  if (error) {
    if (missingTable(error.code)) return false;
    throw new Error(`exclusion check failed: ${error.message}`);
  }
  return !!data;
}

export function withoutExcluded<T extends { id: string }>(patients: T[], excluded: Set<string>): { kept: T[]; removed: number } {
  if (excluded.size === 0) return { kept: patients, removed: 0 };
  const kept = patients.filter((p) => !excluded.has(p.id));
  return { kept, removed: patients.length - kept.length };
}
