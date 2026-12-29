// The Journey execution engine. Cron-polled (Bearer LOVABLE_CRON_SECRET, see _shared/cron-auth.ts,
// same posture as meta-token-refresh) and also triggered once, immediately, right after
// comms-journey-actions activates a journey, so the first batch doesn't wait for the next tick.
//
// Each pass: enrol any audience newly due from a comms_journey_schedules row, then walk every
// comms_journey_enrollments row that's due (next_action_at <= now()) one node forward through its
// journey's canvas_data graph. There's no queue - just a polling sweep plus a status-webhook
// fast-path (comms-whatsapp-status-webhook) for messages.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { resolveAudience } from "../_shared/comms-audience.ts";
import { computeNextRun } from "../_shared/comms-schedule.ts";
import { sendWhatsAppTemplate, resolveTemplateVariables, formatCouponDate } from "../_shared/comms-whatsapp-send.ts";
import { isExcluded, loadExcludedPatientIds, withoutExcluded } from "../_shared/comms-journey-exclusions.ts";
import { hashedAudienceRow, singleUserUpload } from "../_shared/comms-meta-audience.ts";
import { decideResponse } from "../_shared/comms-message-response.ts";
import { loadPriorEnrollments, selectForEnrollment } from "../_shared/comms-enrollment.ts";
import { graph } from "../_shared/meta-graph.ts";
import { decryptSecret } from "../_shared/meta-crypto.ts";
import { phoneLast10, toE164IN } from "../_shared/comms-phone.ts";
import {
  parseCanvas,
  nodeById,
  findEntry,
  nextNodeId,
  upstreamMessageNode,
  responseTarget,
  failureBranchFollows,
  DELAY_UNIT_MS,
  type CanvasData,
  type JourneyNode,
} from "../_shared/comms-journey-graph.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BATCH_SIZE = 50;
const MAX_RETRIES = 3;
const RETRY_BACKOFF_MS = 5 * 60_000;
// If Twilio's status callback never arrives, don't leave a patient stuck forever.
const PENDING_DELIVERY_SAFETY_MS = 24 * 3_600_000;

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

async function runScheduleSweep(admin: SupabaseClient) {
  const { data: due } = await admin
    .from("comms_journey_schedules")
    .select("*, comms_journeys!inner(id, status, audience_config, reentry)")
    .lte("next_run_at", new Date().toISOString())
    .not("next_run_at", "is", null);

  for (const schedule of due || []) {
    const journey = schedule.comms_journeys as Row;
    if (journey?.status === "active") {
      try {
        const resolved = await resolveAudience(admin, journey.audience_config);
        const { kept } = withoutExcluded(resolved.patients as (typeof resolved.patients[number] & { id: string })[], await loadExcludedPatientIds(admin, journey.id));
        // Who may enter again depends on the journey: never (default) or once a year.
        const { patients, entryKey } = selectForEnrollment(kept, await loadPriorEnrollments(admin, journey.id), journey.reentry);
        if (patients.length) {
          const rows = patients.map((p) => ({ journey_id: journey.id, patient_id: p.id, entry_key: entryKey, next_action_at: new Date().toISOString() }));
          // unique(journey_id, patient_id, entry_key): a second run at the same moment adds nobody twice.
          const { error: enrollError } = await admin.from("comms_journey_enrollments").upsert(rows, { onConflict: "journey_id,patient_id,entry_key", ignoreDuplicates: true });
          if (enrollError) throw new Error(enrollError.message);
        }
      } catch (e) {
        console.error("comms-process-journeys: schedule sweep failed for journey", journey?.id, e instanceof Error ? e.message : e);
      }
    }
    const next = schedule.type === "recurring" ? computeNextRun(schedule, new Date()) : null;
    await admin.from("comms_journey_schedules").update({ next_run_at: next ? next.toISOString() : null }).eq("id", schedule.id);
  }
}

async function completeEnrollment(admin: SupabaseClient, id: string) {
  await admin.from("comms_journey_enrollments").update({ status: "completed" }).eq("id", id);
}

