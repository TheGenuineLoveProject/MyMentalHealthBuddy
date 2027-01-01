// node --test server/tests/webhookShapes.test.mjs
// Isolated Postgres + Stripe mocks. Fixtures only; no live keys or customer data.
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
const PERIOD_END = 2000000000;
const sessions = new Map();
let subscriptionShape = "pinned";

function subscriptionFixture(subscriptionId) {
  const base = {
    id: subscriptionId,
    customer: "cus_test",
    status: "active",
    created: 1700000000,
    items: {
      data: [{
        price: { id: "price_month" },
        ...(subscriptionShape === "newer" ? { current_period_end: PERIOD_END } : {}),
      }],
    },
  };
  if (subscriptionShape === "pinned") base.current_period_end = PERIOD_END;
  return base;
}

const fixture = {
  webhooks: Stripe.webhooks,
  subscriptions: {
    list: async () => ({ data: [], has_more: false }),
    retrieve: async (subscriptionId) => subscriptionFixture(subscriptionId),
  },
  checkout: {
    sessions: {
      async retrieve(key, options) {
        assert.deepEqual(options.expand, ["line_items"]);
        if (!sessions.has(key)) throw new Error("synthetic retrieval failure");
        return sessions.get(key);
      },
    },
  },
};

function expiryYear(value) {
  return new Date(value).getUTCFullYear();
}

