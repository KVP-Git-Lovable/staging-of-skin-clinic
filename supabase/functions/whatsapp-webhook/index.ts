// Twilio WhatsApp inbound webhook -> Lovable AI conversational bot
// Optimized: returns TwiML <Response/> immediately, processes everything in background.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { internalRules, medicalRules } from "../_shared/bot-rules.ts";
import { appointmentNo, pickPrescription, splitForWhatsApp } from "../_shared/prescription-ids.ts";
import { BOT_BOOKED_STATUS, PAST_VISIT_STATUSES, statusForPatient, whyNotChangeable } from "../_shared/appointment-status.ts";
import { bookingDoctorName, bookingDoctorRank, checkSlot, formatMinutes, freeSlotMinutes, istParts, nearestMinute, offerByPart, SLOT_MINUTES, type Busy, type SlotCode } from "../_shared/booking-rules.ts";
import { cleanWhatsAppText } from "../_shared/whatsapp-format.ts";
import {
  addDays, dateId, dayButtonsContent, daysInBlock, dayLabel, DAY_LIST_QUESTION, DAY_QUESTION, listContent, listVariables,
  longDayLabel, parseDayChoiceId, pickableDay, rangeLabel, TYPE_DATE_QUESTION, weekBlocks, weekId, WEEK_QUESTION, type ContentDef,
} from "../_shared/day-picker.ts";
import { last10, validateSignup } from "../_shared/patient-signup.ts";
import { formatIstDate, formatIstTime, istDateTime, istDayBounds } from "../_shared/ist-time.ts";
import { OFFER_ANSWERS_ENABLED, OFFER_CONTEXT_DAYS, offerForTemplate, offerPrompt, type OfferInfo } from "../_shared/offer-info.ts";
import { isCampaignCategory, isFirstReplyToMarketing, marketingReplyText, mentionsOffer } from "../_shared/marketing-reply.ts";
import { CLINIC_PHONES_TEXT, clinicInfoPrompt, greetingReply, unregisteredNumberReply } from "../_shared/clinic-info.ts";
import {
  LOCK_MINUTES, MAX_FAILED_ATTEMPTS, matchCandidate, parseDateOfBirth, sessionIsFresh, wantsToSwitchPatient,
} from "../_shared/patient-identity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

const TWIML_EMPTY = `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`;
const twimlResponse = () =>
  new Response(TWIML_EMPTY, {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/xml" },
  });