async function advanceTo(admin: SupabaseClient, enrollmentId: string, nodeId: string) {
  await admin.from("comms_journey_enrollments").update({ current_node_id: nodeId, next_action_at: new Date().toISOString() }).eq("id", enrollmentId);
}

async function processMessageNode(admin: SupabaseClient, journeyId: string, canvas: CanvasData, node: JourneyNode, enrollment: Row, supabaseUrl: string) {
  const patient = enrollment.patients as Row | null;
  const phone = patient?.phone_e164 as string | undefined;
  const templateId = node.data.template_id as string | undefined;

  const fail = async (message: string) => {
    await admin.from("comms_journey_message_log").upsert(
      {
        journey_id: journeyId, enrollment_id: enrollment.id, patient_id: enrollment.patient_id,
        node_id: node.id, channel: "whatsapp", template_id: templateId ?? null,
        status: "failed", error_message: message, sent_at: new Date().toISOString(),
      },
      { onConflict: "enrollment_id,node_id,channel" },
    );
    await afterFailedMessage(admin, canvas, node.id, enrollment.id);
  };

  if (!phone) return fail("No usable phone number for this patient");
  if (!templateId) return fail("Message step has no template selected");

  // Someone excluded from this journey after enrolling is not messaged.
  if (await isExcluded(admin, journeyId, enrollment.patient_id)) {
    await admin.from("comms_journey_message_log").upsert(
      {
        journey_id: journeyId, enrollment_id: enrollment.id, patient_id: enrollment.patient_id,
        node_id: node.id, channel: "whatsapp", template_id: templateId,
        status: "skipped", error_message: "Excluded from this journey", sent_at: new Date().toISOString(),
      },
      { onConflict: "enrollment_id,node_id,channel" },
    );
    await admin.from("comms_journey_enrollments").update({ status: "completed", next_action_at: null }).eq("id", enrollment.id);
    return;
  }

  // Last guard: someone may have opted out after they were enrolled. Nothing is sent to them.
  const key = phoneLast10(phone);
  if (key) {
    const { data: optedOut } = await admin.from("comms_whatsapp_opt_outs").select("phone_last10").eq("phone_last10", key).maybeSingle();
    if (optedOut) {
      await admin.from("comms_journey_message_log").upsert(
        {
          journey_id: journeyId, enrollment_id: enrollment.id, patient_id: enrollment.patient_id,
          node_id: node.id, channel: "whatsapp", template_id: templateId,
          status: "skipped", error_message: "Opted out of WhatsApp messages", sent_at: new Date().toISOString(),
        },
        { onConflict: "enrollment_id,node_id,channel" },
      );
      await admin.from("comms_journey_enrollments").update({ status: "completed", next_action_at: null }).eq("id", enrollment.id);
      return;
    }
  }

  const { data: tpl } = await admin.from("comms_whatsapp_templates").select("twilio_content_sid").eq("id", templateId).maybeSingle();
  if (!tpl?.twilio_content_sid) return fail("Template is not synced with Twilio yet");

  // A template that carries the patient's personal coupon code needs that code before it can be sent: with none,
  // the message would go out with a blank where the code should be, so it is not sent at all.
  const variableTokens = Object.values((node.data.variables as Record<string, string> | undefined) ?? {});
  const extras: Record<string, string> = {};
  if (variableTokens.some((t) => t === "coupon_code" || t === "coupon_valid_until")) {
    const { data: personal } = await admin.rpc("coupon_code_for_patient", { p_patient_id: enrollment.patient_id });
    const row = Array.isArray(personal) ? personal[0] : personal;
    if (!row?.code) return fail("This patient has no personal coupon code that can still be used");
    extras.coupon_code = String(row.code);
    extras.coupon_valid_until = row.valid_to ? formatCouponDate(String(row.valid_to)) : "";
  }
  const contentVariables = resolveTemplateVariables(node.data.variables as Record<string, string> | undefined, patient || {}, extras);
  const statusCallbackUrl = `${supabaseUrl}/functions/v1/comms-whatsapp-status-webhook`;
  const result = await sendWhatsAppTemplate({ phoneE164: phone, twilioContentSid: tpl.twilio_content_sid, contentVariables, statusCallbackUrl });

  await admin.from("comms_journey_message_log").upsert(
    {
      journey_id: journeyId, enrollment_id: enrollment.id, patient_id: enrollment.patient_id,
      node_id: node.id, channel: "whatsapp", template_id: templateId,
      status: result.ok ? "sent" : "failed", twilio_message_sid: result.messageSid ?? null,
      error_message: result.error ?? null, sent_at: new Date().toISOString(),
    },
    { onConflict: "enrollment_id,node_id,channel" },
  );

  if (!result.ok) {
    const retries = (enrollment.retry_count || 0) + 1;
    if (retries >= MAX_RETRIES) {
      await afterFailedMessage(admin, canvas, node.id, enrollment.id, { retry_count: retries });
    } else {
      await admin
        .from("comms_journey_enrollments")
        .update({ retry_count: retries, next_action_at: new Date(Date.now() + RETRY_BACKOFF_MS).toISOString() })
        .eq("id", enrollment.id);
    }
    return;
  }

  // Normally comms-whatsapp-status-webhook advances this the moment Twilio confirms delivery/read.
  // next_action_at here is only the safety net if that callback never shows up.
  await admin
    .from("comms_journey_enrollments")
    .update({ status: "pending_delivery", retry_count: 0, next_action_at: new Date(Date.now() + PENDING_DELIVERY_SAFETY_MS).toISOString() })
    .eq("id", enrollment.id);
}

