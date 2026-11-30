import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json, requireStaffId } from "../_shared/comms-auth.ts";
import { resolveAudience, validateAudienceConfig } from "../_shared/comms-audience.ts";
import { parseCanvas, validateCanvas, findEntry, nextNodeId } from "../_shared/comms-journey-graph.ts";
import { loadExcludedPatientIds, withoutExcluded } from "../_shared/comms-journey-exclusions.ts";
import { applyMetaSettings, metaActivationProblems, metaCaller, metaNodes, pauseJourneyAdSets, resumeJourneyAdSets } from "../_shared/comms-journey-meta.ts";
import { isAdminOrManager } from "../_shared/meta-access.ts";
import { loadPriorEnrollments, selectForEnrollment } from "../_shared/comms-enrollment.ts";
import { computeNextRun } from "../_shared/comms-schedule.ts";

const JOURNEYS = "comms_journeys";
const APPROVER_ROLE = /admin|manager/i;

type Body = Record<string, unknown>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const auth = await requireStaffId(req);
  if (auth instanceof Response) return auth;
  const me = auth.staffId;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = ((await req.json().catch(() => ({}))) ?? {}) as Body;
  const action = String(body.action ?? "");

  const loadJourney = async () => {
    const { data } = await admin.from(JOURNEYS).select("*").eq("id", String(body.journey_id ?? "")).maybeSingle();
    return data;
  };

  try {
    if (action === "audience-preview") {
      const r = await resolveAudience(admin, body.audience_config);
      // When the preview is for a saved journey, its excluded patients are not counted.
      if (body.journey_id) {
        const { kept, removed } = withoutExcluded(r.patients as (typeof r.patients[number] & { id: string })[], await loadExcludedPatientIds(admin, String(body.journey_id)));
        r.patients = kept;
        r.total = kept.length;
        Object.assign(r, { excluded: removed });
      }
      const result: Record<string, unknown> = { per_segment: r.perSegment, total: r.total, without_phone: r.withoutPhone, opted_out: r.optedOut, excluded: (r as { excluded?: number }).excluded ?? 0 };
      if (body.include_rows === true) {
        // Staff whose role is limited to their own records see counts only, never other patients' details.
        const { data: roleRow } = await admin.from("staff").select("user_roles_config(data_scope)").eq("id", me).maybeSingle();
        const scope = (roleRow?.user_roles_config as { data_scope?: string } | null)?.data_scope;
        result.can_view_rows = scope !== "own";
        if (result.can_view_rows) {
          result.rows = r.patients.slice(0, 50).map((p) => ({
            id: p.id,
            name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim(),
            phone: p.phone ?? null,
            email: p.email ?? null,
            date_of_birth: p.date_of_birth ?? null,
            city: p.city ?? null,
          }));
        }
      }
      return json(result);
    }

    const journey = await loadJourney();
    if (!journey) return json({ error: "Journey not found" }, 404);

    if (action === "submit-for-approval") {
      if (journey.created_by !== me) return json({ error: "Only the journey's creator can submit it" }, 403);
      if (!["draft", "rejected"].includes(journey.approval_status)) return json({ error: "This journey is already submitted" }, 409);
      if (journey.status !== "draft") return json({ error: "Only draft journeys can be submitted" }, 409);

      const approverId = String(body.approver_id ?? "");
      if (!approverId) return json({ error: "Choose an approver" }, 400);
      const { data: staffRows } = await admin.from("staff").select("id, is_active, user_roles_config(name)");
      const eligible = (staffRows ?? [])
        .filter((r) => r.is_active !== false && APPROVER_ROLE.test((r.user_roles_config as { name?: string } | null)?.name ?? ""))
        .map((r) => r.id as string);
      if (!eligible.includes(approverId)) return json({ error: "That person cannot approve journeys" }, 400);
      // Self-approval is only a fallback for a clinic with no other admin or manager to ask.
      if (approverId === me && eligible.some((id) => id !== me)) {
        return json({ error: "Choose someone other than yourself to approve" }, 400);
      }

      validateAudienceConfig(journey.audience_config);
      const problems = validateCanvas(parseCanvas(journey.canvas_data));
      if (problems.length) return json({ error: problems[0], problems }, 400);

      const { error } = await admin
        .from(JOURNEYS)
        .update({
          approval_status: "pending",
          approver_id: approverId,
          submitted_by: me,
          submitted_at: new Date().toISOString(),
          approval_notes: body.notes ? String(body.notes).slice(0, 1000) : null,
          rejection_reason: null,
          approved_at: null,
        })
        .eq("id", journey.id);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (action === "approve" || action === "reject") {
      if (journey.approval_status !== "pending") return json({ error: "This journey is not awaiting approval" }, 409);
      if (journey.approver_id !== me) return json({ error: "Only the assigned approver can decide this" }, 403);
      if (action === "approve") {
        const { error } = await admin
          .from(JOURNEYS)
          .update({ approval_status: "approved", approved_at: new Date().toISOString(), rejection_reason: null })
          .eq("id", journey.id);
        if (error) throw new Error(error.message);
        return json({ ok: true });
      }
      const reason = String(body.reason ?? "").trim();
      if (!reason) return json({ error: "A reason is required to reject" }, 400);
      const { error } = await admin
        .from(JOURNEYS)
        .update({ approval_status: "rejected", rejection_reason: reason.slice(0, 1000), approved_at: null })
        .eq("id", journey.id);
      if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (action === "activate") {
      if (journey.approval_status !== "approved") return json({ error: "A journey must be approved before it can be activated" }, 409);
      if (journey.status === "active") return json({ error: "Journey is already active" }, 409);

      const canvas = parseCanvas(journey.canvas_data);
      const entry = findEntry(canvas);
      const firstStep = entry ? nextNodeId(canvas, entry.id) : null;
      if (!firstStep) return json({ error: "Connect the Audience step to the first step before activating" }, 409);

      const resolved = await resolveAudience(admin, journey.audience_config);
      const { kept } = withoutExcluded(resolved.patients as (typeof resolved.patients[number] & { id: string })[], await loadExcludedPatientIds(admin, journey.id));
      // A scheduled journey takes nobody in now: its first scheduled run does, with that day's audience.
      const { data: schedule } = await admin.from("comms_journey_schedules").select("*").eq("journey_id", journey.id).maybeSingle();
      const firstRun = schedule ? computeNextRun(schedule, new Date()) : null;
      const { patients, entryKey } = schedule
        ? { patients: [] as typeof kept, entryKey: "" }
        : selectForEnrollment(kept, await loadPriorEnrollments(admin, journey.id), journey.reentry);

      // Meta Ad steps change live ad sets, so everything is checked and set up before anyone is enrolled.
      const adSteps = metaNodes(canvas.nodes);
      const call = metaCaller(req.headers.get("Authorization") ?? "");
      let metaWarnings: string[] = [];
      if (adSteps.length) {
        if (!(await isAdminOrManager(me))) return json({ error: "Only an admin or manager can activate a journey with Meta Ad steps" }, 403);
        const { data: links } = await admin.from("comms_journey_meta_ad_links").select("node_id, ad_set_id").eq("journey_id", journey.id);
        const { data: adSets } = await admin.from("social_ad_sets").select("id, end_at").in("id", adSteps.map((n) => String(n.data.ad_set_id ?? "")).filter(Boolean));
        const ends = Object.fromEntries((adSets ?? []).map((a) => [a.id as string, a.end_at as string | null]));
        const metaProblems = metaActivationProblems(journey, canvas.nodes, links ?? [], ends);
        if (metaProblems.length) return json({ error: metaProblems[0], problems: metaProblems }, 409);
        for (const node of adSteps) {
          const r = await call("journey_create_audience", {
            journey_id: journey.id, node_id: node.id, ad_set_id: node.data.ad_set_id,
            name: `${journey.name} — ${node.data.ad_set_name || "Meta Ad"}`, replace_confirmed: node.data.audience_replace_confirmed === true,
          });
          if (!r.ok) return json({ error: `Meta: ${r.error}. The journey was not activated.` }, 409);
        }
        metaWarnings = await applyMetaSettings(admin, call, journey, canvas.nodes);
      }
      if (patients.length) {
        const now = new Date().toISOString();
        const rows = patients.map((p) => ({ journey_id: journey.id, patient_id: p.id, entry_key: entryKey, current_node_id: firstStep, next_action_at: now }));
        // A patient already enrolled from a previous activation (unique(journey_id, patient_id))
        // is left exactly where they are, not restarted.
        const { error: enrollErr } = await admin
          .from("comms_journey_enrollments")
          .upsert(rows, { onConflict: "journey_id,patient_id,entry_key", ignoreDuplicates: true });
        if (enrollErr) throw new Error(enrollErr.message);
      }

      // Set the next run from now: a time worked out when the schedule was saved may already have passed.
      if (schedule) {
        const { error: scheduleError } = await admin.from("comms_journey_schedules").update({ next_run_at: firstRun?.toISOString() ?? null }).eq("journey_id", journey.id);
        if (scheduleError) throw new Error(scheduleError.message);
      }
      const { error } = await admin.from(JOURNEYS).update({ status: "active" }).eq("id", journey.id);
      if (error) throw new Error(error.message);
      if (adSteps.length) metaWarnings.push(...(await resumeJourneyAdSets(admin, call, journey.id)));

      // Run the first batch now instead of waiting for the next scheduled tick.
      const cronSecret = Deno.env.get("LOVABLE_CRON_SECRET");
      if (cronSecret) {
        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/comms-process-journeys`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cronSecret}` },
        }).catch((e) => console.error("comms-journey-actions: could not trigger an immediate run", e instanceof Error ? e.message : e));
      }

      return json({ ok: true, enrolled: patients.length, scheduled: !!schedule, next_run_at: firstRun?.toISOString() ?? null, warnings: metaWarnings });
    }

    if (action === "pause" || action === "resume") {
      const from = action === "pause" ? "active" : "paused";
      if (journey.status !== from) return json({ error: `Only ${from} journeys can be ${action}d` }, 409);
      if (action === "resume" && journey.approval_status !== "approved") {
        return json({ error: "A journey must be approved before it can resume" }, 409);
      }
      const { error } = await admin
        .from(JOURNEYS)
        .update({ status: action === "pause" ? "paused" : "active" })
        .eq("id", journey.id);
      if (error) throw new Error(error.message);
      let warnings: string[] = [];
      if (metaNodes(parseCanvas(journey.canvas_data).nodes).length) {
        const call = metaCaller(req.headers.get("Authorization") ?? "");
        warnings = action === "pause" ? await pauseJourneyAdSets(admin, call, journey.id) : await resumeJourneyAdSets(admin, call, journey.id);
      }
      return json({ ok: true, warnings });
    }

    if (action === "apply-meta-ad") {
      // Re-applies one already linked step's dates and budget ("Save and apply to Meta now").
      if (!(await isAdminOrManager(me))) return json({ error: "Only an admin or manager can change ads" }, 403);
      if (journey.approval_status !== "approved") return json({ error: "Approve the journey before applying changes to Meta" }, 409);
      const node = metaNodes(parseCanvas(journey.canvas_data).nodes).find((n) => n.id === String(body.node_id ?? ""));
      if (!node) return json({ error: "Save the journey first; this step was not found" }, 404);
      const warnings = await applyMetaSettings(admin, metaCaller(req.headers.get("Authorization") ?? ""), journey, [node]);
      return json({ ok: true, warnings });
    }

    if (action === "meta-spend") {
      const { data: links } = await admin.from("comms_journey_meta_ad_links").select("id, ad_set_id, spend_amount, spend_synced_at").eq("journey_id", journey.id);
      const list = links ?? [];
      const stale = list.filter((l) => body.force === true || !l.spend_synced_at || Date.now() - Date.parse(l.spend_synced_at) > 5 * 60_000);
      let warning: string | null = null;
      if (stale.length) {
        const r = await metaCaller(req.headers.get("Authorization") ?? "")("journey_ad_set_spend", { ad_set_ids: stale.map((l) => l.ad_set_id) });
        if (!r.ok) warning = r.error;
        else {
          for (const l of stale) {
            const value = (r.body.spend ?? {})[l.ad_set_id];
            if (typeof value !== "number") continue;
            await admin.from("comms_journey_meta_ad_links").update({ spend_amount: value, spend_synced_at: new Date().toISOString() }).eq("id", l.id);
            l.spend_amount = value;
          }
        }
      }
      return json({ ok: true, spend_total: list.reduce((sum, l) => sum + (Number(l.spend_amount) || 0), 0), warning });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("comms-journey-actions failed", action, e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : "Unexpected error" }, 500);
  }
});
