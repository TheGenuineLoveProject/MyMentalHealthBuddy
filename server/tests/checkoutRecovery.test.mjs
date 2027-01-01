// node --test server/tests/checkoutRecovery.test.mjs
// Isolated Postgres + Stripe mocks. No live keys, charges, or recovery emails.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { registerHooks } from "node:module";
import express from "express";
import request from "supertest";
import Stripe from "stripe";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

const id = randomUUID();
const email = "buyer@example.invalid";
const secret = randomUUID();
const created = [];
const logs = [];

const fixture = {
  webhooks: Stripe.webhooks,
  subscriptions: {
    list: async () => ({ data: [], has_more: false }),
    retrieve: async (subscriptionId) => ({
      id: subscriptionId,
      status: "active",
      current_period_end: 2000000000,
      created: Math.floor(Date.now() / 1000),
    }),
  },
  billingPortal: {
    sessions: {
      async create() {
        return { url: "https://example.invalid/portal" };
      },
    },
  },
  checkout: {
    sessions: {
      async retrieve() {
        throw new Error("retrieve should not run for expired-session logging");
      },
      async create(args) {
        created.push(args);
        return { id: randomUUID(), url: "https://example.invalid/checkout" };
      },
    },
  },
};

function recoveryParams(session) {
  return {
    afterExpiration: session?.after_expiration,
    consentCollection: session?.consent_collection,
  };
}

function assertNoRecoveryParams(session) {
  const params = recoveryParams(session);
  assert.equal(params.afterExpiration, undefined);
  assert.equal(params.consentCollection, undefined);
}

function assertProRecoveryParams(session) {
  assert.deepEqual(session.after_expiration, { recovery: { enabled: true } });
  assert.deepEqual(session.consent_collection, { promotions: "auto" });
}

function serializedLogs() {
  return JSON.stringify(logs);
}

