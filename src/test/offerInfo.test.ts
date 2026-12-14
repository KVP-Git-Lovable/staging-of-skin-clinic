import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OFFER_ANSWERS_ENABLED, birthdayOfferWindow, offerForTemplate, offerPrompt, prettyDate } from "../../supabase/functions/_shared/offer-info";

describe("birthday offer window", () => {
  it("3 Dec birthday: valid until 3 Jan, both days included", () => {
    expect(birthdayOfferWindow("1990-12-03", "2026-12-14")).toEqual({ start: "2026-12-03", end: "2027-01-03", status: "active" });
    expect(birthdayOfferWindow("1990-12-03", "2027-01-03")?.status).toBe("active");
    expect(birthdayOfferWindow("1990-12-03", "2027-01-04")?.status).toBe("expired");
  });
  it("is active in January for a December birthday, using last year's start", () => {
    expect(birthdayOfferWindow("1990-12-03", "2027-01-02")).toEqual({ start: "2026-12-03", end: "2027-01-03", status: "active" });
  });
  it("is upcoming before the birthday", () => {
    expect(birthdayOfferWindow("1990-12-20", "2026-12-14")).toEqual({ start: "2026-12-20", end: "2027-01-20", status: "upcoming" });
  });
  it("clamps month ends and leap days", () => {
    expect(birthdayOfferWindow("1990-01-31", "2026-01-31")?.end).toBe("2026-02-28");
    expect(birthdayOfferWindow("1992-02-29", "2026-02-28")).toMatchObject({ start: "2026-02-28", end: "2026-03-29" });
  });
  it("is expired shortly after, upcoming long after", () => {
    expect(birthdayOfferWindow("1990-12-03", "2027-02-10")?.status).toBe("expired");
    expect(birthdayOfferWindow("1990-12-03", "2027-08-01")?.status).toBe("upcoming");
  });
  it("returns null without a real date of birth", () => {
    expect(birthdayOfferWindow(null, "2026-12-14")).toBeNull();
    expect(birthdayOfferWindow("nonsense", "2026-12-14")).toBeNull();
  });
  it("formats dates", () => expect(prettyDate("2027-01-03")).toBe("3 January 2027"));
});

describe("offer is tied to its template", () => {
  it("knows the birthday template and nothing else", () => {
    expect(offerForTemplate("skin_birthday_message")?.title).toContain("Birthday Month");
    expect(offerForTemplate("birthday_message")?.title).toContain("Birthday Month");
    expect(offerForTemplate("Birthday_Message")).not.toBeNull();
    expect(offerForTemplate("skin_hair_product")).toBeNull();
    expect(offerForTemplate(undefined)).toBeNull();
  });
  const offer = offerForTemplate("birthday_message")!;
  const phones = "+91 96201 23030";
  it("gives the patient's own dates, the personal-only rule and a call fallback", () => {
    const p = offerPrompt(offer, "1990-12-03", "2026-12-14", phones);
    expect(p).toContain("3 December 2026 to 3 January 2027");
    expect(p).toContain("cannot be shared");
    expect(p).toContain("Hydrafacial");
    expect(p).toContain("call +91 96201 23030");
    expect(p).toContain("inside their valid period");
  });
  it("never states dates without a date of birth, and says an ended offer has ended", () => {
    expect(offerPrompt(offer, null, "2026-12-14", phones)).toContain("do NOT say any validity dates");
    expect(offerPrompt(offer, "1990-12-03", "2027-02-10", phones)).toContain("HAS ENDED");
  });
  it("is wired into the webhook for patients only, with the AI, within the context window", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("offerPrompt(offerInfo");
    expect(src).toContain("OFFER_ANSWERS_ENABLED && offer && aiOn && patient && ageDays <= OFFER_CONTEXT_DAYS");
  });
  it("is switched off for now: every offer reply gets the fixed message", () => {
    expect(OFFER_ANSWERS_ENABLED).toBe(false);
  });
});