async function processDecisionNode(admin: SupabaseClient, canvas: CanvasData, node: JourneyNode, enrollment: Row) {
  const target = upstreamMessageNode(canvas, node.id);
  let matched = false;
  if (target) {
    const { data: log } = await admin
      .from("comms_journey_message_log")
      .select("status, delivery_status")
      .eq("enrollment_id", enrollment.id)
      .eq("node_id", target.id)
      .maybeSingle();
    if (log) {
      const s = String(log.status || "").toLowerCase();
      const d = String(log.delivery_status || "").toLowerCase();
      const isRead = s === "read" || d === "read";
      const isDelivered = isRead || s === "delivered" || d === "delivered";
      const isFailed = s === "failed" || d === "failed" || s === "undelivered" || d === "undelivered";
      switch (node.data.condition) {
        case "wa_delivered": matched = isDelivered; break;
        case "wa_read": matched = isRead; break;
        case "wa_failed": matched = isFailed; break;
      }
    }
  }
  const next = nextNodeId(canvas, node.id, matched ? "yes" : "no");
  if (next) await advanceTo(admin, enrollment.id, next);
  else await completeEnrollment(admin, enrollment.id);
}

/**
 * Meta Ad step: adds the patient (hashed email and phone) to the audience linked to this step, then moves on.
 * A failure is logged and never holds the patient up. Excluded and opted-out patients are never uploaded.
 */