test("Checkout recovery step 1: flagged Pro params and expired-session logs", async (t) => {
  const dir = mkdtempSync(`${tmpdir()}/checkout-recovery-pg-`);
  const run = (cmd, ...args) =>
    execFileSync(cmd, args, {
      env: { PATH: process.env.PATH, HOME: dir, LC_ALL: "C" },
      stdio: "pipe",
    });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  run("initdb", "-D", dir + "/db", "-U", "fixture", "-A", "trust", "--no-locale", "-E", "UTF8");
  run("pg_ctl", "-D", dir + "/db", "-l", dir + "/pg.log", "-o", `-k ${dir} -c listen_addresses='' -c timezone=UTC`, "-w", "start");
  const pool = new pg.Pool({ host: dir, user: "fixture", database: "postgres", port: 5432, ssl: false });
  try {
    await pool.query(`SET TIME ZONE 'UTC'`);
    await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text UNIQUE, name text, stripe_customer_id text,
      stripe_subscription_id text, subscription_status text, subscription_expires_at timestamp,
      starter_owned boolean DEFAULT false NOT NULL, billing_flag text, updated_at timestamp);
      CREATE TABLE webhook_events (id text PRIMARY KEY, event_type text, status text, processed_at timestamptz);`);
    const db = drizzle(pool);
    Object.assign(process.env, {
      STRIPE_SECRET_KEY: "synthetic",
      STRIPE_WEBHOOK_SECRET: secret,
      STRIPE_PRICE_STARTER: "price_once",
      STRIPE_PRICE_PRO_MONTHLY: "price_month",
      STRIPE_PRICE_PRO_YEARLY: "price_year",
      STRIPE_PRICE_ELITE_MONTHLY: "price_elite",
      ELITE_CHECKOUT_ENABLED: "false",
      STARTER_CHECKOUT_ENABLED: "false",
      PRO_TRIAL_DAYS: "7",
      APP_BASE_URL: "https://example.invalid",
    });
    delete process.env.CHECKOUT_RECOVERY_ENABLED;
    globalThis.checkoutRecoveryFixture = { db, fixture, id };
    const mocks = {
      stripe: "export default class { constructor(){return globalThis.checkoutRecoveryFixture.fixture} }",
      "../db/client.mjs": "export const db=globalThis.checkoutRecoveryFixture.db; export default db",
      "../middleware/auth.mjs":
        "export function requireAuth(req,res,next){ req.dbUserId=globalThis.checkoutRecoveryFixture.id; next() }",
      "../services/email.mjs":
        "export async function sendUpgradeConfirmation(){ throw new Error('recovery step 1 must not send email'); } export async function sendCancellationAcknowledgment(){} export async function sendTrialEndingReminder(){ return {success:true}; } export async function sendEliteOnboardingNotice(){} export async function sendAnnualRenewalReminder(){ return {success:true}; } export async function sendPriceChangeNotice(){ return {success:true}; }",
      "../utils/metrics.mjs": "export function increment(){}",
      "../observability/safetyAlerts.mjs": "export function alertWebhookSignatureFailure(){}",
      "../utils/logger.mjs":
        "export const logger={info(message, meta){ globalThis.checkoutRecoveryLogs.push({level:'info', message, meta}); },warn(message, meta){ globalThis.checkoutRecoveryLogs.push({level:'warn', message, meta}); },error(message, meta){ globalThis.checkoutRecoveryLogs.push({level:'error', message, meta}); }}",
    };
    globalThis.checkoutRecoveryLogs = logs;
    const hooks = registerHooks({
      resolve(name, ctx, next) {
        if (Object.hasOwn(mocks, name)) {
          return { url: "data:text/javascript," + encodeURIComponent(mocks[name]), shortCircuit: true };
        }
        return next(name, ctx);
      },
    });
    const app = express();
    app.use("/webhooks", (await import("../routes/webhook.mjs")).default);
    app.use(express.json(), (await import("../routes/billing.mjs")).default);
    hooks.deregister();

    const reset = async () => {
      created.length = 0;
      logs.length = 0;
      await pool.query("TRUNCATE users, webhook_events");
      await pool.query(
        `INSERT INTO users (id,email,name,stripe_customer_id,subscription_status,subscription_expires_at,starter_owned) VALUES ($1,$2,'Buyer','cus_test','free','2001-01-01',false)`,
        [id, email],
      );
    };

    const postCheckout = (body) => request(app).post("/checkout").send(body);
    const signed = (type, object) => ({
      id: randomUUID(),
      type,
      created: Math.floor(Date.now() / 1000),
      data: { object },
    });
    const postWebhook = (evt, status = 200) => {
      const payload = JSON.stringify(evt);
      const sig = Stripe.webhooks.generateTestHeaderString({ payload, secret });
      return request(app).post("/webhooks/stripe").set("stripe-signature", sig).type("json").send(payload).expect(status);
    };

    await t.test("flag off or unset adds no recovery params on Pro checkout", async () => {
      await reset();
      delete process.env.CHECKOUT_RECOVERY_ENABLED;
      await postCheckout({ plan: "pro", interval: "monthly", autoRenewalConsent: true, termsVersion: "2026-12-30.1" }).expect(200);
      assertNoRecoveryParams(created.at(-1));
      process.env.CHECKOUT_RECOVERY_ENABLED = "false";
      await postCheckout({ plan: "pro", interval: "yearly", autoRenewalConsent: true, termsVersion: "2026-12-30.1" }).expect(200);
      assertNoRecoveryParams(created.at(-1));
    });

    await t.test("flag on adds recovery and promo consent for Pro monthly and yearly", async () => {
      await reset();
      process.env.CHECKOUT_RECOVERY_ENABLED = "true";
      await postCheckout({ plan: "pro", interval: "monthly", autoRenewalConsent: true, termsVersion: "2026-12-30.1" }).expect(200);
      const monthly = created.at(-1);
      assert.equal(monthly.mode, "subscription");
      assert.equal(monthly.customer, "cus_test");
      assert.equal(monthly.payment_method_collection, "always");
      assert.equal(monthly.subscription_data.trial_period_days, 7);
      assertProRecoveryParams(monthly);

      await postCheckout({ plan: "pro", interval: "yearly", autoRenewalConsent: true, termsVersion: "2026-12-30.1" }).expect(200);
      const yearly = created.at(-1);
      assert.equal(yearly.line_items[0].price, "price_year");
      assertProRecoveryParams(yearly);
    });

    await t.test("flag on leaves Starter and Elite checkout without recovery params", async () => {
      await reset();
      process.env.CHECKOUT_RECOVERY_ENABLED = "true";
      process.env.STARTER_CHECKOUT_ENABLED = "true";
      process.env.ELITE_CHECKOUT_ENABLED = "true";
      await postCheckout({ plan: "starter" }).expect(200);
      assert.equal(created.at(-1).mode, "payment");
      assertNoRecoveryParams(created.at(-1));
      await postCheckout({ plan: "elite", interval: "monthly" }).expect(200);
      assert.equal(created.at(-1).mode, "subscription");
      assertNoRecoveryParams(created.at(-1));
      process.env.STARTER_CHECKOUT_ENABLED = "false";
      process.env.ELITE_CHECKOUT_ENABLED = "false";
    });

    await t.test("expired handler logs safe fields, omits PII, and returns 200", async () => {
      await reset();
      const recoveryUrl = "https://buy.stripe.com/r/live_secret_recovery";
      const evt = signed("checkout.session.expired", {
        id: "cs_expired_1",
        object: "checkout.session",
        created: 1700000000,
        expires_at: 1700086400,
        mode: "subscription",
        customer: "cus_test",
        customer_email: email,
        customer_details: { email, name: "Buyer Name" },
        client_reference_id: id,
        metadata: { userId: id, plan: "pro", interval: "monthly" },
        consent: { promotions: "opt_in" },
        after_expiration: { recovery: { enabled: true, url: recoveryUrl } },
      });
      const first = await postWebhook(evt);
      assert.equal(first.body.received, true);
      const expiredLogs = logs.filter((entry) => entry.message === "Checkout session expired");
      assert.equal(expiredLogs.length, 1);
      assert.deepEqual(expiredLogs[0].meta, {
        sessionId: "cs_expired_1",
        created: 1700000000,
        expiresAt: 1700086400,
        mode: "subscription",
        plan: "pro",
        interval: "monthly",
        recoveryUrlPresent: true,
        consentPromotions: "opt_in",
      });
      const dumped = serializedLogs();
      for (const pii of [email, "Buyer Name", "Buyer", id, recoveryUrl, "cus_test", "customer_details", "customer_email"]) {
        assert.equal(dumped.includes(pii), false, `log must not contain ${pii}`);
      }
      const duplicate = await postWebhook(evt);
      assert.equal(duplicate.body.duplicate, true);
      assert.equal(logs.filter((entry) => entry.message === "Checkout session expired").length, 1);
      assert.equal((await pool.query("SELECT * FROM webhook_events")).rowCount, 1);

      await reset();
      const concurrent = signed("checkout.session.expired", {
        id: "cs_expired_concurrent",
        created: 1700000000,
        expires_at: 1700086400,
        mode: "subscription",
        metadata: { plan: "pro", interval: "yearly" },
        consent: { promotions: "opt_out" },
      });
      const concurrentResults = await Promise.all([postWebhook(concurrent), postWebhook(concurrent)]);
      assert.equal(concurrentResults.every((res) => res.body.received === true), true);
      assert.equal(concurrentResults.filter((res) => res.body.duplicate === true).length, 1);
      assert.equal(logs.filter((entry) => entry.message === "Checkout session expired").length, 1);
      assert.equal((await pool.query("SELECT * FROM webhook_events")).rowCount, 1);
    });

    await t.test("expired handler never throws on missing fields and still returns 200", async () => {
      await reset();
      const evt = signed("checkout.session.expired", {});
      const res = await postWebhook(evt);
      assert.equal(res.body.received, true);
      const expiredLogs = logs.filter((entry) => entry.message === "Checkout session expired");
      assert.equal(expiredLogs.length, 1);
      assert.deepEqual(expiredLogs[0].meta, {
        sessionId: null,
        created: null,
        expiresAt: null,
        mode: null,
        plan: null,
        interval: null,
        recoveryUrlPresent: false,
        consentPromotions: null,
      });
    });

    await t.test("unhandled event types still return 200", async () => {
      await reset();
      const res = await postWebhook(signed("customer.created", { id: "cus_other" }));
      assert.equal(res.body.received, true);
      assert.equal(logs.some((entry) => entry.message === "Unhandled Stripe event type"), true);
    });
  } finally {
    await pool.end();
    run("pg_ctl", "-D", dir + "/db", "-m", "fast", "-w", "stop");
    delete globalThis.checkoutRecoveryFixture;
    delete globalThis.checkoutRecoveryLogs;
    delete process.env.CHECKOUT_RECOVERY_ENABLED;
  }
});