test("Webhook handlers accept pinned and newer Stripe payload shapes", async (t) => {
  const dir = mkdtempSync(`${tmpdir()}/webhook-shapes-pg-`);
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
      APP_BASE_URL: "https://example.invalid",
    });
    globalThis.webhookShapesFixture = { db, fixture };
    const mocks = {
      stripe: "export default class { constructor(){return globalThis.webhookShapesFixture.fixture} }",
      "../db/client.mjs": "export const db=globalThis.webhookShapesFixture.db; export default db",
      "../services/email.mjs":
        "export async function sendUpgradeConfirmation(){ return {success:true}; } export async function sendCancellationAcknowledgment(){} export async function sendTrialEndingReminder(){ return {success:true}; } export async function sendEliteOnboardingNotice(){} export async function sendPriceChangeNotice(){ return {success:true}; }",
      "../utils/metrics.mjs": "export function increment(){}",
      "../observability/safetyAlerts.mjs": "export function alertWebhookSignatureFailure(){}",
      "../utils/logger.mjs": "export const logger={info(){},warn(){},error(){}}",
    };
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
    hooks.deregister();

    const reset = async (plan = "free") => {
      sessions.clear();
      await pool.query("TRUNCATE users, webhook_events");
      await pool.query(
        `INSERT INTO users (id,email,name,stripe_customer_id,stripe_subscription_id,subscription_status,subscription_expires_at,starter_owned)
         VALUES ($1,$2,'Buyer','cus_test',$3,$4,'2033-05-18',false)`,
        [id, email, plan === "free" ? null : "sub_pro", plan],
      );
    };
    const account = async () => (await pool.query("SELECT * FROM users")).rows[0];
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

    for (const shape of ["pinned", "newer"]) {
      await t.test(`customer.subscription.updated ${shape} shape grants Pro with the same expiry`, async () => {
        subscriptionShape = shape;
        await reset("free");
        const subscription = subscriptionFixture("sub_pro");
        await postWebhook(signed("customer.subscription.updated", subscription));
        const row = await account();
        assert.equal(row.subscription_status, "pro");
        assert.equal(expiryYear(row.subscription_expires_at), 2033);
        assert.equal(Math.floor(new Date(row.subscription_expires_at).getTime() / 1000), PERIOD_END);
      });
    }

    const updatedRows = [];
    for (const shape of ["pinned", "newer"]) {
      subscriptionShape = shape;
      await reset("free");
      await postWebhook(signed("customer.subscription.updated", subscriptionFixture("sub_pro")));
      const row = await account();
      updatedRows.push({
        plan: row.subscription_status,
        expiry: Math.floor(new Date(row.subscription_expires_at).getTime() / 1000),
      });
    }
    assert.deepEqual(updatedRows[0], updatedRows[1]);

    for (const shape of ["pinned", "newer"]) {
      await t.test(`invoice.payment_failed ${shape} shape keeps Pro and expiry`, async () => {
        subscriptionShape = shape;
        await reset("pro");
        const invoice = shape === "pinned"
          ? {
              id: "in_fail",
              customer: "cus_test",
              subscription: "sub_pro",
              lines: { data: [{ price: { id: "price_month" } }] },
            }
          : {
              id: "in_fail",
              customer: "cus_test",
              parent: { subscription_details: { subscription: "sub_pro" } },
              lines: { data: [{ pricing: { price_details: { price: "price_month" } } }] },
            };
        await postWebhook(signed("invoice.payment_failed", invoice));
        const row = await account();
        assert.equal(row.subscription_status, "pro");
        assert.equal(row.billing_flag, "past_due");
        assert.equal(expiryYear(row.subscription_expires_at), 2033);
      });
    }

    const failedRows = [];
    for (const shape of ["pinned", "newer"]) {
      subscriptionShape = shape;
      await reset("pro");
      const invoice = shape === "pinned"
        ? { id: "in_fail_cmp", customer: "cus_test", subscription: "sub_pro" }
        : { id: "in_fail_cmp", customer: "cus_test", parent: { subscription_details: { subscription: "sub_pro" } } };
      await postWebhook(signed("invoice.payment_failed", invoice));
      const row = await account();
      failedRows.push({
        plan: row.subscription_status,
        expiry: row.subscription_expires_at && new Date(row.subscription_expires_at).toISOString(),
        flag: row.billing_flag,
      });
    }
    assert.deepEqual(failedRows[0], failedRows[1]);

    for (const shape of ["pinned", "newer"]) {
      await t.test(`checkout.session.completed ${shape} retrieve shape grants Pro with the same expiry`, async () => {
        subscriptionShape = shape;
        await reset("free");
        const session = {
          id: "cs_" + shape,
          mode: "subscription",
          payment_status: "paid",
          customer: "cus_test",
          subscription: "sub_pro",
          client_reference_id: id,
          metadata: { plan: "pro", userId: id },
        };
        sessions.set(session.id, { ...session, line_items: { data: [{ price: { id: "price_month" } }] } });
        await postWebhook(signed("checkout.session.completed", session));
        const row = await account();
        assert.equal(row.subscription_status, "pro");
        assert.equal(expiryYear(row.subscription_expires_at), 2033);
        assert.equal(Math.floor(new Date(row.subscription_expires_at).getTime() / 1000), PERIOD_END);
      });
    }

    const checkoutRows = [];
    for (const shape of ["pinned", "newer"]) {
      subscriptionShape = shape;
      await reset("free");
      const session = {
        id: "cs_cmp_" + shape,
        mode: "subscription",
        payment_status: "paid",
        customer: "cus_test",
        subscription: "sub_pro",
        client_reference_id: id,
        metadata: { plan: "pro", userId: id },
      };
      sessions.set(session.id, { ...session, line_items: { data: [{ price: { id: "price_month" } }] } });
      await postWebhook(signed("checkout.session.completed", session));
      const row = await account();
      checkoutRows.push({
        plan: row.subscription_status,
        expiry: Math.floor(new Date(row.subscription_expires_at).getTime() / 1000),
      });
    }
    assert.deepEqual(checkoutRows[0], checkoutRows[1]);

    await t.test("checkout.session.expired still returns 200 after the shared Stripe client change", async () => {
      await reset("free");
      const res = await postWebhook(signed("checkout.session.expired", {
        id: "cs_expired_shapes",
        created: 1700000000,
        expires_at: 1700086400,
        mode: "subscription",
        metadata: { plan: "pro", interval: "monthly" },
      }));
      assert.equal(res.body.received, true);
      assert.equal((await account()).subscription_status, "free");
    });
  } finally {
    await pool.end();
    run("pg_ctl", "-D", dir + "/db", "-m", "fast", "-w", "stop");
    delete globalThis.webhookShapesFixture;
  }
});