// ---------- Tools ----------
// The clinic does not take orders on WhatsApp, so the shop/order tools are not offered to the AI.
const tools = [
  { type: "function", function: { name: "ask_which_day", description: "Show the patient the day buttons (Today, Tomorrow, Specific day). Call this when the doctor is known (or being chosen) but the DAY is not yet known. It sends the question itself, so do NOT write any other text after calling it. If it returns sent:false, ask 'Which *day* would you like?' in text instead.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "list_doctors", description: "List all available doctors/practitioners.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "find_free_slots", description: "List the free appointment times on one day. doctor_id may be 'any' to check every doctor. part_of_day (optional): morning, afternoon or evening. Use this when the patient has not chosen an exact time.", parameters: { type: "object", properties: { doctor_id: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD" }, part_of_day: { type: "string", description: "morning, afternoon or evening" } }, required: ["doctor_id", "date"] } } },
  { type: "function", function: { name: "check_doctor_availability", description: "Check whether a doctor can take an appointment at a date/time. doctor_id may be 'any' when the patient has no preference: it then picks the first doctor who is free. Applies every clinic rule (open days, 10:00 AM to 7:15 PM, quarter-hour times, the doctor's hours, no past times, no double booking). If not available it returns the reason and the next free times.", parameters: { type: "object", properties: { doctor_id: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD" }, time: { type: "string", description: "HH:MM 24h" } }, required: ["doctor_id", "date", "time"] } } },
  { type: "function", function: { name: "book_appointment", description: "Book an appointment after confirming with the patient. doctor_id may be 'any' when the patient has no preference. concern is the patient's primary concern in their own words (saved in the Investigation field).", parameters: { type: "object", properties: { doctor_id: { type: "string" }, date: { type: "string" }, time: { type: "string" }, concern: { type: "string" }, service: { type: "string", description: "Optional. Defaults to Consultation." } }, required: ["doctor_id", "date", "time"] } } },
  { type: "function", function: { name: "list_patient_appointments", description: "List patient's upcoming appointments.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "list_past_appointments", description: "List the patient's last 5 past visits (appointments that were completed, checked in, or confirmed and whose time has passed), most recent first.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "list_my_invoices", description: "List the patient's invoices for their confirmed appointments (newest first, at most 10), each with its number in the list, date and service.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "send_invoice_pdf", description: "Send one invoice PDF to the patient on WhatsApp, after they have chosen which one. n is the number from list_my_invoices, counting from 1 (the first invoice is n=1).", parameters: { type: "object", properties: { n: { type: "integer", description: "The invoice's number in the list from list_my_invoices" } }, required: ["n"] } } },
  { type: "function", function: { name: "list_my_prescriptions", description: "List ALL of the patient's prescriptions with their appointment number and date, newest first.", parameters: { type: "object", properties: {}, required: [] } } },
  { type: "function", function: { name: "send_prescription_pdf", description: "Send one of the patient's prescriptions to them on WhatsApp as a PDF. appointment_no is the appointment number shown in the list (like A-1234), or 'latest'.", parameters: { type: "object", properties: { appointment_no: { type: "string" } }, required: ["appointment_no"] } } },
  { type: "function", function: { name: "cancel_appointment", description: "Cancel an appointment after explicit patient confirmation.", parameters: { type: "object", properties: { appointment_id: { type: "string" } }, required: ["appointment_id"] } } },
  { type: "function", function: { name: "reschedule_appointment", description: "Change the date and time of an upcoming appointment (same doctor). Applies every booking rule and refuses past, cancelled or completed appointments.", parameters: { type: "object", properties: { appointment_id: { type: "string" }, new_date: { type: "string" }, new_time: { type: "string" } }, required: ["appointment_id", "new_date", "new_time"] } } },
];

// The patient's own prescriptions: visits that have medicines on them, newest first.
async function patientPrescriptionList(sb: any, patientId: string): Promise<{ id: string; appointment_id: string | null; procedure_date: string | null; date_not_recorded: boolean }[]> {
  const { data: procs } = await sb.from("procedures").select("id, appointment_id, procedure_date, date_not_recorded").eq("patient_id", patientId).order("procedure_date", { ascending: false }).limit(500);
  const visits: any[] = procs || [];
  const withMedicines = new Set<string>();
  for (let i = 0; i < visits.length; i += 100) {
    const ids = visits.slice(i, i + 100).map((v) => v.id);
    const { data: rx } = await sb.from("prescriptions").select("procedure_id").in("procedure_id", ids);
    for (const r of (rx as any[]) || []) if (r.procedure_id) withMedicines.add(r.procedure_id);
  }
  return visits.filter((v) => withMedicines.has(v.id));
}

type ToolContext = { phone: string; sendMedia: (url: string, caption: string) => Promise<string | null>; askDay: () => Promise<boolean> };

// ---------- Booking rules helpers ----------
/** Every free time to offer after a refusal. None when the day is closed or the time is outside opening hours (the patient is just told the hours). */
const timesToOffer = (code: string | undefined, free: number[]): string[] =>
  code === "closed" || code === "window" || code === "grid" ? [] : free.map(formatMinutes);

/** Shown as "Source: WhatsApp Bot" on the appointment in the app. */
/** The patient's invoices for confirmed appointments (not cancelled or merged), newest first, at most 10. */
async function patientInvoiceList(sb: any, patientId: string) {
  const { data, error } = await sb.from("invoices")
    .select("id, invoice_number, pdf_url, status, cancelled_at, merged_into_invoice_id, services, appointment:appointments!invoices_appointment_id_fkey(start_time, status, service)")
    .eq("patient_id", patientId)
    .not("appointment_id", "is", null)
    .limit(100);
  if (error) console.error("[whatsapp-webhook] invoice list failed:", error.message);
  return ((data || []) as any[])
    .filter((i) => i.appointment && ["Confirmed", "Checked In", "Completed"].includes(i.appointment.status)
      && !i.cancelled_at && !i.merged_into_invoice_id && i.status !== "Cancelled")
    .sort((a, b) => String(b.appointment.start_time).localeCompare(String(a.appointment.start_time)))
    .slice(0, 10);
}

const BOT_SOURCE = "WhatsApp Bot";
const doctorLabel = (d: any) => bookingDoctorName(d.first_name, d.last_name) || `Dr. ${d.first_name} ${d.last_name}`;

async function busyFor(sb: any, doctorId: string, ymd: string, excludeId?: string): Promise<Busy[]> {
  const day = istDayBounds(ymd);
  let q = sb.from("appointments").select("id, start_time, end_time").eq("staff_id", doctorId).gte("start_time", day.start).lte("start_time", day.end).neq("status", "Cancelled");
  if (excludeId) q = q.neq("id", excludeId);
  const { data } = await q;
  return (data || []).map((a: any) => ({ start: new Date(a.start_time), end: new Date(a.end_time) }));
}

async function bookableDoctors(sb: any) {
  const { data } = await sb.from("staff").select("id, first_name, last_name, role").eq("is_active", true).neq("role", "Admin").order("first_name");
  return (data || [])
    .filter((d: any) => bookingDoctorName(d.first_name, d.last_name))
    .sort((a: any, b: any) => bookingDoctorRank(a.first_name, a.last_name) - bookingDoctorRank(b.first_name, b.last_name));
}

// ---------- New patient sign-up (a number the clinic does not know) ----------
const SIGNUP_SOURCE = "WhatsApp Bot";
const registerTool = [{ type: "function", function: { name: "register_patient", description: "Create the patient profile. Call it ONLY after the patient has seen all five details and said yes.", parameters: { type: "object", properties: { full_name: { type: "string", description: "first and last name" }, phone: { type: "string", description: "10 digit phone number" }, email: { type: "string" }, gender: { type: "string", description: "Male, Female or Other" }, date_of_birth: { type: "string", description: "DD/MM/YY or DD/MM/YYYY, exactly as the patient wrote it" } }, required: ["full_name", "phone", "email", "gender", "date_of_birth"] } } }];

/** Checks every answer, refuses duplicates, then creates the profile. Returns what the AI should hear. */
async function registerPatient(sb: any, waPhone: string, args: any): Promise<{ result: string; created?: { id: string; first_name: string } }> {
  const v = validateSignup(args || {});
  if (!v.ok) return { result: JSON.stringify({ success: false, error: v.error }) };
  const waLast10 = last10(waPhone);
  const numbers = Array.from(new Set([waLast10, v.typedLast10].filter(Boolean)));
  const { data: samePhone } = await sb.from("patients").select("id").in("phone_last10", numbers).limit(1);
  const { data: sameEmail } = await sb.from("patients").select("id").ilike("email", v.email).limit(1);
  if ((samePhone && samePhone.length) || (sameEmail && sameEmail.length)) {
    // Never say whose profile it is.
    return { result: JSON.stringify({ success: false, duplicate: true, error: `A profile with this phone number or email already exists, so I cannot create another one. Ask them to call the clinic on ${CLINIC_PHONES_TEXT} so the team can link this WhatsApp number to their profile. Do not say whose profile it is.` }) };
  }
  const row: any = {
    first_name: v.firstName, last_name: v.lastName, phone: waPhone, email: v.email, gender: v.gender,
    date_of_birth: v.dateOfBirth, source: SIGNUP_SOURCE,
    notes: "Registered on WhatsApp.",
  };
  if (v.typedLast10 !== waLast10) row.alternate_phone = v.typedLast10;
  const { data, error } = await sb.from("patients").insert(row).select("id, first_name").single();
  if (error || !data) {
    console.error("[whatsapp-webhook] patient sign-up failed:", error?.message);
    return { result: JSON.stringify({ success: false, error: "The profile could not be created right now. Say sorry and ask them to try again in a minute or call the clinic." }) };
  }
  return { result: JSON.stringify({ success: true }), created: { id: data.id, first_name: data.first_name } };
}

/**
 * The chat with a number we do not know: collect the five details, confirm, create the profile.
 * Booking and everything else wait until the profile exists.
 */
async function runRegistrationChat(sb: any, waPhone: string, userBody: string, history: any[]): Promise<{ text: string; created?: { id: string; first_name: string } }> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return { text: unregisteredNumberReply() };
  const today = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const shown = waPhone.replace(/^\+?91/, "+91 ");
  const system = `You are the WhatsApp assistant of The Skin Clinic, a dermatology clinic in Mangalore. Today is ${today}. This WhatsApp number (${waPhone}) is NOT registered, so you must create a patient profile before anything else. Nobody can book, view appointments, or get invoices or prescriptions until the profile exists.

CREATING THE PROFILE
- Collect exactly these five details, in this order, ONE short question at a time (skip any the patient has already given, in any message, and never ask twice):
  1. Name (first name is required; the last name is optional, so if they give only one name accept it and do not ask again)
  2. Phone number: ask "What is your *phone number*? Is it this WhatsApp number, ${shown}? Reply *Yes* or type a different number." If they say yes, use ${waPhone}.
  3. Email id (required)
  4. Gender: ask "What is your *gender*?" and list 1. Male 2. Female 3. Other (a reply of 1, 2 or 3 means that option)
  5. Date of birth: ask "What is your *date of birth*? Please send it as DD/MM/YY, for example 25/03/95." Accept DD/MM/YYYY too. Never guess a date; if it is not a clear day, month and year, ask again.
- If the patient wrote "hi" or asked to book, start with: "Hello! 👋 Welcome to The Skin Clinic, Mangalore. I couldn't find this number in our records, so let's create your profile first. It takes a minute." and then ask for the full name.
- When you have all five, show them using EXACTLY this layout, one detail per line, a blank line, then the question:
Please check your details:
Name: *<name>*
Phone: *<phone>*
Email: *<email>*
Gender: *<gender>*
Date of birth: *<DD/MM/YYYY>*

Shall I create your profile?
- Only after a clear yes call register_patient with the details. If they want to change something, change it and show the details again.
- If register_patient returns an error, tell the patient in one or two plain sentences and fix it (for example ask for the email again). If it says a profile already exists, say that and give the clinic phone numbers; do not try again.
- If they say "cancel", "stop" or "no thanks", say that nothing was created and they can message again any time.
- You may answer questions about the clinic's address, timings and contact details from the CLINIC INFORMATION below. For anything else (booking, appointments, invoices, prescriptions) say the profile is needed first and ask the next missing detail.
- Keep every message short. Bold only with single asterisks around the key words, for example *full name*, with no space inside. Never use two asterisks.

${clinicInfoPrompt()}

${medicalRules(CLINIC_PHONES_TEXT)}

${internalRules(CLINIC_PHONES_TEXT)}`;

  const messages: any[] = [{ role: "system", content: system }, ...history, { role: "user", content: userBody }];
  let created: { id: string; first_name: string } | undefined;
  for (let round = 1; round <= 4; round++) {
    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "google/gemini-3-flash-preview", messages, tools: round === 4 ? undefined : registerTool, stream: false }),
    });
    if (!resp.ok) { console.error("[whatsapp-webhook] sign-up AI error:", resp.status); return { text: unregisteredNumberReply() }; }
    const msg = (await resp.json()).choices?.[0]?.message;
    if (!msg) return { text: unregisteredNumberReply() };
    if (msg.tool_calls?.length) {
      messages.push(msg);
      for (const tc of msg.tool_calls) {
        let a: any = {};
        try { a = JSON.parse(tc.function.arguments || "{}"); } catch { /* empty */ }
        const r = tc.function.name === "register_patient" && !created ? await registerPatient(sb, waPhone, a) : { result: JSON.stringify({ success: false, error: "Not available." }) };
        if (r.created) created = r.created;
        messages.push({ role: "tool", tool_call_id: tc.id, content: r.result });
      }
      if (created) break;
      continue;
    }
    const text = cleanWhatsAppText((msg.content || "").trim());
    if (text) return { text };
    messages.push({ role: "system", content: "Reply to the patient's last message now." });
  }
  if (created) {
    // Profile made: show the normal welcome with the three options.
    return { created, text: `Your profile is created, ${created.first_name}. ✅\n\n${greetingReply(created.first_name)}` };
  }
  return { text: unregisteredNumberReply() };
}

/** Next free times for a doctor on a day, or null if the doctor does not exist. */
async function slotsFor(sb: any, doctorId: string, ymd: string, excludeId?: string) {
  const { data: doc } = await sb.from("staff").select("id, first_name, last_name").eq("id", doctorId).maybeSingle();
  if (!doc) return null;
  const name = doctorLabel(doc);
  const busy = await busyFor(sb, doctorId, ymd, excludeId);
  return { name, free: freeSlotMinutes({ ymd, doctorName: name, busy, now: new Date() }) };
}


type DoctorDay = { id: string; name: string; free: number[] };

/** Free times of every booking doctor on one day, in list order (Vindhya, Punya, Ashwini). */
async function allDoctorSlots(sb: any, ymd: string, excludeId?: string): Promise<DoctorDay[]> {
  const docs = (await bookableDoctors(sb)).filter((d: any) => d.id !== excludeId);
  const rows = await Promise.all(docs.map(async (d: any) => {
    const r = await slotsFor(sb, d.id, ymd);
    return r ? { id: d.id as string, name: r.name as string, free: r.free as number[] } : null;
  }));
  return rows.filter(Boolean) as DoctorDay[];
}

/** The free time closest to the asked one across these doctors (ties: the earlier time, then the doctor listed first). */
function nearestAmong(days: DoctorDay[], requested: number): { minute: number; id: string; name: string } | null {
  let best: { minute: number; id: string; name: string } | null = null;
  for (const d of days) {
    const m = nearestMinute(d.free, requested);
    if (m === null) continue;
    if (!best) { best = { minute: m, id: d.id, name: d.name }; continue; }
    const dist = Math.abs(m - requested), bd = Math.abs(best.minute - requested);
    if (dist < bd || (dist === bd && m < best.minute)) best = { minute: m, id: d.id, name: d.name };
  }
  return best;
}

/** The first open day after this one on which any doctor has a free time (looks up to 14 days ahead). */
async function nextDayWithFreeTimes(sb: any, fromYmd: string): Promise<{ date: string; label: string } | null> {
  for (let i = 1; i <= 14; i++) {
    const ymd = addDays(fromYmd, i);
    const noon = istDateTime(ymd, "12:00");
    if (!noon || istParts(noon).weekday === 0) continue;
    if ((await allDoctorSlots(sb, ymd)).some((d) => d.free.length)) return { date: ymd, label: longDayLabel(ymd) };
  }
  return null;
}

/**
 * "Any doctor": the first doctor (Vindhya, Punya, Ashwini) who can take this time. When nobody can, the answer
 * carries the nearest free time with any doctor, or the next day that has one, so the patient is asked about that.
 */
async function pickAnyDoctor(sb: any, ymd: string, start: Date): Promise<{ chosen?: { id: string; name: string }; out?: any }> {
  const days = await allDoctorSlots(sb, ymd);
  const fails: { code: SlotCode; message: string }[] = [];
  for (const d of days) {
    const res = checkSlot({ start, doctorName: d.name, busy: await busyFor(sb, d.id, ymd), now: new Date() });
    if (res.ok) return { chosen: { id: d.id, name: d.name } };
    if (res.code && res.message) fails.push({ code: res.code, message: res.message });
  }
  const minutes = istParts(start).minutes;
  const general = fails.find((f) => ["closed", "past", "grid", "window"].includes(f.code));
  if (general) return { out: { available: false, any_doctor: true, reason: general.message, reason_code: general.code, ...offerByPart(general.code, [], minutes) } };
  const union = [...new Set(days.flatMap((d) => d.free))].sort((a, b) => a - b);
  const out: any = { available: false, any_doctor: true, reason: "None of our doctors is free at that time.", reason_code: "taken", ...offerByPart("taken", union, minutes) };
  const near = nearestAmong(days, minutes);
  if (near) out.nearest_free_time = { time: formatMinutes(near.minute), doctor_name: near.name, doctor_id: near.id };
  else out.next_day_with_free_times = await nextDayWithFreeTimes(sb, ymd);
  return { out };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The AI sometimes passes a doctor's name ("Punya", "Dr. Ashwini") instead of the id. Turn it into the id. */
async function resolveDoctorId(sb: any, value: unknown): Promise<string | null> {
  const v = String(value ?? "").trim();
  if (v.toLowerCase() === "any") return "any";
  const doctors = await bookableDoctors(sb);
  if (UUID_RE.test(v)) return doctors.some((d: any) => d.id === v) ? v : null;
  const wanted = bookingDoctorName(v, "");
  const hit = doctors.find((d: any) => wanted && doctorLabel(d) === wanted);
  return hit ? hit.id : null;
}

async function executeTool(sb: any, toolName: string, args: any, patientId: string, patientName: string, ctx: ToolContext) {
  if (["find_free_slots", "check_doctor_availability", "book_appointment"].includes(toolName)) {
    const id = await resolveDoctorId(sb, args?.doctor_id);
    if (!id) return JSON.stringify({ success: false, available: false, error: "Unknown doctor. Use list_doctors and pass one of those ids." });
    args = { ...args, doctor_id: id };
  }
  switch (toolName) {
    case "ask_which_day": {
      const sent = await ctx.askDay();
      return JSON.stringify({ sent, note: sent ? "The day buttons were sent. Write nothing more." : "Buttons could not be sent. Ask which day in text." });
    }
    case "list_doctors": {
      const doctors = await bookableDoctors(sb);
      return JSON.stringify({ doctors: doctors.map((d: any) => ({ id: d.id, name: doctorLabel(d) })) });
    }
    case "find_free_slots": {
      const { doctor_id, date, part_of_day } = args;
      const noon = istDateTime(date, "12:00");
      if (!noon) return JSON.stringify({ error: "Please give the date as YYYY-MM-DD." });
      if (istParts(noon).weekday === 0) return JSON.stringify({ closed: true, reason: "The clinic is closed on Sundays." });
      const inPart = (m: number) => !part_of_day ? true : /morning/i.test(part_of_day) ? m < 12 * 60 : /afternoon/i.test(part_of_day) ? (m >= 12 * 60 && m < 16 * 60) : m >= 16 * 60;
      const ids: string[] = doctor_id === "any" ? (await bookableDoctors(sb)).map((d: any) => d.id) : [doctor_id];
      const out: any[] = [];
      for (const id of ids) {
        const r = await slotsFor(sb, id, date);
        if (!r) continue;
        const free = r.free.filter(inPart);
        out.push({ doctor_id: id, doctor: r.name, free_times: free.map(formatMinutes), none_in_that_part_of_day: free.length === 0 && r.free.length > 0 });
      }
      return JSON.stringify({ date, doctors: out });
    }
    case "check_doctor_availability": {
      const { doctor_id, date, time } = args;
      const startDate = istDateTime(date, time);
      if (!startDate) return JSON.stringify({ available: false, reason: "Please give the date as YYYY-MM-DD and the time as HH:MM." });
      if (doctor_id === "any") {
        const pick = await pickAnyDoctor(sb, date, startDate);
        return JSON.stringify(pick.chosen
          ? { available: true, any_doctor: true, doctor_id: pick.chosen.id, doctor_name: pick.chosen.name, date, time, note: "This doctor was chosen for the patient. Say which doctor, and book with this doctor_id." }
          : pick.out);
      }
      const r = await slotsFor(sb, doctor_id, date);
      if (!r) return JSON.stringify({ available: false, reason: "Doctor not found." });
      const busy = await busyFor(sb, doctor_id, date);
      const res = checkSlot({ start: startDate, doctorName: r.name, busy, now: new Date() });
      if (res.ok) return JSON.stringify({ available: true, doctor_name: r.name, date, time });
      const out: any = { available: false, reason: res.message, reason_code: res.code, doctor_name: r.name };
      Object.assign(out, offerByPart(res.code, r.free, istParts(startDate).minutes));
      if (res.code === "taken" || res.code === "doctor_hours") {
        // Another doctor who is free at this very time, or failing that the nearest free time with another doctor.
        const others = await allDoctorSlots(sb, date, doctor_id);
        const minutes = istParts(startDate).minutes;
        const same = others.filter((o) => o.free.includes(minutes));
        out.other_doctors_free_at_that_time = same.map((o) => o.name);
        const near = same[0] ? { minute: minutes, id: same[0].id, name: same[0].name } : nearestAmong(others, minutes);
        if (near) out.other_doctor_offer = { doctor_name: near.name, doctor_id: near.id, time: formatMinutes(near.minute), same_time: near.minute === minutes };
      }
      return JSON.stringify(out);
    }
    case "book_appointment": {
      if (args.doctor_id === "any") {
        const when = istDateTime(args.date, args.time);
        if (!when) return JSON.stringify({ success: false, error: "Please give the date as YYYY-MM-DD and the time as HH:MM." });
        const pick = await pickAnyDoctor(sb, args.date, when);
        if (!pick.chosen) return JSON.stringify({ success: false, error: pick.out.reason, ...pick.out });
        args = { ...args, doctor_id: pick.chosen.id };
      }
      const { doctor_id, date, time, concern } = args;
      const service = (args.service || "").trim() || "Consultation";
      const startDate = istDateTime(date, time);
      if (!startDate) return JSON.stringify({ success: false, error: "Please give the date as YYYY-MM-DD and the time as HH:MM." });
      // Check again right before saving, in case someone took the slot while the patient was deciding.
      const r = await slotsFor(sb, doctor_id, date);
      if (!r) return JSON.stringify({ success: false, error: "Doctor not found." });
      const res = checkSlot({ start: startDate, doctorName: r.name, busy: await busyFor(sb, doctor_id, date), now: new Date() });
      if (!res.ok) return JSON.stringify({ success: false, error: res.message, reason_code: res.code, ...offerByPart(res.code, r.free, istParts(startDate).minutes) });
      const endDate = new Date(startDate.getTime() + SLOT_MINUTES * 60000);
      const { data: appt, error } = await sb.from("appointments").insert({ patient_id: patientId, patient_name: patientName, staff_id: doctor_id, service, reason_for_consultation: (concern || "").trim() || null, start_time: startDate.toISOString(), end_time: endDate.toISOString(), status: BOT_BOOKED_STATUS, source: BOT_SOURCE }).select("id, start_time").single();
      if (error) return JSON.stringify({ success: false, error: error.message });
      return JSON.stringify({ success: true, status: "waiting for the clinic to confirm", appointment: { id: appt.id, doctor: r.name, date: formatIstDate(appt.start_time), time: formatIstTime(appt.start_time), concern: (concern || "").trim() || null } });
    }
    case "list_patient_appointments": {
      const { data } = await sb.from("appointments").select("id, service, start_time, status, staff:staff!appointments_staff_id_fkey(first_name, last_name)").eq("patient_id", patientId).gte("start_time", new Date().toISOString()).neq("status", "Cancelled").order("start_time", { ascending: true }).limit(10);
      return JSON.stringify({ upcoming_appointments: (data || []).map((a: any) => ({ id: a.id, service: a.service, date: formatIstDate(a.start_time), time: formatIstTime(a.start_time), status: statusForPatient(a.status), doctor: a.staff ? doctorLabel(a.staff) : "Not assigned" })) });
    }
    case "list_past_appointments": {
      // Only this patient's own completed visits, newest first, and only what a patient may be told:
      // when, which service, which doctor. No notes, prices or payments.
      const { data } = await sb.from("appointments").select("id, service, start_time, staff:staff!appointments_staff_id_fkey(first_name, last_name)").eq("patient_id", patientId).in("status", [...PAST_VISIT_STATUSES]).lt("start_time", new Date().toISOString()).order("start_time", { ascending: false }).limit(5);
      return JSON.stringify({ past_appointments: (data || []).map((a: any) => ({ service: a.service || "Consultation", date: formatIstDate(a.start_time), time: formatIstTime(a.start_time), doctor: a.staff ? doctorLabel(a.staff) : "Not assigned" })), note: (data || []).length === 0 ? "No completed visits on record." : "Last 5 completed visits only." });
    }
    case "list_my_invoices": {
      const list = await patientInvoiceList(sb, patientId);
      return JSON.stringify({
        count: list.length,
        invoices: list.map((i, k) => ({ n: k + 1, date: formatIstDate(i.appointment.start_time), service: (i.services && i.services[0]) || i.appointment.service || "Consultation" })),
        note: list.length === 0 ? "No invoices found for confirmed appointments." : "Newest first. Show every one as a numbered list with the date and service only (no amounts or invoice numbers), then ask which one they mean.",
      });
    }
    case "send_invoice_pdf": {
      const list = await patientInvoiceList(sb, patientId);
      const pick = list.length === 1 ? list[0] : list[Number(args.n) - 1];
      if (!pick) return JSON.stringify({ success: false, error: "That number is not in this patient's invoice list. Ask them to choose a number from the list." });
      let url: string | null = pick.pdf_url || null;
      if (!url) {
        const { data, error } = await sb.functions.invoke("generate-invoice-pdf", { body: { invoiceId: pick.id, wait: true } });
        if (error || !data?.url) {
          console.error("[whatsapp-webhook] invoice pdf failed:", error?.message || data?.error);
          return JSON.stringify({ success: false, error: "Could not prepare the invoice right now." });
        }
        url = data.url;
      }
      const when = formatIstDate(pick.appointment.start_time);
      const sid = await ctx.sendMedia(url!, `Your invoice (${when})\nThe Skin Clinic, Mangalore`);
      if (!sid) return JSON.stringify({ success: false, error: "The document could not be sent on WhatsApp. Please ask them to call the clinic." });
      await sb.from("whatsapp_conversations").insert({ patient_id: patientId, phone: ctx.phone, direction: "outbound", role: "assistant", content: `[Invoice PDF sent: ${when}]`, message_sid: sid });
      return JSON.stringify({ success: true, sent: { date: when } });
    }
    case "list_my_prescriptions": {
      const list = await patientPrescriptionList(sb, patientId);
      return JSON.stringify({
        count: list.length,
        prescriptions: list.map((p) => ({ appointment_no: appointmentNo(p), date: p.date_not_recorded || !p.procedure_date ? "date not recorded" : formatIstDate(p.procedure_date) })),
        note: list.length === 0 ? "No prescriptions on record." : "Newest first. Show every one, with the date only. appointment_no is for your use in send_prescription_pdf, not for the patient.",
      });
    }
    case "send_prescription_pdf": {
      const list = await patientPrescriptionList(sb, patientId);
      const pick = pickPrescription(list, String(args.appointment_no || ""));
      if (!pick) return JSON.stringify({ success: false, error: "That appointment number is not in this patient's list. Ask them to choose a number from the list." });
      const { data, error } = await sb.functions.invoke("generate-prescription-pdf", { body: { procedureId: pick.id, mode: "download" } });
      if (error || !data?.base64) {
        console.error("[whatsapp-webhook] prescription pdf failed:", error?.message || data?.error);
        return JSON.stringify({ success: false, error: "Could not prepare the prescription right now." });
      }
      const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
      const fileName = String(data.filename || "prescription.pdf").replace(/[^A-Za-z0-9._-]/g, "_");
      // A random folder name keeps the file's address unguessable; the link itself expires in an hour.
      const path = `whatsapp-prescriptions/${crypto.randomUUID()}/${fileName}`;
      const { error: upErr } = await sb.storage.from("procedure-attachments").upload(path, bytes, { contentType: "application/pdf", upsert: false });
      if (upErr) { console.error("[whatsapp-webhook] prescription upload failed:", upErr.message); return JSON.stringify({ success: false, error: "Could not prepare the prescription right now." }); }
      const { data: signed } = await sb.storage.from("procedure-attachments").createSignedUrl(path, 3600);
      if (!signed?.signedUrl) return JSON.stringify({ success: false, error: "Could not prepare the prescription right now." });
      const when = pick.date_not_recorded || !pick.procedure_date ? "date not recorded" : formatIstDate(pick.procedure_date);
      const sid = await ctx.sendMedia(signed.signedUrl, `Your prescription (${when})\nThe Skin Clinic, Mangalore`);
      if (!sid) return JSON.stringify({ success: false, error: "The document could not be sent on WhatsApp. Please ask them to call the clinic." });
      await sb.from("whatsapp_conversations").insert({ patient_id: patientId, phone: ctx.phone, direction: "outbound", role: "assistant", content: `[Prescription PDF sent: ${when}, Appointment No ${appointmentNo(pick)}]`, message_sid: sid });
      return JSON.stringify({ success: true, sent: { appointment_no: appointmentNo(pick), date: when } });
    }
    case "cancel_appointment": {
      const { appointment_id } = args;
      const { data: appt } = await sb.from("appointments").select("id, patient_id, status, start_time").eq("id", appointment_id).single();
      if (!appt || appt.patient_id !== patientId) return JSON.stringify({ success: false, error: "Appointment not found." });
      const blocked = whyNotChangeable(appt);
      if (blocked) return JSON.stringify({ success: false, error: blocked });
      const { error } = await sb.from("appointments").update({ status: "Cancelled" }).eq("id", appointment_id);
      if (error) return JSON.stringify({ success: false, error: error.message });
      return JSON.stringify({ success: true });
    }
    case "reschedule_appointment": {
      const { appointment_id, new_date, new_time } = args;
      const { data: appt } = await sb.from("appointments").select("id, patient_id, status, staff_id, start_time").eq("id", appointment_id).single();
      if (!appt || appt.patient_id !== patientId) return JSON.stringify({ success: false, error: "Appointment not found." });
      const blocked = whyNotChangeable(appt);
      if (blocked) return JSON.stringify({ success: false, error: blocked });
      const newStart = istDateTime(new_date, new_time);
      if (!newStart) return JSON.stringify({ success: false, error: "Please give the date as YYYY-MM-DD and the time as HH:MM." });
      const doctorId: string | null = appt.staff_id;
      if (!doctorId) return JSON.stringify({ success: false, error: "This appointment has no doctor yet. Please call the clinic to change it." });
      const r = await slotsFor(sb, doctorId, new_date, appointment_id);
      if (!r) return JSON.stringify({ success: false, error: "Doctor not found." });
      const res = checkSlot({ start: newStart, doctorName: r.name, busy: await busyFor(sb, doctorId, new_date, appointment_id), now: new Date() });
      if (!res.ok) return JSON.stringify({ success: false, error: res.message, reason_code: res.code, ...offerByPart(res.code, r.free, istParts(newStart).minutes) });
      const newEnd = new Date(newStart.getTime() + SLOT_MINUTES * 60000);
      const changes: any = { start_time: newStart.toISOString(), end_time: newEnd.toISOString(), status: BOT_BOOKED_STATUS };
      const { error } = await sb.from("appointments").update(changes).eq("id", appointment_id);
      if (error) return JSON.stringify({ success: false, error: error.message });
      return JSON.stringify({ success: true, status: "waiting for the clinic to confirm", doctor: r.name, previous: { date: formatIstDate(appt.start_time), time: formatIstTime(appt.start_time) }, new_date: formatIstDate(newStart), new_time: formatIstTime(newStart) });
    }
    case "list_shop_products": {
      const { category } = args;
      let q = sb.from("pharma_products").select("id, name, category, selling_price, generic_name");
      if (category) q = q.ilike("category", `%${category}%`);
      const { data } = await q.limit(20);
      return JSON.stringify({ products: (data || []).map((p: any) => ({ id: p.id, name: p.name, category: p.category, price: p.selling_price })) });
    }
    case "order_products": {
      const { items, delivery_method } = args;
      const totalAmount = items.reduce((s: number, i: any) => s + i.quantity * i.unit_price, 0);
      let address = null, city = null, state = null, pincode = null, phone = null;
      if (delivery_method === "delivery") {
        const { data: pat } = await sb.from("patients").select("address, city, state, pincode, phone").eq("id", patientId).single();
        if (pat) { address = pat.address; city = pat.city; state = pat.state; pincode = pat.pincode; phone = pat.phone; }
      }
      const { data: order, error } = await sb.from("portal_orders").insert({ patient_id: patientId, patient_name: patientName, total_amount: totalAmount, delivery_method, status: "Pending", payment_status: "Pending", address, city, state, pincode, phone }).select("id").single();
      if (error) return JSON.stringify({ success: false, error: error.message });
      const orderItems = items.map((item: any) => ({ order_id: order.id, product_id: item.product_id, product_name: item.product_name, quantity: item.quantity, unit_price: item.unit_price, total_price: item.quantity * item.unit_price }));
      await sb.from("portal_order_items").insert(orderItems);
      return JSON.stringify({ success: true, order: { id: order.id, total: totalAmount, delivery_method, item_count: items.length } });
    }
    case "list_patient_orders": {
      const { data } = await sb.from("portal_orders").select("id, total_amount, status, payment_status, delivery_method, tracking_number, created_at").eq("patient_id", patientId).order("created_at", { ascending: false }).limit(10);
      return JSON.stringify({ orders: (data || []).map((o: any) => ({ id: o.id, total: o.total_amount, status: o.status, payment: o.payment_status, delivery: o.delivery_method, tracking: o.tracking_number, date: new Date(o.created_at).toLocaleDateString("en-IN") })) });
    }
    case "reorder_previous_order": {
      const { order_id, delivery_method } = args;
      const { data: origOrder } = await sb.from("portal_orders").select("id, patient_id").eq("id", order_id).single();
      if (!origOrder || origOrder.patient_id !== patientId) return JSON.stringify({ success: false, error: "Order not found." });
      const { data: origItems } = await sb.from("portal_order_items").select("product_id, product_name, quantity, unit_price, total_price").eq("order_id", order_id);
      if (!origItems || origItems.length === 0) return JSON.stringify({ success: false, error: "No items in original order." });
      const totalAmount = origItems.reduce((s: number, i: any) => s + Number(i.total_price), 0);
      let address = null, city = null, state = null, pincode = null, phone = null;
      if (delivery_method === "delivery") {
        const { data: pat } = await sb.from("patients").select("address, city, state, pincode, phone").eq("id", patientId).single();
        if (pat) { address = pat.address; city = pat.city; state = pat.state; pincode = pat.pincode; phone = pat.phone; }
      }
      const { data: newOrder, error } = await sb.from("portal_orders").insert({ patient_id: patientId, patient_name: patientName, total_amount: totalAmount, delivery_method, status: "Pending", payment_status: "Pending", address, city, state, pincode, phone }).select("id").single();
      if (error) return JSON.stringify({ success: false, error: error.message });
      const newItems = origItems.map((item: any) => ({ order_id: newOrder.id, product_id: item.product_id, product_name: item.product_name, quantity: item.quantity, unit_price: item.unit_price, total_price: item.total_price }));
      await sb.from("portal_order_items").insert(newItems);
      return JSON.stringify({ success: true, order: { id: newOrder.id, total: totalAmount, delivery_method, item_count: origItems.length } });
    }
    case "track_order": {
      const { order_id } = args;
      const { data: order } = await sb.from("portal_orders").select("id, patient_id, total_amount, status, payment_status, delivery_method, tracking_number, created_at").eq("id", order_id).single();
      if (!order || order.patient_id !== patientId) return JSON.stringify({ error: "Order not found." });
      return JSON.stringify({ order: { id: order.id, total: order.total_amount, status: order.status, payment: order.payment_status, delivery: order.delivery_method, tracking_number: order.tracking_number || "Not yet assigned", ordered_on: new Date(order.created_at).toLocaleDateString("en-IN") } });
    }
    default:
      return JSON.stringify({ error: "Unknown tool" });
  }
}

// ---------- Helpers ----------
function normalizeIncomingPhone(twilioFrom: string): string {
  return twilioFrom.replace(/^whatsapp:/, "").trim();
}

/**
 * Which patient a message from this number is from.
 *
 * This used to ask for any patient on the number and take the first row back
 * - `.limit(1)` with no ORDER BY, which has no defined answer. The clinic
 * reminded Pooja N Patil of her appointment tomorrow, she replied "Confirm",
 * and the bot thanked Vihaan: her son shares the number and Postgres happened
 * to hand his row over first. 2,587 numbers here carry more than one patient,
 * 5,879 people in all, and for every one of them the answer was arbitrary.
 *
 * whatsapp_patient_for_phone picks the one with an appointment around now,
 * failing that whoever came most recently, failing that the oldest profile.
 * The rule lives in the database (see the 20261118140000 migration) because
 * it needs the appointments to decide, and because one copy of it cannot
 * disagree with another.
 */
/**
 * The patient on this number, or null. A database ERROR is retried twice and is NOT the same as
 * "not registered": the result says failed so the caller can say "try again" instead of
 * telling a registered patient their number is unknown.
 */
async function findPatientByPhone(sb: any, phone: string): Promise<{ patient: any; failed: boolean }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: patientId, error } = await sb.rpc("whatsapp_patient_for_phone", { p_phone: phone });
    if (error) {
      console.error("[whatsapp-webhook] patient lookup failed (attempt " + (attempt + 1) + "):", error.message);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    if (!patientId) return { patient: null, failed: false };
    const { data, error: readErr } = await sb
      .from("patients")
      .select("id, first_name, last_name, phone, gender, date_of_birth, skin_type, skin_concerns, allergies, current_medications, medical_history")
      .eq("id", patientId)
      .maybeSingle();
    if (readErr) {
      console.error("[whatsapp-webhook] patient read failed (attempt " + (attempt + 1) + "):", readErr.message);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
    return { patient: data || null, failed: false };
  }
  return { patient: null, failed: true };
}

// ---------- Interactive messages (buttons / lists) via Twilio Content API ----------
// Templates are created once (by friendly name) and then reused. If anything fails the caller falls back to text.
const contentSidCache = new Map<string, string>();

async function ensureContentSid(def: ContentDef): Promise<string | null> {
  const cached = contentSidCache.get(def.friendly_name);
  if (cached) return cached;
  const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const authToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!accountSid || !authToken) return null;
  const headers = { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}` };
  try {
    const list = await fetch("https://content.twilio.com/v1/Content?PageSize=100", { headers });
    if (list.ok) {
      const j = await list.json();
      const hit = (j.contents || []).find((c: any) => c.friendly_name === def.friendly_name);
      if (hit?.sid) { contentSidCache.set(def.friendly_name, hit.sid); return hit.sid; }
    }
    const created = await fetch("https://content.twilio.com/v1/Content", {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(def),
    });
    const cj = await created.json();
    if (!created.ok || !cj.sid) { console.error("[whatsapp-webhook] content create failed:", cj); return null; }
    contentSidCache.set(def.friendly_name, cj.sid);
    return cj.sid;
  } catch (e) {
    console.error("[whatsapp-webhook] ensureContentSid error:", e);
    return null;
  }
}

async function sendInteractive(toPhone: string, def: ContentDef, variables?: Record<string, string>): Promise<string | null> {
  const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const authToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  const fromNumber = Deno.env.get("TWILIO_WHATSAPP_FROM");
  if (!accountSid || !authToken || !fromNumber) return null;
  const contentSid = await ensureContentSid(def);
  if (!contentSid) return null;
  const params = new URLSearchParams({
    To: toPhone.startsWith("whatsapp:") ? toPhone : `whatsapp:${toPhone}`,
    From: fromNumber.startsWith("whatsapp:") ? fromNumber : `whatsapp:${fromNumber}`,
    ContentSid: contentSid,
  });
  if (variables) params.append("ContentVariables", JSON.stringify(variables));
  try {
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const r = await resp.json();
    if (!resp.ok) { console.error("[whatsapp-webhook] interactive send failed:", r); return null; }
    return r.sid || null;
  } catch (e) {
    console.error("[whatsapp-webhook] interactive send error:", e);
    return null;
  }
}

const todayIst = () => istParts(new Date()).ymd;

/** Sends one of the three pickers and logs a readable copy. Returns false if it could not be sent. */
async function sendDayPicker(sb: any, phone: string, patientId: string, kind: "buttons" | "weeks" | { days: { start: string; end: string } }): Promise<boolean> {
  const today = todayIst();
  let def: ContentDef, vars: Record<string, string> | undefined, text: string;
  if (kind === "buttons") {
    def = dayButtonsContent(); text = `${DAY_QUESTION}\n[Today] [Tomorrow] [Specific day]`;
  } else if (kind === "weeks") {
    const rows = weekBlocks(today).map((b) => ({ title: rangeLabel(b.start, b.end), id: weekId(b) }));
    def = listContent("weeks", rows.length, WEEK_QUESTION, "Choose week"); vars = listVariables(rows);
    text = `${WEEK_QUESTION}\n` + rows.map((r) => `- ${r.title}`).join("\n");
  } else {
    const days = daysInBlock(kind.days.start, kind.days.end).filter((d) => d >= today);
    if (!days.length) return false;
    const rows = days.map((d) => ({ title: dayLabel(d), id: dateId(d) }));
    def = listContent("days", rows.length, DAY_LIST_QUESTION, "Choose day"); vars = listVariables(rows);
    text = `${DAY_LIST_QUESTION}\n` + rows.map((r) => `- ${r.title}`).join("\n");
  }
  const sid = await sendInteractive(phone, def, vars);
  await sb.from("whatsapp_conversations").insert(sid
    ? { patient_id: patientId, phone, direction: "outbound", role: "assistant", content: text, message_sid: sid }
    : { patient_id: patientId, phone, direction: "outbound", role: "system", content: `[interactive send failed: ${def.friendly_name}]`, message_sid: null });
  return !!sid;
}

async function sendWhatsAppReply(toPhone: string, body: string, mediaUrl?: string): Promise<string | null> {
  const accountSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const authToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  const fromNumber = Deno.env.get("TWILIO_WHATSAPP_FROM");
  if (!accountSid || !authToken || !fromNumber) {
    console.error("[whatsapp-webhook] Missing Twilio credentials");
    return null;
  }
  const fromFormatted = fromNumber.startsWith("whatsapp:") ? fromNumber : `whatsapp:${fromNumber}`;
  const toFormatted = toPhone.startsWith("whatsapp:") ? toPhone : `whatsapp:${toPhone}`;
  const safeBody = body.length > 1500 ? body.slice(0, 1490) + "…" : body;
  const params = new URLSearchParams({ To: toFormatted, From: fromFormatted, Body: safeBody });
  if (mediaUrl) params.append("MediaUrl", mediaUrl);
  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const auth = btoa(`${accountSid}:${authToken}`);

  const resp = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const result = await resp.json();
  if (!resp.ok) {
    console.error("[whatsapp-webhook] Twilio reply failed:", result);
    return null;
  }
  return result.sid || null;
}

const GREETING_RE = /^(hi+|hey+|hello+|helo+|yo|hola|namaste|namaskar|good\s*(morning|afternoon|evening|night)|gm|ga|ge|gn|start|hii|hiii)[\s!.,?]*$/i;

const CLINIC_CALL_MESSAGE =
  `To modify or cancel your booking, please call us on ${CLINIC_PHONES_TEXT}.\nThe Skin Clinic, Mangalore`;

// Quick-reply buttons from the appointment confirmation template.
//
// Both wordings are listed. The template approved on 14 October 2026 labels its
// buttons CONFIRM / RESCHEDULE / CANCEL; the one before it said "Confirm" /
// "I need to modify" / "I want to cancel". Twilio cannot edit an approved
// template, so every reword is a new one - and a patient who was sent the old
// template yesterday can still tap its buttons today. Dropping a label here
// would not error, it would quietly answer them with the wrong message.
//
// "reschedule" reports as "modify" because that is what the clinic does with
// it: the reply asks them to call, and nothing downstream distinguishes the two.
function detectButtonIntent(text: string): "modify" | "cancel" | "confirm" | null {
  const t = (text || "").toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t === "i need to modify" || t === "need to modify" || t === "modify") return "modify";
  if (t === "reschedule" || t === "i need to reschedule" || t === "want to reschedule") return "modify";
  if (t === "i want to cancel" || t === "want to cancel" || t === "cancel") return "cancel";
  if (t === "confirm" || t === "i confirm" || t === "yes confirm") return "confirm";
  return null;
}

// A customer asking to stop promotional messages.
const OPT_OUT_RE = /^\s*(stop|unsubscribe|opt[\s-]?out|stop (all )?messages?)\s*[.!]*\s*$/i;

// ---------- Background processor ----------
/** The newest Marketing/Utility template sent to this number: from a journey, or from a template test send. */
async function findRecentCampaign(sb: any, phone: string): Promise<{ name: string; sentAt: string; patientId: string | null } | null> {
  const found: { name: string; sentAt: string; patientId: string | null }[] = [];
  const last = phone.replace(/\D/g, "").slice(-10);
  const { data: onNumber } = await sb.from("patients").select("id").eq("phone_last10", last);
  const ids = ((onNumber as any[] | null) ?? []).map((p) => p.id);
  if (ids.length) {
    const { data: sent } = await sb.from("comms_journey_message_log")
      .select("template_id, sent_at, patient_id").in("patient_id", ids).eq("channel", "whatsapp").not("template_id", "is", null)
      .order("sent_at", { ascending: false }).limit(5);
    const rows = (sent as any[] | null) ?? [];
    if (rows.length) {
      const { data: t } = await sb.from("comms_whatsapp_templates").select("id, name, category").eq("id", rows[0].template_id).maybeSingle();
      // Only the newest journey message counts: a later non-campaign message means the offer is old news.
      if (t && isCampaignCategory((t as any).category)) found.push({ name: (t as any).name, sentAt: rows[0].sent_at, patientId: rows[0].patient_id });
    }
  }
  const { data: lastTpl } = await sb.from("whatsapp_conversations").select("template_id, created_at")
    .eq("phone", phone).eq("direction", "outbound").not("template_id", "is", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (lastTpl) {
    const { data: t } = await sb.from("comms_whatsapp_templates").select("name, category").eq("id", (lastTpl as any).template_id).maybeSingle();
    if (t && isCampaignCategory((t as any).category)) found.push({ name: (t as any).name, sentAt: (lastTpl as any).created_at, patientId: null });
  }
  found.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return found[0] ?? null;
}

async function processMessage(opts: { fromRaw: string; userBody: string; messageSid: string; t0: number; buttonText?: string; buttonId?: string }) {
  const { fromRaw, userBody, messageSid, t0, buttonText, buttonId } = opts;
  const sidTag = messageSid || "no-sid";
  const log = (stage: string, extra = "") =>
    console.log(`[whatsapp-webhook] sid=${sidTag} stage=${stage} ms=${(performance.now() - t0).toFixed(0)}${extra ? " " + extra : ""}`);

  try {
    const phone = normalizeIncomingPhone(fromRaw);
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, serviceKey);

    log("start");

    // Run independent calls in parallel: persist inbound, lookup patient, fetch history.
    const [, lookup, historyRes] = await Promise.all([
      sb.from("whatsapp_conversations").insert({
        phone, direction: "inbound", role: "user", content: userBody, message_sid: messageSid,
      }),
      findPatientByPhone(sb, phone),
      sb.from("whatsapp_conversations")
        .select("role, content, created_at, message_sid")
        .eq("phone", phone)
        .in("role", ["user", "assistant"])
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    const foundPatient = lookup.patient;
    const lookupFailed = lookup.failed;
    log("parallel_loaded");
    // On a number shared by a family this is replaced below by the patient who has been verified.
    let patient = foundPatient;

    // STOP / UNSUBSCRIBE works whether or not the AI is on: record it and confirm, nothing else.
    if (OPT_OUT_RE.test(userBody || "") || OPT_OUT_RE.test(buttonText || "")) {
      const digits = phone.replace(/\D/g, "");
      if (digits.length >= 10) {
        const { error: optErr } = await sb.from("comms_whatsapp_opt_outs").upsert(
          { phone_last10: digits.slice(-10), patient_id: patient?.id ?? null, source: "inbound_stop", reason: "Replied STOP on WhatsApp" },
          { onConflict: "phone_last10", ignoreDuplicates: true },
        );
        if (optErr) console.error("[whatsapp-webhook] opt-out save failed:", optErr.message);
      }
      const optReply = "You have been unsubscribed from promotional WhatsApp messages from The Skin Clinic. You may still receive appointment and billing updates. To receive offers again, please contact the clinic.";
      const optSid = await sendWhatsAppReply(phone, optReply);
      await sb.from("whatsapp_conversations").insert({ patient_id: patient?.id ?? null, phone, direction: "outbound", role: "assistant", content: optReply, message_sid: optSid });
      log("done_opt_out");
      return;
    }

    // A reply to a Marketing or Utility template (journeys and template test sends).
    //  - A campaign with known offer facts (see _shared/offer-info.ts): the AI answers offer questions below,
    //    using only those facts, for up to OFFER_CONTEXT_DAYS after the message.
    //  - Any other campaign: the first reply gets one fixed answer pointing to the clinic phones.
    // Appointment buttons (Confirm / Modify / Cancel) are never treated as offer replies.
    let offerInfo: OfferInfo | null = null;
    if (!(detectButtonIntent(buttonText || "") || detectButtonIntent(userBody))) {
      try {
        // A registered patient who writes about the birthday month, an offer, discount or coupon (including
        // "book a consultation for my birthday month") gets the same fixed message, whenever they write it.
        // Ordinary booking messages do not match and go on to the booking flow.
        if (patient && mentionsOffer(userBody)) {
          const oText = marketingReplyText(CLINIC_PHONES_TEXT);
          const oSid = await sendWhatsAppReply(phone, oText);
          await sb.from("whatsapp_conversations").insert({ patient_id: patient.id, phone, direction: "outbound", role: "assistant", content: oText, message_sid: oSid });
          log("done_offer_query");
          return;
        }
        const camp = await findRecentCampaign(sb, phone);
        if (camp) {
          const offer = offerForTemplate(camp.name);
          const aiOn = Deno.env.get("WHATSAPP_AI_BOT_ENABLED") === "true";
          const ageDays = (Date.now() - new Date(camp.sentAt).getTime()) / 86_400_000;
          if (OFFER_ANSWERS_ENABLED && offer && aiOn && patient && ageDays <= OFFER_CONTEXT_DAYS) {
            offerInfo = offer;
          } else {
            const { count } = await sb.from("whatsapp_conversations").select("id", { count: "exact", head: true })
              .eq("phone", phone).eq("direction", "inbound").gt("created_at", camp.sentAt).neq("message_sid", messageSid);
            if (isFirstReplyToMarketing(camp.sentAt, count ?? 0)) {
              const mText = marketingReplyText(CLINIC_PHONES_TEXT);
              const mSid = await sendWhatsAppReply(phone, mText);
              await sb.from("whatsapp_conversations").insert({ patient_id: patient?.id ?? camp.patientId ?? null, phone, direction: "outbound", role: "assistant", content: mText, message_sid: mSid });
              log("done_marketing_reply");
              return;
            }
          }
        }
      } catch (e) {
        console.error("[whatsapp-webhook] marketing check failed:", e instanceof Error ? e.message : e);
      }
    }

    // The bot is switched off unless the secret WHATSAPP_AI_BOT_ENABLED is exactly "true".
    // Off (the default, and how production runs): Confirm keeps its acknowledgement; every
    // other button or free-text message receives only the clinic call instruction.
    // On (set it only on the staging project, to test the AI bot): continue to the AI below.
    if (Deno.env.get("WHATSAPP_AI_BOT_ENABLED") !== "true") {
      const buttonIntent = detectButtonIntent(buttonText || "") || detectButtonIntent(userBody);
      // STOP / UNSUBSCRIBE: record the opt-out so journeys never message this number again.
      const wantsOptOut = OPT_OUT_RE.test(userBody || "") || OPT_OUT_RE.test(buttonText || "");
      if (wantsOptOut) {
        const digits = phone.replace(/\D/g, "");
        if (digits.length >= 10) {
          const { error: optErr } = await sb.from("comms_whatsapp_opt_outs").upsert(
            { phone_last10: digits.slice(-10), patient_id: patient?.id ?? null, source: "inbound_stop", reason: "Replied STOP on WhatsApp" },
            { onConflict: "phone_last10", ignoreDuplicates: true },
          );
          if (optErr) console.error("[whatsapp-webhook] opt-out save failed:", optErr.message);
        }
      }
      const reply = wantsOptOut
        ? "You have been unsubscribed from promotional WhatsApp messages from The Skin Clinic. You may still receive appointment and billing updates. To receive offers again, please contact the clinic."
        : buttonIntent === "confirm"
        ? patient
          ? `Thanks for confirming, ${patient.first_name}! 😊 See you soon.\nThe Skin Clinic, Mangalore`
          : "Thanks for confirming! 😊 See you soon.\nThe Skin Clinic, Mangalore"
        : CLINIC_CALL_MESSAGE;
      const sid = await sendWhatsAppReply(phone, reply);
      await sb.from("whatsapp_conversations").insert({
        patient_id: patient?.id ?? null, phone, direction: "outbound", role: "assistant", content: reply, message_sid: sid,
      });
      if (patient) sb.from("whatsapp_conversations").update({ patient_id: patient.id }).eq("message_sid", messageSid).is("patient_id", null).then(() => {});
      log(buttonIntent === "confirm" ? "done_button_confirm" : "done_fixed_reply");
      return;
    }

    if (!patient && lookupFailed) {
      const retryText = "Sorry, something went wrong on our side just now. Please send your message again in a minute, or call us on " + CLINIC_PHONES_TEXT + ".\nThe Skin Clinic, Mangalore";
      const retrySid = await sendWhatsAppReply(phone, retryText);
      await sb.from("whatsapp_conversations").insert({ phone, direction: "outbound", role: "assistant", content: retryText, message_sid: retrySid });
      log("done_lookup_failed");
      return;
    }

    if (!patient) {
      // A number the clinic does not know: create the profile first (name, phone, email, gender, age).
      const signupHistory = (historyRes?.data || [])
        .filter((m: any) => !(messageSid && m.message_sid === messageSid))
        .slice().reverse()
        .map((m: any) => ({ role: m.role, content: m.content }));
      const reg = await runRegistrationChat(sb, phone, userBody, signupHistory);
      const ts = performance.now();
      const sid = await sendWhatsAppReply(phone, reg.text);
      log("twilio_send", `extra_ms=${(performance.now() - ts).toFixed(0)}`);
      await sb.from("whatsapp_conversations").insert({ patient_id: reg.created?.id ?? null, phone, direction: "outbound", role: "assistant", content: reg.text, message_sid: sid });
      if (reg.created) await sb.from("whatsapp_conversations").update({ patient_id: reg.created.id }).eq("phone", phone).is("patient_id", null);
      log(reg.created ? "done_signup_created" : "done_signup_chat");
      return;
    }

    let patientId = patient.id;
    let patientName = `${patient.first_name} ${patient.last_name}`;

    // Backfill patient_id on the inbound message (best-effort, do not await blocking)
    sb.from("whatsapp_conversations").update({ patient_id: patientId }).eq("message_sid", messageSid).is("patient_id", null).then(() => {});

    // Appointment template quick-reply buttons — skip AI entirely
    const buttonIntent = detectButtonIntent(buttonText || "") || detectButtonIntent(userBody);
    // Confirm gets a fixed thank-you. "I need to modify" and "I want to cancel" (the buttons, or the
    // same words typed) go on to the AI as plain requests, so the bot can really change or cancel.
    let aiUserBody = userBody;
    if (buttonIntent === "modify") aiUserBody = "I want to change the date and time of my appointment.";
    if (buttonIntent === "cancel") aiUserBody = "I want to cancel my appointment.";
    // Day picker taps (Today / Tomorrow / Specific day, then a week, then a day).
    const dayChoice = parseDayChoiceId(buttonId);
    if (dayChoice) {
      const today = todayIst();
      const textFallback = async (msg: string) => {
        const sid = await sendWhatsAppReply(phone, msg);
        await sb.from("whatsapp_conversations").insert({ patient_id: patientId, phone, direction: "outbound", role: "assistant", content: msg, message_sid: sid });
      };
      if (dayChoice.kind === "pick") {
        // "Specific day": ask the patient to type the date. The next message goes through the normal chat.
        await textFallback(TYPE_DATE_QUESTION);
        log("done_day_pick"); return;
      }
      if (dayChoice.kind === "week") {
        if (!(await sendDayPicker(sb, phone, patientId, { days: { start: dayChoice.start, end: dayChoice.end } }))) await textFallback("Please type the date you would like, for example 15 December.");
        log("done_day_week"); return;
      }
      if (dayChoice.kind === "today") aiUserBody = `I would like to come today (${longDayLabel(today)}, ${today}).`;
      else if (dayChoice.kind === "tomorrow") { const t = addDays(today, 1); aiUserBody = `I would like to come tomorrow (${longDayLabel(t)}, ${t}).`; }
      else if (dayChoice.kind === "date") {
        if (!pickableDay(dayChoice.ymd, today)) { await textFallback("Sorry, that day cannot be booked (we are closed on Sundays, and bookings open for the next 30 days). Please choose another day."); log("done_day_invalid"); return; }
        aiUserBody = `I would like to come on ${longDayLabel(dayChoice.ymd)} (${dayChoice.ymd}).`;
      }
    }
    if (buttonIntent === "confirm") {
      // The patient agrees to the time the clinic sent: the next upcoming "Bot Reserved" appointment
      // becomes Confirmed. Appointments the clinic already confirmed are left as they are.
      const { data: toConfirm, error: findErr } = await sb.from("appointments")
        .select("id")
        .eq("patient_id", patientId)
        .eq("status", BOT_BOOKED_STATUS)
        .gt("start_time", new Date().toISOString())
        .order("start_time", { ascending: true })
        .limit(1);
      if (findErr) console.error("[whatsapp-webhook] confirm lookup failed:", findErr.message);
      if (toConfirm?.[0]) {
        const { error: confErr } = await sb.from("appointments").update({ status: "Confirmed" }).eq("id", toConfirm[0].id);
        if (confErr) console.error("[whatsapp-webhook] confirm update failed:", confErr.message);
      }
      const reply = `Thanks for confirming, ${patient.first_name}! 😊 See you soon.\nThe Skin Clinic, Mangalore`;
      const ts = performance.now();
      const sid = await sendWhatsAppReply(phone, reply);
      log("twilio_send", `extra_ms=${(performance.now() - ts).toFixed(0)}`);
      await sb.from("whatsapp_conversations").insert({
        patient_id: patientId, phone, direction: "outbound", role: "assistant", content: reply, message_sid: sid,
      });
      log(`done_button_${buttonIntent}`);
      return;
    }

    // ---- Who is this? ----
    // Currently OFF: a registered number simply works. Set the secret WHATSAPP_VERIFY_SHARED_NUMBERS
    // to "true" to make numbers shared by several patients prove who is writing first.
    // A number can carry several patients (a family). Before the bot reads out anyone's
    // appointments, or cancels anything, it must know WHICH patient it is talking to:
    // ask for name + date of birth, and remember the answer for an hour.
    let historySince: string | null = null;
    {
      const last10 = phone.replace(/\D/g, "").slice(-10);
      const { data: onNumber } = await sb
        .from("patients")
        .select("id, first_name, last_name, date_of_birth, phone, gender, skin_type, skin_concerns, allergies, current_medications, medical_history")
        .eq("phone_last10", last10);
      const people: any[] = (onNumber as any[] | null) ?? [];
      if (Deno.env.get("WHATSAPP_VERIFY_SHARED_NUMBERS") === "true" && people.length > 1) {
        const reply = async (text: string, patientIdForRow: string | null = null) => {
          const sid = await sendWhatsAppReply(phone, text);
          await sb.from("whatsapp_conversations").insert({ patient_id: patientIdForRow, phone, direction: "outbound", role: "assistant", content: text, message_sid: sid });
        };
        const now = new Date();
        const { data: row } = await sb.from("whatsapp_verified_identity").select("*").eq("phone_last10", last10).maybeSingle();
        const save = (fields: Record<string, unknown>) =>
          sb.from("whatsapp_verified_identity").upsert({ phone_last10: last10, ...fields, updated_at: now.toISOString() }, { onConflict: "phone_last10" });

        if (row?.locked_until && new Date(row.locked_until) > now) {
          await reply(`For your safety I can't continue on WhatsApp right now. Please call us on ${CLINIC_PHONES_TEXT}.\nThe Skin Clinic, Mangalore`);
          log("done_identity_locked");
          return;
        }

        const verified = row?.patient_id && sessionIsFresh(row.last_seen_at, now)
          ? people.find((c) => c.id === row.patient_id)
          : undefined;

        if (verified && wantsToSwitchPatient(userBody)) {
          await save({ patient_id: null, verified_at: null, last_seen_at: now.toISOString(), failed_attempts: 0, locked_until: null });
          await reply("Sure. Please reply with the patient's full name and date of birth, for example:\nPriya Sharma 25/03/1990");
          log("done_identity_switch");
          return;
        }

        if (verified) {
          await save({ patient_id: verified.id, verified_at: row.verified_at, last_seen_at: now.toISOString(), failed_attempts: 0, locked_until: null });
          patient = verified;
          historySince = row.verified_at ?? null;
        } else {
          const askText = `Hi! 👋 This WhatsApp number is registered for more than one patient, so I need to check who I'm talking to before I share any details.\n\nPlease reply with the patient's full name and date of birth, for example:\nPriya Sharma 25/03/1990\n\nOr call us on ${CLINIC_PHONES_TEXT}.`;
          const m = matchCandidate(userBody, people);
          if (m.status === "matched") {
            const who = people.find((c) => c.id === m.id);
            await save({ patient_id: m.id, verified_at: now.toISOString(), last_seen_at: now.toISOString(), failed_attempts: 0, locked_until: null });
            await reply(`Thank you, ${who.first_name}. ✅ How can I help you today?\n(To talk about someone else, send "switch patient".)`, m.id);
            log("done_identity_verified");
            return;
          }
          if (m.status === "no_date" && !parseDateOfBirth(userBody)) {
            // Not an attempt yet - just explain what is needed.
            await reply(askText);
            log("done_identity_asked");
            return;
          }
          if (m.status === "cannot_verify" || m.status === "ambiguous") {
            await reply(`I can't confirm this profile on WhatsApp. Please call us on ${CLINIC_PHONES_TEXT} and we'll help.\nThe Skin Clinic, Mangalore`);
            log(`done_identity_${m.status}`);
            return;
          }
          // A date was given but it did not fit anyone: count it.
          const failed = (row?.failed_attempts ?? 0) + 1;
          if (failed >= MAX_FAILED_ATTEMPTS) {
            await save({ patient_id: null, verified_at: null, last_seen_at: now.toISOString(), failed_attempts: 0, locked_until: new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() });
            await reply(`I couldn't match those details. For your safety I can't continue on WhatsApp. Please call us on ${CLINIC_PHONES_TEXT}.\nThe Skin Clinic, Mangalore`);
            log("done_identity_locked_now");
          } else {
            await save({ patient_id: null, verified_at: null, last_seen_at: now.toISOString(), failed_attempts: failed, locked_until: null });
            await reply(`I couldn't match those details. Please check the name and date of birth and try again (${MAX_FAILED_ATTEMPTS - failed} ${MAX_FAILED_ATTEMPTS - failed === 1 ? "try" : "tries"} left).\nExample: Priya Sharma 25/03/1990`);
            log("done_identity_failed");
          }
          return;
        }
      }
    }

    // From here on everything is about the verified patient (or the only patient on the number).
    if (patient.id !== patientId) {
      patientId = patient.id;
      patientName = `${patient.first_name} ${patient.last_name}`;
      // The inbound message was first filed under the guessed patient; file it under the right one.
      sb.from("whatsapp_conversations").update({ patient_id: patientId }).eq("message_sid", messageSid).then(() => {});
    }

    // Greeting fast-path — skip AI entirely
    if (GREETING_RE.test(userBody)) {
      const reply = greetingReply(patient.first_name);
      const ts = performance.now();
      const sid = await sendWhatsAppReply(phone, reply);
      log("twilio_send", `extra_ms=${(performance.now() - ts).toFixed(0)}`);
      await sb.from("whatsapp_conversations").insert({
        patient_id: patientId, phone, direction: "outbound", role: "assistant", content: reply, message_sid: sid,
      });
      log("done_greeting_fastpath");
      return;
    }

    // On a shared number only what was said since this patient was verified is shown to the AI,
    // so one family member's earlier chat is never read out to another.
    const historyMessages = (historyRes?.data || [])
      // The message being answered is added again below; it may already be in the history (saved in parallel).
      .filter((m: any) => !(messageSid && m.message_sid === messageSid))
      .filter((m: any) => !historySince || (m.created_at && m.created_at >= historySince))
      .slice()
      .reverse()
      .map((m: any) => ({ role: m.role, content: m.content }));

    // Upcoming appointments context so vague requests like "change my appointment" work
    let upcomingContext = "None";
    try {
      const { data: upcoming } = await sb
        .from("appointments")
        .select("id, service, start_time, status, staff:staff!appointments_staff_id_fkey(first_name, last_name)")
        .eq("patient_id", patientId)
        .gte("start_time", new Date().toISOString())
        .neq("status", "Cancelled")
        .order("start_time", { ascending: true })
        .limit(10);
      const upcomingRows: any[] = (upcoming as any[] | null) ?? [];
      if (upcomingRows.length > 0) {
        upcomingContext = upcomingRows
          .map((a: any) => {
            const d = new Date(a.start_time);
            const when = d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
            return `- ${when} — ${a.staff ? doctorLabel(a.staff) : "doctor not assigned"} — ${a.service || "Consultation"} (status: ${statusForPatient(a.status)}, id: ${a.id})`;
          })
          .join("\n");
      }
    } catch (e) {
      console.error("[whatsapp-webhook] upcoming fetch failed", e);
    }

    const today = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const systemPrompt = `You are the WhatsApp assistant of The Skin Clinic, a dermatology clinic in Mangalore. Never use any other name for yourself; if asked who you are, say you are The Skin Clinic's assistant. You are chatting with ${patientName} via WhatsApp. Today is ${today}.

PATIENT PROFILE:
- Name: ${patientName}
- Gender: ${patient.gender || "Not specified"}
- Skin Type: ${patient.skin_type || "Not assessed"}
- Skin Concerns: ${patient.skin_concerns || "None noted"}
- Allergies: ${patient.allergies || "None"}
- Current Medications: ${patient.current_medications || "None"}

UPCOMING APPOINTMENTS:
${upcomingContext}

${clinicInfoPrompt()}

${offerInfo ? offerPrompt(offerInfo, patient?.date_of_birth, todayIst(), CLINIC_PHONES_TEXT) : ""}

You can help patients:
- Book, cancel, or reschedule appointments
- View their last 5 past visits

BOOKING AN APPOINTMENT
- READ THE WHOLE CHAT, not only the last message. Patients give the details in pieces or all at once, in any order and in very short form. Combine everything said so far and never ask again for something they already told you. Examples: earlier "need an appointment for today" then "Vindya 5.30pm" means Dr. Vindhya Pai, today, 5:30 PM. "Punya tomorrow 4pm acne" gives the doctor, day, time and concern in one go. "Ashwini 11.30" gives doctor and time (the day is today unless an earlier message said otherwise). "9th at 2:15pm pigmentation Vindya" gives all four. Match doctor names loosely (Vindya, Dr Vindya, Pai, Punya, Ashwini). Ask ONLY for what is still missing.
- From the patient's message, pick out the day, the time, the doctor and the main concern. Ask ONLY for what is missing, one short question at a time. Work out dates from today's date (for example "4th Dec", "tomorrow", "Monday") and send them to the tools as YYYY-MM-DD and HH:MM (24 hour). "afternoon 3" or a bare "3" means 3 PM; "morning 10" means 10 AM.
- Call list_doctors to get doctor ids. The clinic has exactly these doctors, in this order: Dr. Vindhya Pai, Dr. Punya Suvarna and Dr. Ashwini Ashokan. Always list them in that order and always use their full names. Use the names list_doctors returns and never invent a doctor. When you ask which doctor they would like, offer exactly these four choices as a numbered list:
1. Dr. Vindhya Pai
2. Dr. Punya Suvarna
3. Dr. Ashwini Ashokan
4. Any doctor (not sure, you choose for me)
They may answer with a number or a name. If they choose 4, or say any doctor, anyone, no preference, you choose or not sure, use doctor_id "any" with find_free_slots, check_doctor_availability and book_appointment.
- If they gave an exact time but no doctor: call check_doctor_availability for each doctor at that time and offer the doctors who are free (if only one is free, just propose that one).
- ASK FOR THE DAY WITH BUTTONS. When you know the doctor (or are about to ask which doctor) and the patient has NOT said which day, first ask for the doctor if needed, then call ask_which_day and write nothing else; it sends the buttons [Today] [Tomorrow] [Specific day]. If they tap Specific day they are asked to type the date as DD/MM/YYYY; read that typed date day first (15/12/2026 is 15 December), check it is a real date, not a Sunday and within the next 30 days, and carry on. The patient's tap arrives as a message like "I would like to come on Friday, 11 December (2026-12-11)": use that date. If they type a date instead, accept it. If ask_which_day returns sent:false, ask "Which *day* would you like?" in text. Bookings are possible from today up to 30 days ahead; beyond that ask them to call the clinic.
- ASK FOR THE TIME FIRST. Once you know the day and the doctor but not the time, ask "What *time* would you like?" (they may also answer morning, afternoon or evening). Do NOT list times yet. If the message is unclear (for example only "tomorrow afternoon", or only a day), ask which doctor they would like and show the four choices above, then ask for the time.
- If they give a time and it is free, go ahead and book it (after the concern and confirmation below).
- If the patient answers with a part of the day ("morning", "afternoon", "evening", "forenoon", "after lunch", "evening time"), that is a request to see the free times: IMMEDIATELY call find_free_slots with the doctor and date you already have and part_of_day set to what they said, then show ALL the free times in that part, one per line, and ask which one they want. Never answer such a message with a general "how can I help" reply. If you offered to show the other parts of the day and they say yes, call find_free_slots for those parts (the doctor and date are in the chat) and show the times. Pass the doctor's id from list_doctors as doctor_id. If they give an exact time instead, use that and carry on as normal.
- If they ask what times are free, call find_free_slots. If they have not said a part of the day, ask "Morning, afternoon or evening?" first (morning is before 12:00 PM, afternoon 12:00 PM to 3:59 PM, evening 4:00 PM onwards), then show that part one time per line.
- If the time is not available (already booked, the doctor is off, in the past, or a Sunday): say "Sorry, Dr. <name> is not available at <time>." Then show ONLY the times in free_times_in_requested_part (the morning, afternoon or evening they asked for), one time per line, with the part named, for example "Here are the other *Morning* times with Dr. Ashwini Ashokan:". If other_parts_with_free_slots is not empty, add one short line such as "We also have slots in the *Afternoon* and *Evening*. Would you like to see them?" and show those times only if they say yes (call find_free_slots with part_of_day). If free_times_in_requested_part is empty, say there is nothing left in the <part> and offer the other parts that have room. Morning is before 12:00 PM, afternoon is 12:00 PM to 3:59 PM, evening is 4:00 PM onwards. Then ask which one they would like. If the reason is the doctor's hours, also mention their hours and any other doctors who are free at that time. If the clinic is closed that day, offer the next open day.
- ANY DOCTOR: when check_doctor_availability returns available true with doctor_name for "any", say "Dr. <doctor_name> is free at that time." and use that doctor in the confirmation below; book with the doctor_id from the result. If nobody is free and the result has nearest_free_time, say "Sorry, none of our doctors is free at <time> on <day>." then "The nearest time is *<nearest time>* with *<doctor_name>*. Would you like me to book that? Or reply with another time." If they say yes, go to the confirmation for that doctor and time. If they say no, show free_times_in_requested_part (all doctors, each time once) one per line and mention other_parts_with_free_slots. If the result has next_day_with_free_times instead (nothing is free that day), say none of our doctors has a free time that day and ask whether to check <that day's label>. If the clinic is closed that day, offer the next open day.
- If a SPECIFIC doctor's time is taken (or the doctor does not work then) and the result has other_doctor_offer, add one line after the sorry line: "Dr. <doctor_name> is free at that time. Would you like to book with Dr. <doctor_name> instead?" when same_time is true, or "Dr. <doctor_name> is free at <time>. Would you like that instead?" when it is false. Then show the requested doctor's other times as described above, and end with one question: "Which would you like?". Do not do this when changing an existing appointment (the doctor cannot be changed there): ignore other_doctor_offer in that case.
- If the time is outside our hours (for example 9:00 AM), do not list times. Say we are open from 10:00 AM to 7:15 PM and ask what time within those hours suits them.
- Before booking, if you do not know the main concern, ask for it: "What is the main concern you would like to see the doctor about?" (for example Acne, Hair fall, Pigmentation, Skin allergy / rash, or their own words; they may skip it). Pass what they say as concern. Do not diagnose.
- Then confirm using EXACTLY this layout, one detail per line, with a blank line before the question (do not write it as a sentence, and do not mention the service):
Please confirm your appointment:
Doctor: *Dr. Vindhya Pai*
Date: *Monday, 7 December*
Time: *11:00 AM*
Concern: *Acne*

Shall I book it?
Leave the Concern line out if they skipped it. Only after a yes, call book_appointment. If it says the time is no longer available, apologise and show the free times it returns for the same part of the day, one per line, and mention the other parts that have room.
- Do not mention how long the appointment is.
- Make the key details bold so they are easy to see: the doctor, the date, the time and the concern when you confirm or show them, and the key word in the question you ask, for example "Which *day* would you like?" or "Which *doctor* would you like to see?". WhatsApp bold is ONE asterisk directly before and ONE directly after the words, with no space inside: *Friday, 4 December*. Never use two asterisks, never put a space inside, never start a line with an asterisk, and never bold anything else.
- After book_appointment succeeds, the request is only SAVED. The clinic team checks it and then confirms it on WhatsApp themselves. Reply with ONE short message and nothing else, for example: "Thank you, <first name>. Please wait, I will check with the clinic and get back to you." Do not say it is reserved, booked or confirmed, and do not repeat the details.

CHANGING OR CANCELLING AN APPOINTMENT
- First find the appointment: if the patient has exactly one upcoming appointment, say which one you mean (doctor, date, time); if several, list them and ask which.
- Only the DATE and TIME can be changed here, never the doctor or anything else. If they ask to change the doctor or something else, say that is done by the clinic team and give the phone numbers.
- Start by asking when they would like to move it: "When would you like to move it to? Please tell me the *date* and *time*." They reply with a date and time. If they give only one of the two, ask for the other.
- Check the new time with the tools (check_doctor_availability for the appointment's own doctor). If it is free, go on to confirm.
- If that time is already taken, say "Sorry, that time is already booked with Dr. <name>." Then show ONLY the times in free_times_in_requested_part (the morning, afternoon or evening they asked for), one time per line, with the part named, for example "Here are the other *Morning* times with Dr. Ashwini Ashokan:". If other_parts_with_free_slots is not empty, add one short line such as "We also have slots in the *Afternoon* and *Evening*. Would you like to see them?" and show those times only if they say yes (call find_free_slots with part_of_day). If free_times_in_requested_part is empty, say there is nothing left in the <part> and offer the other parts that have room. Morning is before 12:00 PM, afternoon is 12:00 PM to 3:59 PM, evening is 4:00 PM onwards. Then ask which one they would like. For other reasons (the doctor is off, a time in the past, a Sunday) say "Sorry, Dr. <name> is not available at <time>." and list the free times the same way (by part of the day). If the time is outside our hours, say we are open from 10:00 AM to 7:15 PM and ask for another time.
- Confirm using EXACTLY this layout, one detail per line, with a blank line before the question:
Please confirm the change:
Doctor: *Dr. Vindhya Pai*
Current: Monday, 7 December, 11:00 AM
New: *Tuesday, 8 December, 3:00 PM*

Shall I change it? Only after a yes call reschedule_appointment.
- To cancel, ask "Shall I cancel it?" and only after a clear yes call cancel_appointment. Never cancel or change on a vague message.
- Appointments that are already cancelled, completed, checked in, or in the past cannot be changed: say so and give the clinic phone numbers.
- After cancel_appointment succeeds, say clearly that the appointment is CANCELLED (a cancellation is immediate, so do NOT ask them to wait), then offer to book a new one.
- After reschedule_appointment succeeds, the new time is only SAVED for the clinic to check. Reply with ONE short message, for example: "Thank you, <first name>. Please wait, I will check with the clinic and get back to you." Do not say it is changed or confirmed.

INTENT HANDLING — work out what the patient means, even from short, vague, or mixed-language (Hinglish / Kannada-English) messages, and respond to that intent:
- Reschedule / cancel / book: if they have exactly one upcoming appointment, assume they mean that one (state which one you mean). If several, list them and ask which.
- Past visits / appointment history: use list_past_appointments and show it as a short numbered list (date, time, service, doctor). Only the last 5 past visits are available; say so if they ask for more, and offer the clinic phone numbers. Never show notes, prices or payments.
- Clinic timings, address, directions, phone, email: answer from CLINIC INFORMATION above (include the Google Maps link for address/directions) and offer to book.
- Prices, services, treatments, packages: give general guidance and suggest a consultation for an accurate quote.
- Orders, shop, delivery: the clinic does not take orders on WhatsApp. Say so politely and give the clinic phone numbers.
- Invoices ("send invoice", "my bill", option 2 of the menu when they mean invoice): call list_my_invoices and show EVERY one as a numbered list with only the date and service, for example "1. 12 Nov 2026 - Facial". Then ask which one they mean. When they answer with a number or a date, call send_invoice_pdf with that invoice's n (work out n from the list) and reply with one short line that it has been sent. If there are none, say there is no invoice on record yet and give the clinic phone numbers. Never write amounts or invoice numbers yourself.
- Prescriptions: if they ask for their prescriptions, call list_my_prescriptions and show EVERY one as a numbered list with ONLY the date (for example "1. 12 Nov 2026"). Do not show appointment numbers or any other code to the patient. Then ask which one they want sent. If they name one (by its number in your list or by its date) or say "latest", call send_prescription_pdf with that prescription's appointment_no from the tool result straight away - no further confirmation - and then tell them the PDF has been sent. If two prescriptions share a date, list both and ask them to choose by the list number. Never describe or read out the medicines in the chat. If none exist, say so and give the clinic phone numbers.
- Reports and other records: explain that clinic staff will share them and offer to pass on the request.
- Complaints, feedback, or "I want to talk to someone": apologise briefly, thank them, and offer to connect them with the clinic team on ${CLINIC_PHONES_TEXT}.
- Small talk / thanks: reply briefly and warmly, then offer a next step.
- Anything unrelated to the clinic (general knowledge, maths, sport, news, etc.): do not answer it. Politely say you can only help with the clinic and offer the three things you can help with.
- Genuinely unclear: ask ONE short clarifying question — never reply "I don't understand".

${medicalRules(CLINIC_PHONES_TEXT)}

${internalRules(CLINIC_PHONES_TEXT)}

GUIDELINES:
1. Be warm and concise — this is WhatsApp, keep replies short (under 800 chars when possible).
2. Use the patient's first name. Use plain text (no markdown headings, bullets or links syntax). The only formatting allowed is WhatsApp bold with single asterisks, as described under BOOKING AN APPOINTMENT.
3. Health questions: follow the MEDICAL QUESTIONS rules above exactly — general information only, never a diagnosis or a medicine, and offer a consultation.
4. Always confirm before calling book_appointment, cancel_appointment, reschedule_appointment.
5. Use numbered lists when showing options. Don't show raw UUIDs to the patient.
6. For appointments follow BOOKING AN APPOINTMENT below.
7. Do not offer to place or track orders.
8. Always end with a clear next step or question so the conversation can continue.
8b. NUMBERS AS CHOICES: whenever your last message offered numbered options (the greeting menu, a list of appointments, doctors, dates or times), a reply that is just a number (for example "1", "2.", "option 2") means the option with that number from YOUR LAST MESSAGE. Act on it straight away; never ask them to type the words. In the greeting menu, 1 = their appointments (view, book, change or cancel: ask what they want), 2 = invoice and prescriptions, 3 = clinic address, timings and contact details.
8c. DATES AND TIMES: understand every way of writing them: "5/12/2026", "05-12-26", "5.12", "5 dec", "Dec 5th", "5th December", "tomorrow", "next Monday", "3pm", "3 pm", "15:00", "1500", "3.30", "half past 3". Numeric dates are ALWAYS day first (India): 05/12/2026 is 5 December 2026, never 12 May. If the year is missing use the next such date from today. If a date or time is really ambiguous, ask one short question. Send dates to the tools as YYYY-MM-DD and times as HH:MM (24 hour).
8a. A new booking, or a changed appointment, is only a REQUEST until the clinic team confirms it. Tell the patient to wait while you check with the clinic. Never say it is confirmed or booked.
9. If a request is outside what you can do, say so plainly and give the clinic numbers ${CLINIC_PHONES_TEXT}.`;

    const aiMessages: any[] = [{ role: "system", content: systemPrompt }, ...historyMessages, { role: "user", content: aiUserBody }];

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("[whatsapp-webhook] LOVABLE_API_KEY not configured");
      const fallback = "Sorry, I'm having trouble right now. Please try again shortly.";
      const sid = await sendWhatsAppReply(phone, fallback);
      await sb.from("whatsapp_conversations").insert({ patient_id: patientId, phone, direction: "outbound", role: "assistant", content: fallback, message_sid: sid });
      return;
    }

    const MAX_TOOL_ROUNDS = 4;
    let round = 0;
    let assistantText = "";
    let retriedEmpty = false;
    let dayAsked = false;

    while (round < MAX_TOOL_ROUNDS) {
      round++;
      const isLastRound = round === MAX_TOOL_ROUNDS;
      const aiStart = performance.now();

      const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: aiMessages,
          tools: isLastRound ? undefined : tools,
          stream: false,
        }),
      });

      log(`ai_round_${round}`, `dur_ms=${(performance.now() - aiStart).toFixed(0)} status=${aiResp.status}`);

      if (!aiResp.ok) {
        const errTxt = await aiResp.text();
        console.error("[whatsapp-webhook] AI gateway error:", aiResp.status, errTxt);
        if (aiResp.status === 429) assistantText = "I'm a bit busy right now — please send your message again in a moment.";
        else if (aiResp.status === 402) assistantText = "Our AI assistant is temporarily unavailable. Please try again later or contact the clinic directly.";
        else assistantText = "Sorry, I'm having trouble understanding that. Could you rephrase?";
        break;
      }

      const result = await aiResp.json();
      const choice = result.choices?.[0];
      const assistantMessage = choice?.message;
      if (!assistantMessage) {
        assistantText = "Sorry, I didn't catch that. Could you try again?";
        break;
      }

      if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
        aiMessages.push(assistantMessage);
        // Execute tool calls in parallel
        const toolResults = await Promise.all(
          assistantMessage.tool_calls.map(async (toolCall: any) => {
            const fnName = toolCall.function.name;
            let fnArgs: any = {};
            try { fnArgs = JSON.parse(toolCall.function.arguments || "{}"); } catch { /* empty */ }
            console.log(`[whatsapp-webhook] sid=${sidTag} tool=${fnName}`);
            const toolResult = await executeTool(sb, fnName, fnArgs, patientId, patientName, { phone, sendMedia: (url, caption) => sendWhatsAppReply(phone, caption, url), askDay: async () => { const ok = await sendDayPicker(sb, phone, patientId, "buttons"); if (ok) dayAsked = true; return ok; } });
            return { tool_call_id: toolCall.id, content: toolResult };
          })
        );
        for (const tr of toolResults) {
          aiMessages.push({ role: "tool", tool_call_id: tr.tool_call_id, content: tr.content });
        }
        // The day buttons are the whole reply: do not let the AI add more text under them.
        if (dayAsked) { log("done_day_buttons"); return; }
        continue;
      }

      assistantText = (assistantMessage.content || "").trim();
      if (!assistantText && !retriedEmpty && !isLastRound) {
        // The AI sometimes returns nothing at all. Ask it once more instead of sending a vague reply.
        retriedEmpty = true;
        aiMessages.push({ role: "system", content: "Reply to the patient's last message now. If they chose a part of the day (morning, afternoon or evening), call find_free_slots for the doctor and date you already have and show the times." });
        continue;
      }
      if (!assistantText) assistantText = "I'm here to help. What would you like to do?";
      break;
    }

    if (!assistantText) assistantText = "I'm here to help. What would you like to do?";

    const ts = performance.now();
    // A long list (every prescription, for instance) goes out as several messages rather than being cut at 1,500 characters.
    let replySid: string | null = null;
    // Keep proper WhatsApp bold (*like this*) and remove any stray or doubled asterisks.
    assistantText = cleanWhatsAppText(assistantText);
    for (const part of splitForWhatsApp(assistantText)) replySid = await sendWhatsAppReply(phone, part);
    log("twilio_send", `extra_ms=${(performance.now() - ts).toFixed(0)}`);

    await sb.from("whatsapp_conversations").insert({
      patient_id: patientId, phone, direction: "outbound", role: "assistant",
      content: assistantText, message_sid: replySid,
    });
    log("done");
  } catch (error) {
    console.error("[whatsapp-webhook] processMessage error:", error);
  }
}