async function processMetaAdNode(admin: SupabaseClient, journeyId: string, canvas: CanvasData, node: JourneyNode, enrollment: Row) {
  const patient = enrollment.patients as Row | null;
  const record = async (status: "sent" | "failed" | "skipped", message: string | null) => {
    await admin.from("comms_journey_message_log").upsert(
      {
        journey_id: journeyId, enrollment_id: enrollment.id, patient_id: enrollment.patient_id,
        node_id: node.id, channel: "meta_ad", status, error_message: message, sent_at: new Date().toISOString(),
      },
      { onConflict: "enrollment_id,node_id,channel" },
    );
  };

  try {
    const key = phoneLast10(patient?.phone_e164);
    const { data: optedOut } = key
      ? await admin.from("comms_whatsapp_opt_outs").select("phone_last10").eq("phone_last10", key).maybeSingle()
      : { data: null };
    if (await isExcluded(admin, journeyId, enrollment.patient_id)) await record("skipped", "Excluded from this journey");
    else if (optedOut) await record("skipped", "Opted out of marketing messages");
    else {
      const { data: link } = await admin
        .from("comms_journey_meta_ad_links")
        .select("id, social_custom_audiences(external_id, status)")
        .eq("journey_id", journeyId).eq("node_id", node.id).maybeSingle();
      const audience = (link as Row | null)?.social_custom_audiences as Row | null;
      const row = await hashedAudienceRow({ email: patient?.email, phone_e164: patient?.phone_e164 });
      if (!link || !audience?.external_id || audience.status !== "ready") await record("failed", "No Meta audience is linked to this step");
      else if (!row) await record("failed", "Patient has no usable phone or email");
      else {
        const { data: conn } = await admin.from("social_connections").select("access_token_enc").eq("platform", "meta").maybeSingle();
        if (!conn?.access_token_enc) await record("failed", "Meta is not connected");
        else {
          await graph(`/${audience.external_id}/users`, { token: await decryptSecret(conn.access_token_enc), method: "POST", body: singleUserUpload(row) });
          await record("sent", null);
          await admin.rpc("comms_increment_meta_push", { p_link_id: (link as Row).id });
        }
      }
    }
  } catch (e) {
    await record("failed", e instanceof Error ? e.message : String(e));
  }

  const next = nextNodeId(canvas, node.id);
  if (next) await advanceTo(admin, enrollment.id, next);
  else await completeEnrollment(admin, enrollment.id);
}

/**
 * A send failed for good. The journey ends for this patient as before, unless the next step is a
 * Message Response asking about that failure, in which case they move on to it.
 */
async function afterFailedMessage(admin: SupabaseClient, canvas: CanvasData, nodeId: string, enrollmentId: string, extra: Row = {}) {
  if (failureBranchFollows(canvas, nodeId)) {
    await admin.from("comms_journey_enrollments")
      .update({ status: "active", current_node_id: nextNodeId(canvas, nodeId), next_action_at: new Date().toISOString(), ...extra })
      .eq("id", enrollmentId);
    return;
  }
  await admin.from("comms_journey_enrollments").update({ status: "failed", ...extra }).eq("id", enrollmentId);
}

/** Message Response step: wait as configured after a message, then take Yes or No. */
async function processMessageResponseNode(admin: SupabaseClient, canvas: CanvasData, node: JourneyNode, enrollment: Row) {
  try {
    await decideAndMove(admin, canvas, node, enrollment);
  } catch (e) {
    // One patient's lookup failing must not stop everyone else; they stay on this step and are retried.
    console.error("comms-process-journeys: message response failed", enrollment.id, e instanceof Error ? e.message : e);
  }
}

async function decideAndMove(admin: SupabaseClient, canvas: CanvasData, node: JourneyNode, enrollment: Row) {
  const target = responseTarget(canvas, node);
  const { data: message, error } = target
    ? await admin.from("comms_journey_message_log").select("status, delivery_status, sent_at")
        .eq("enrollment_id", enrollment.id).eq("node_id", target.id).eq("channel", "whatsapp").maybeSingle()
    : { data: null, error: null };
  // A read error is not "never sent": leave the patient where they are and try again on the next pass.
  if (error) throw new Error(`message lookup failed: ${error.message}`);

  let replied = false;
  const condition = node.data.response_condition;
  const digits = phoneLast10((enrollment.patients as Row | null)?.phone_e164);
  if (message && digits && (condition === "replied" || condition === "not_replied")) {
    const { data: inbound, error: inboundError } = await admin.from("whatsapp_conversations").select("id")
      .eq("direction", "inbound").gt("created_at", message.sent_at).like("phone", `%${digits}`).limit(1);
    if (inboundError) throw new Error(`reply lookup failed: ${inboundError.message}`);
    replied = !!inbound?.length;
  }

  const decision = decideResponse(node.data, message, replied, new Date());
  if (decision.action === "wait") {
    await admin.from("comms_journey_enrollments").update({ next_action_at: decision.until.toISOString() }).eq("id", enrollment.id);
    return;
  }
  const next = nextNodeId(canvas, node.id, decision.handle);
  if (next) await advanceTo(admin, enrollment.id, next);
  else await completeEnrollment(admin, enrollment.id);
}

