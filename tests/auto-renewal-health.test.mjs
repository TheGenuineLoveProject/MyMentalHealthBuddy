import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notifyTrialWillEnd, annualRenewalIsDue } from "../server/billing/trialReminder.mjs";
import { allowedAnalyticsPath } from "../server/funnelEvents.mjs";
import { AUTO_RENEWAL_TERMS, noticeBeforePriceChange } from "../shared/autoRenewal.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("trial_will_end calls the email sender with the trial reminder template", async () => {
  const calls = [];
  const sendEmail = async (email, name, details) => {
    calls.push({ email, name, details });
    return { success: true, id: "msg_trial" };
  };
  const result = await notifyTrialWillEnd(
    { customer: "cus_1", status: "trialing", trial_end: 1800000000, cancel_at_period_end: false },
    { email: "pat@example.invalid", name: "Pat" },
    sendEmail,
  );
  assert.equal(result.sent, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].email, "pat@example.invalid");
  assert.equal(calls[0].details.trialEnd, 1800000000);
  assert.match(read("server/services/email.mjs"), /Reminder: your Pro free trial ends soon/);
  assert.match(read("server/routes/webhook.mjs"), /notifyTrialWillEnd\(subscription, trialUser, sendTrialEndingReminder\)/);
});

test("checkout requires renewal consent and billing keeps cancel within two clicks", () => {
  assert.match(AUTO_RENEWAL_TERMS, /7-day free trial, then \$12\.99\/mo or \$79\.99\/yr/);
  assert.match(read("server/routes/billing.mjs"), /autoRenewalConsent !== true/);
  assert.match(read("server/routes/billing.mjs"), /auto_renewal_consent_at/);
  assert.match(read("client/src/pages/Pricing.jsx"), /checkbox-renewal-consent/);
  assert.match(read("client/src/pages/account/Billing.jsx"), /checkbox-renewal-consent/);
  assert.match(read("client/src/pages/account/Billing.jsx"), /\/api\/billing\/portal/);
  assert.match(read("client/src/components/TglpNavbar.jsx"), /href="\/account\/billing"/);
  assert.match(read("server/routes/webhook.mjs"), /invoice\.upcoming/);
  assert.equal(annualRenewalIsDue(Math.floor(Date.now() / 1000) + 20 * 86400), true);
  assert.equal(annualRenewalIsDue(Math.floor(Date.now() / 1000) + 5 * 86400), false);
  assert.match(noticeBeforePriceChange({ currentPrice: "$12.99", newPrice: "$14.99", effectiveDate: "March 1" }), /Account > Billing/);
});

test("health paths stay out of analytics and third-party scripts", () => {
  for (const path of ["/chat", "/journal", "/checkin", "/tools/phq9", "/tools/gad7", "/tools/breath", "/wellness-tools"]) {
    assert.equal(allowedAnalyticsPath(path), false, path);
  }
  assert.equal(allowedAnalyticsPath("/pricing"), true);
  assert.match(read("client/src/lib/umami.js"), /HEALTH_PATH/);
  assert.match(read("client/src/lib/funnel.ts"), /checkin\|check-in\|wellness-tools\|tools/);
  assert.match(read("client/src/lib/funnel.ts"), /analyticsConsentGranted/);
  assert.match(read("client/src/legal/legalContent.ts"), /not use data sent through its business API to train/);
  assert.match(read("client/src/legal/legalContent.ts"), /up to 30 days for abuse monitoring/);
});

test("public Facebook links use the live Genuine Love Project page", () => {
  const facebookUrl = "https://www.facebook.com/thegenuineloveproject";
  const deadUrl = /facebook\.com\/genuineloveproj/;
  for (const path of [
    "client/src/components/ui/Footer.jsx",
    "client/src/config/social.ts",
    "client/src/components/SacredFooter.jsx",
    "client/index.html",
    "seo_meta_blocks.json",
    "server/services/social-platforms.mjs",
    "server/seo/crawlerMeta.mjs",
  ]) {
    const source = read(path);
    assert.doesNotMatch(source, deadUrl, path);
  }
  const escaped = facebookUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  assert.match(read("client/src/components/ui/Footer.jsx"), new RegExp(escaped));
  assert.match(read("client/src/config/social.ts"), new RegExp(escaped));
  assert.match(read("client/index.html"), new RegExp(`"sameAs":[\\s\\S]*${escaped}`));
  assert.match(read("seo_meta_blocks.json"), new RegExp(escaped));
  assert.match(read("server/seo/crawlerMeta.mjs"), new RegExp(escaped));
  assert.match(read("client/src/components/SacredFooter.jsx"), /SOCIAL_LINKS\.facebook/);
});