// ---------- Main handler ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const t0 = performance.now();

  try {
    const contentType = req.headers.get("content-type") || "";
    let payload: Record<string, string> = {};
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      form.forEach((v, k) => { payload[k] = String(v); });
    } else if (contentType.includes("application/json")) {
      payload = await req.json();
    }

    const fromRaw = payload.From || "";
    const userBody = (payload.Body || "").trim();
    const messageSid = payload.MessageSid || payload.SmsMessageSid || "";
    const buttonText = (payload.ButtonText || payload.ButtonPayload || payload.ListId || payload.ListTitle || "").trim();
    const buttonId = (payload.ButtonPayload || payload.ListId || "").trim();

    console.log(`[whatsapp-webhook] inbound sid=${messageSid} from=${fromRaw} body="${userBody}" button="${buttonText}" parse_ms=${(performance.now() - t0).toFixed(0)}`);

    if (fromRaw && (userBody || buttonText)) {
      const effectiveBody = userBody || buttonText;
      // Schedule heavy work in background — does NOT block the TwiML response.
      // @ts-ignore - EdgeRuntime is provided by Supabase Edge Runtime
      if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) {
        // @ts-ignore
        EdgeRuntime.waitUntil(processMessage({ fromRaw, userBody: effectiveBody, messageSid, t0, buttonText, buttonId }));
      } else {
        // Fallback: fire-and-forget (best-effort if waitUntil isn't available)
        processMessage({ fromRaw, userBody: effectiveBody, messageSid, t0, buttonText, buttonId }).catch((e) =>
          console.error("[whatsapp-webhook] bg error:", e),
        );
      }
    }

    console.log(`[whatsapp-webhook] ack sid=${messageSid} ms=${(performance.now() - t0).toFixed(0)}`);
    return twimlResponse();
  } catch (error) {
    console.error("[whatsapp-webhook] handler error:", error);
    return twimlResponse();
  }
});