async function processEnrollment(admin: SupabaseClient, journeyId: string, canvas: CanvasData, enrollment: Row, supabaseUrl: string) {
  const node = nodeById(canvas, enrollment.current_node_id) ?? findEntry(canvas);
  if (!node) return completeEnrollment(admin, enrollment.id);

  switch (node.type) {
    case "entry": {
      const next = nextNodeId(canvas, node.id);
      if (next) await advanceTo(admin, enrollment.id, next);
      else await completeEnrollment(admin, enrollment.id);
      return;
    }
    case "message":
      return processMessageNode(admin, journeyId, canvas, node, enrollment, supabaseUrl);
    case "delay": {
      const ms = Number(node.data.duration || 0) * DELAY_UNIT_MS[node.data.unit || "hours"];
      const next = nextNodeId(canvas, node.id);
      if (!next) return completeEnrollment(admin, enrollment.id);
      await admin
        .from("comms_journey_enrollments")
        .update({ current_node_id: next, next_action_at: new Date(Date.now() + ms).toISOString() })
        .eq("id", enrollment.id);
      return;
    }
    case "decision":
      return processDecisionNode(admin, canvas, node, enrollment);
    case "message_response":
      return processMessageResponseNode(admin, canvas, node, enrollment);
    case "meta_ad":
      return processMetaAdNode(admin, journeyId, canvas, node, enrollment);
    case "exit":
    default:
      return completeEnrollment(admin, enrollment.id);
  }
}

/** Anything still parked "pending_delivery" past its safety window: resolve it from the log we have. */
async function revivePendingDeliveries(admin: SupabaseClient, journeyId: string, canvas: CanvasData) {
  const { data: stale } = await admin
    .from("comms_journey_enrollments")
    .select("id, current_node_id")
    .eq("journey_id", journeyId)
    .eq("status", "pending_delivery")
    .lte("next_action_at", new Date().toISOString())
    .limit(200);

  for (const enrollment of stale || []) {
    const { data: log } = await admin
      .from("comms_journey_message_log")
      .select("status, delivery_status")
      .eq("enrollment_id", enrollment.id)
      .eq("node_id", enrollment.current_node_id)
      .maybeSingle();
    const s = String(log?.status || "").toLowerCase();
    const d = String(log?.delivery_status || "").toLowerCase();
    if (s === "failed" || d === "failed" || s === "undelivered" || d === "undelivered") {
      await afterFailedMessage(admin, canvas, enrollment.current_node_id, enrollment.id);
      continue;
    }
    // Delivered/read/sent, or the callback genuinely never arrived - either way, move on rather
    // than leaving the patient stuck forever.
    const next = nextNodeId(canvas, enrollment.current_node_id);
    if (next) await advanceTo(admin, enrollment.id, next);
    else await completeEnrollment(admin, enrollment.id);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const denied = authenticateCronRequest(req);
  if (denied) return denied;

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    await runScheduleSweep(admin);

    const { data: journeys } = await admin.from("comms_journeys").select("id, canvas_data").eq("status", "active");
    let processed = 0;

    for (const journey of journeys || []) {
      const canvas = parseCanvas(journey.canvas_data);
      await revivePendingDeliveries(admin, journey.id, canvas);

      const { data: enrollments } = await admin
        .from("comms_journey_enrollments")
        .select("*, patients(id, first_name, last_name, phone, email, last_visit_date)")
        .eq("journey_id", journey.id)
        .eq("status", "active")
        .lte("next_action_at", new Date().toISOString())
        .limit(BATCH_SIZE);

      for (const row of enrollments || []) {
        const patient = row.patients as Row | null;
        const enrollment = { ...row, patients: patient ? { ...patient, phone_e164: toE164IN(patient.phone) } : null };
        await processEnrollment(admin, journey.id, canvas, enrollment, supabaseUrl);
        processed++;
      }
    }

    return new Response(JSON.stringify({ ok: true, processed }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("comms-process-journeys failed", e instanceof Error ? e.message : e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unexpected error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
