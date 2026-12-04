import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { appointmentNo, pickPrescription, shortNumFromUuid, splitForWhatsApp } from "../../supabase/functions/_shared/prescription-ids";

const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
const caseBody = (name: string) => {
  const start = src.indexOf(`case "${name}": {`);
  return src.slice(start, src.indexOf("\n    }\n", start));
};

const list = [
  { id: "3f9a21bc-1111-4111-8111-111111111111", appointment_id: "0000007b-aaaa-4aaa-8aaa-aaaaaaaaaaaa", procedure_date: "2026-11-20" },
  { id: "a0b1c2d3-2222-4222-8222-222222222222", appointment_id: null, procedure_date: "2026-10-02" },
  { id: "5c5c5c5c-3333-4333-8333-333333333333", appointment_id: "0000009c-bbbb-4bbb-8bbb-bbbbbbbbbbbb", procedure_date: "2026-09-01" },
];

describe("appointment numbers", () => {
  it("is the number printed on the prescription: A- and four digits from the appointment id", () => {
    // 0x0000007b = 123
    expect(appointmentNo(list[0])).toBe("A-0123");
  });
  it("falls back to the visit's own id when the visit has no appointment", () => {
    // 0xa0b1c2d3 mod 10000 = 4307
    expect(appointmentNo(list[1])).toBe("A-4307");
  });
  it("is worked out exactly as the prescription document works it out", () => {
    const pdf = readFileSync("supabase/functions/generate-prescription-pdf/index.ts", "utf8");
    expect(pdf).toContain("const hex = uuid.replace(/-/g, \"\").slice(0, 8) || \"0\";");
    expect(pdf).toContain("const number = Number.parseInt(hex, 16) % Math.pow(10, digits);");
    expect(pdf).toContain("`A-${shortNumFromUuid(procedure.appointment_id || procedure.id, 4)}`");
    expect(shortNumFromUuid("0000007b-0000-0000-0000-000000000000", 4)).toBe("0123");
  });
  it("finds a prescription by its number however it is typed", () => {
    for (const ref of ["A-4307", "a4307", "#4307", "4307", "A 4307"]) {
      expect(pickPrescription(list, ref)?.id, ref).toBe(list[1].id);
    }
    expect(pickPrescription(list, "123")?.id).toBe(list[0].id); // leading zero left off
  });
  it("'latest' is the newest one", () => {
    expect(pickPrescription(list, "latest")?.id).toBe(list[0].id);
    expect(pickPrescription(list, "Last")?.id).toBe(list[0].id);
  });
  it("does not guess when a number is not in the list, or two prescriptions share it", () => {
    expect(pickPrescription(list, "A-9999")).toBeNull();
    expect(pickPrescription(list, "")).toBeNull();
    expect(pickPrescription(list, "hello")).toBeNull();
    expect(pickPrescription(list, "12345")).toBeNull();
    expect(pickPrescription([], "latest")).toBeNull();
    const twin = { id: "ffffffff-4444-4444-8444-444444444444", appointment_id: "0000007b-cccc-4ccc-8ccc-cccccccccccc", procedure_date: "2026-08-01" };
    expect(pickPrescription([...list, twin], "A-0123")).toBeNull(); // fits two
  });
});

describe("long replies", () => {
  it("leaves a short reply alone", () => {
    expect(splitForWhatsApp("hello")).toEqual(["hello"]);
  });
  it("splits a long list at line breaks and loses nothing", () => {
    const lines = Array.from({ length: 80 }, (_, i) => `${i + 1}. 12 Nov 2026 - Appointment No A-0123`);
    const text = lines.join("\n");
    const parts = splitForWhatsApp(text, 400);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(400);
    expect(parts.join("\n")).toBe(text);
  });
  it("cuts one enormous line rather than dropping it", () => {
    const parts = splitForWhatsApp("x".repeat(3000), 1400);
    expect(parts.join("").length).toBe(3000);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(1400);
  });
});

describe("the bot's prescription tools", () => {
  it("are offered to the AI", () => {
    expect(src).toContain('name: "list_my_prescriptions"');
    expect(src).toContain('name: "send_prescription_pdf"');
  });
  it("only ever look inside the signed-in patient's own prescriptions", () => {
    expect(src).toContain('.eq("patient_id", patientId)');
    expect(caseBody("send_prescription_pdf")).toContain("patientPrescriptionList(sb, patientId)");
    expect(caseBody("list_my_prescriptions")).toContain("patientPrescriptionList(sb, patientId)");
  });
  it("makes the PDF with the existing function, unchanged, in download mode", () => {
    const send = caseBody("send_prescription_pdf");
    expect(send).toContain('sb.functions.invoke("generate-prescription-pdf"');
    expect(send).toContain('mode: "download"');
  });
  it("sends through an expiring link under an unguessable name", () => {
    const send = caseBody("send_prescription_pdf");
    expect(send).toContain("crypto.randomUUID()");
    expect(send).toContain("createSignedUrl(path, 3600)");
    expect(send).toContain("ctx.sendMedia(");
  });
  it("attaches the file to the WhatsApp message", () => {
    expect(src).toContain('params.append("MediaUrl", mediaUrl)');
  });
  it("tells the AI to list every prescription, and to send one without asking again", () => {
    expect(src).toContain("show EVERY one");
    expect(src).toContain("ONLY the date");
    expect(src).toContain("Do not show appointment numbers or any other code to the patient");
    expect(src).toContain("no further confirmation");
    expect(src).toContain("Never describe or read out the medicines");
  });
  it("sends a long reply as several messages", () => {
    expect(src).toContain("splitForWhatsApp(assistantText)");
  });
  it("did not touch the prescription document function", () => {
    const pdf = readFileSync("supabase/functions/generate-prescription-pdf/index.ts", "utf8");
    expect(pdf).toContain('.order("sort_order", { nullsFirst: false })');
    expect(pdf).toContain("serial: String(index + 1)");
  });
});

describe("the bot's invoice tools", () => {
  it("are offered to the AI", () => {
    expect(src).toContain('name: "list_my_invoices"');
    expect(src).toContain('name: "send_invoice_pdf"');
  });
  it("only look inside the signed-in patient's own invoices", () => {
    expect(src).toContain('.from("invoices")');
    expect(caseBody("send_invoice_pdf")).toContain("patientInvoiceList(sb, patientId)");
    expect(caseBody("list_my_invoices")).toContain("patientInvoiceList(sb, patientId)");
  });
  it("lists only invoices of confirmed appointments, never cancelled or merged ones", () => {
    expect(src).toContain('["Confirmed", "Checked In", "Completed"]');
    expect(src).toContain("!i.cancelled_at && !i.merged_into_invoice_id");
  });
  it("sends the PDF through the existing generator", () => {
    const send = caseBody("send_invoice_pdf");
    expect(send).toContain('sb.functions.invoke("generate-invoice-pdf"');
    expect(send).toContain("ctx.sendMedia(");
  });
});
