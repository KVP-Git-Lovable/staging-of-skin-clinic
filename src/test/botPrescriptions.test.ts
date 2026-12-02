import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { pickPrescription, rxCode, splitForWhatsApp } from "../../supabase/functions/_shared/prescription-ids";

const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
const caseBody = (name: string) => {
  const start = src.indexOf(`case "${name}": {`);
  return src.slice(start, src.indexOf("\n    }\n", start));
};

const list = [
  { id: "3f9a21bc-1111-4111-8111-111111111111", procedure_date: "2026-11-20" },
  { id: "a0b1c2d3-2222-4222-8222-222222222222", procedure_date: "2026-10-02" },
  { id: "a0b1ffff-3333-4333-8333-333333333333", procedure_date: "2026-09-01" },
];

describe("prescription IDs", () => {
  it("shows the first 8 characters of the visit id, in capitals", () => {
    expect(rxCode(list[0].id)).toBe("3F9A21BC");
  });
  it("finds a prescription by its ID however it is typed", () => {
    for (const ref of ["3F9A21BC", "3f9a21bc", "Rx-3F9A21BC", "#3F9A 21BC", "3f9a21"]) {
      expect(pickPrescription(list, ref)?.id, ref).toBe(list[0].id);
    }
  });
  it("'latest' is the newest one", () => {
    expect(pickPrescription(list, "latest")?.id).toBe(list[0].id);
    expect(pickPrescription(list, "Last")?.id).toBe(list[0].id);
  });
  it("does not guess when an ID is too short, shared by two, or not in the list", () => {
    expect(pickPrescription(list, "3F")).toBeNull();
    expect(pickPrescription(list, "A0B1")).toBeNull(); // fits two
    expect(pickPrescription(list, "ZZZZZZZZ")).toBeNull();
    expect(pickPrescription([], "latest")).toBeNull();
    expect(pickPrescription(list, "")).toBeNull();
  });
});

describe("long replies", () => {
  it("leaves a short reply alone", () => {
    expect(splitForWhatsApp("hello")).toEqual(["hello"]);
  });
  it("splits a long list at line breaks and loses nothing", () => {
    const lines = Array.from({ length: 80 }, (_, i) => `${i + 1}. 12 Nov 2026 - ID 3F9A21BC`);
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
