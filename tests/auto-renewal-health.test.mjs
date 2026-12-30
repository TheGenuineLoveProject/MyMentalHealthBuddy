import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notifyTrialWillEnd, annualRenewalIsDue } from "../server/billing/trialReminder.mjs";
import { allowedAnalyticsPath } from "../server/funnelEvents.mjs";
import { AUTO_RENEWAL_TERMS, noticeBeforePriceChange } from "../shared/autoRenewal.mjs";
import { sendDueAnnualRenewalReminders } from "../server/billing/annualRenewalJob.mjs";
import { notifySubscribersBeforePriceChange, priceChangeFromStripePrice, subscriptionUsesPrice } from "../server/billing/priceChangeNotice.mjs";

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
  assert.match(read("client/src/lib/umami.js"), /isUmamiBlockedPath/);
  assert.match(read("client/src/lib/funnel.ts"), /checkin\|check-in\|wellness-tools\|tools/);
  assert.match(read("client/src/lib/funnel.ts"), /analyticsConsentGranted/);
  assert.match(read("client/src/legal/legalContent.ts"), /not use data sent through its business API to train/);
  assert.match(read("client/src/legal/legalContent.ts"), /up to 30 days for abuse monitoring/);
});

test("daily yearly reminder sends once when renewal is about 30 days away", async () => {
  const reminders = new Map();
  const users = [{ id: "11111111-1111-4111-8111-111111111111", email: "pat@example.invalid", name: "Pat", stripe_customer_id: "cus_year" }];
  const pool = {
    async query(sql, params = []) {
      if (sql.includes("CREATE TABLE")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM users")) return { rows: users.filter((user) => user.stripe_customer_id === params[0]), rowCount: 1 };
      if (sql.includes("INSERT INTO annual_renewal_reminders")) {
        const key = `${params[0]}:${params[1]}`;
        if (reminders.has(key)) return { rows: [], rowCount: 0 };
        reminders.set(key, true);
        return { rows: [{ user_id: params[0] }], rowCount: 1 };
      }
      if (sql.includes("DELETE FROM annual_renewal_reminders")) {
        reminders.delete(`${params[0]}:${params[1]}`);
        return { rows: [], rowCount: 1 };
      }
      throw new Error(sql);
    },
  };
  const sent = [];
  const periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400;
  const subscription = {
    customer: "cus_year",
    current_period_end: periodEnd,
    items: { data: [{ price: { recurring: { interval: "year" } } }] },
  };
  const first = await sendDueAnnualRenewalReminders({
    pool,
    listSubscriptions: async () => [subscription],
    sendReminder: async (email, name, details) => {
      sent.push({ email, name, details });
      return { success: true };
    },
  });
  const second = await sendDueAnnualRenewalReminders({
    pool,
    listSubscriptions: async () => [subscription],
    sendReminder: async () => {
      sent.push("duplicate");
      return { success: true };
    },
  });
  assert.equal(first.length, 1);
  assert.equal(second.length, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].email, "pat@example.invalid");
  assert.match(read("server/app.mjs"), /startAnnualRenewalReminderJob/);
  assert.match(read("docs/platform/SUBSCRIPTION_FLOW.md"), /15 to 45 days/);
  const webhook = read("server/routes/webhook.mjs");
  const upcoming = webhook.slice(webhook.indexOf('case "invoice.upcoming"'), webhook.indexOf('case "invoice.paid"'));
  assert.doesNotMatch(upcoming, /sendAnnualRenewalReminder/);
  assert.doesNotMatch(webhook, /sendAnnualRenewalReminder/);
});

test("price-change notice emails only active subscribers of that price", async () => {
  const notices = new Set();
  const pool = {
    async query(sql, params = []) {
      if (sql.includes("CREATE TABLE")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM users")) {
        const ids = params[0] || [];
        const rows = ids.includes("cus_year")
          ? [{ id: "22222222-2222-4222-8222-222222222222", email: "pro@example.invalid", name: "Pro" }]
          : [];
        return { rows, rowCount: rows.length };
      }
      if (sql.includes("INSERT INTO price_change_notices")) {
        const key = params.join(":");
        if (notices.has(key)) return { rows: [], rowCount: 0 };
        notices.add(key);
        return { rows: [{ user_id: params[0] }], rowCount: 1 };
      }
      throw new Error(sql);
    },
  };
  const sent = [];
  const activeYearly = {
    status: "active",
    customer: "cus_year",
    items: { data: [{ price: { id: "price_year" } }] },
  };
  const result = await notifySubscribersBeforePriceChange({
    pool,
    priceId: "price_year",
    currentPrice: "$12.99",
    newPrice: "$14.99",
    effectiveDate: "March 1, 2027",
    listSubscriptions: async (priceId) => (priceId === "price_year" ? [activeYearly] : []),
    sendNotice: async (email, name, details) => {
      sent.push({ email, name, details });
      return { success: true };
    },
  });
  const unused = await notifySubscribersBeforePriceChange({
    pool,
    priceId: "price_unused",
    currentPrice: "$12.99",
    newPrice: "$14.99",
    effectiveDate: "March 1, 2027",
    listSubscriptions: async () => [],
    sendNotice: async () => {
      sent.push("unused");
      return { success: true };
    },
  });
  assert.equal(subscriptionUsesPrice({ status: "canceled", customer: "cus_year", items: { data: [{ price: { id: "price_year" } }] } }, "price_year"), false);
  assert.equal(subscriptionUsesPrice({ status: "trialing", customer: "cus_year", items: { data: [{ price: { id: "price_year" } }] } }, "price_year"), true);
  assert.equal(result.sent.length, 1);
  assert.equal(unused.sent.length, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].email, "pro@example.invalid");
  assert.match(sent[0].details.notice, /Account > Billing/);
  assert.deepEqual(priceChangeFromStripePrice({ id: "price_year", unit_amount: 1499 }, 1299), {
    priceId: "price_year",
    currentPrice: "$12.99",
    newPrice: "$14.99",
  });
  assert.match(read("server/routes/webhook.mjs"), /price\.updated/);
  assert.match(read("server/routes/adminBilling.mjs"), /price-change-notice/);
  assert.match(read("scripts/notify-price-change.mjs"), /notifySubscribersBeforePriceChange/);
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
  const sacred = read("client/src/components/sacred/SacredFooter.jsx");
  assert.match(sacred, /https:\/\/www\.facebook\.com\/thegenuineloveproject/);
  assert.match(sacred, /aria-label="Facebook \(opens in a new tab\)"/);
  assert.match(sacred, /target="_blank"/);
  assert.match(sacred, /rel="noopener noreferrer"/);
  assert.match(sacred, />\s*Facebook\s*</);
  const safetyFooter = read("client/src/components/ui/ReflectionFooter.jsx");
  assert.match(safetyFooter, new RegExp(escaped));
  assert.match(safetyFooter, /aria-label="Facebook \(opens in a new tab\)"/);
  assert.match(safetyFooter, /target="_blank"/);
  assert.match(safetyFooter, /rel="noopener noreferrer"/);
  assert.match(safetyFooter, />\s*Facebook\s*</);
  for (const path of [
    "client/src/pages/CanvaLanding.jsx",
    "client/src/pages/Contact.jsx",
    "client/src/pages/BlogIndex.jsx",
  ]) {
    assert.match(read(path), /SacredFooter/, path);
  }
  for (const path of [
    "client/src/pages/Pricing.jsx",
    "client/src/pages/SafetyPage.jsx",
    "client/src/pages/CommunityHub.jsx",
  ]) {
    assert.match(read(path), /ReflectionFooter/, path);
  }
});
