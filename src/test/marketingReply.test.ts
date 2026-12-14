import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCampaignCategory, isFirstReplyToMarketing, marketingReplyText } from "../../supabase/functions/_shared/marketing-reply";

const now = new Date("2026-12-11T10:00:00Z");
describe("marketing template reply", () => {
  it("uses the standard wording with the clinic phone numbers", () => {
    expect(marketingReplyText("+91 96201 23030 / +91 63607 53030")).toBe(
      "Thank you for your reply. If you would like to know more about the offer, please call us at +91 96201 23030 / +91 63607 53030.",
    );
  });
  it("covers Marketing and Utility templates but not Authentication", () => {
    expect(isCampaignCategory("MARKETING")).toBe(true);
    expect(isCampaignCategory("utility")).toBe(true);
    expect(isCampaignCategory("AUTHENTICATION")).toBe(false);
    expect(isCampaignCategory(null)).toBe(false);
  });
  it("answers only the first reply inside 7 days", () => {
    expect(isFirstReplyToMarketing("2026-12-10T10:00:00Z", 0, now)).toBe(true);
    expect(isFirstReplyToMarketing("2026-12-10T10:00:00Z", 1, now)).toBe(false);
    expect(isFirstReplyToMarketing("2026-12-01T10:00:00Z", 0, now)).toBe(false);
    expect(isFirstReplyToMarketing(null, 0, now)).toBe(false);
  });
  it("runs before the bot branches and skips appointment buttons", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    const at = src.indexOf("done_marketing_reply");
    expect(at).toBeGreaterThan(0);
    expect(src).toContain("findRecentCampaign(sb, phone)");
    expect(at).toBeLessThan(src.indexOf('Deno.env.get("WHATSAPP_AI_BOT_ENABLED") !== "true"'));
    expect(src).toContain("Appointment buttons (Confirm / Modify / Cancel)");
  });
});

import { mentionsOffer } from "../../supabase/functions/_shared/marketing-reply";
describe("offer-related messages get the fixed reply, normal booking does not", () => {
  it.each([
    "I want to book a consultation for my birthday month",
    "Is the birthday offer still valid?",
    "Any discount on Hydrafacial?",
    "how to get this coupon",
    "Is there 10% off",
    "Book for my bday",
  ])("matches: %s", (t) => expect(mentionsOffer(t)).toBe(true));
  it.each([
    "Book an appointment tomorrow",
    "Dr Vindya at 5.30pm",
    "I want to cancel my appointment",
    "How to deal with acne scars",
    "Send my invoice",
    "1",
  ])("does not match: %s", (t) => expect(mentionsOffer(t)).toBe(false));
  it("runs only for registered patients, before the booking flow", () => {
    const src = readFileSync("supabase/functions/whatsapp-webhook/index.ts", "utf8");
    expect(src).toContain("patient && mentionsOffer(userBody)");
    expect(src.indexOf("done_offer_query")).toBeLessThan(src.indexOf('Deno.env.get("WHATSAPP_AI_BOT_ENABLED") !== "true"'));
  });
});
