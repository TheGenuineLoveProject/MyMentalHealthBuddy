// node --test server/tests/starterCheckout.test.mjs (requires local PostgreSQL tools).
// No configured DB, remote Stripe calls, customer data or provider credentials.
import test from 'node:test';
import { createChatQuota } from '../utils/chatQuota.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { registerHooks } from 'node:module';
import express from 'express';
import request from 'supertest';
import Stripe from 'stripe';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';

const id = randomUUID();
const email = 'buyer@example.invalid';
const secret = randomUUID();
const sessions = new Map();
const created = [];
const updatedSubscriptions = [];
const canceledSubscriptions = [];
let cancelFailures = 0;
const fixture = {
  webhooks: Stripe.webhooks,
  subscriptions: {
    list: async (args = {}) => {
      globalThis.starterFixture.subscriptionListCalls = (globalThis.starterFixture.subscriptionListCalls || 0) + 1;
      if (globalThis.starterFixture.subscriptionListFails) throw new Error("synthetic subscription list failure");
      const all = globalThis.starterFixture?.subscriptions || [];
      const limit = args.limit || 10;
      const start = args.starting_after
        ? Math.max(0, all.findIndex((sub) => sub.id === args.starting_after) + 1)
        : 0;
      const data = all.slice(start, start + limit);
      return { data, has_more: start + data.length < all.length };
    },
    retrieve: async (subscriptionId) => {
      const found = (globalThis.starterFixture?.subscriptions || []).find((sub) => sub.id === subscriptionId);
      if (found) return found;
      if (globalThis.starterFixture?.retrieveFails) {
        throw new Error(`synthetic subscription retrieve failure: ${subscriptionId}`);
      }
      return { id: subscriptionId, status: 'active', current_period_end: 2000000000, created: Math.floor(Date.now() / 1000) };
    },
    update: async (id, args) => {
      updatedSubscriptions.push({ id, args });
      return { id, status: 'active', items: { data: [{ id: 'si_elite', price: { id: args.items[0].price } }] } };
    },
    cancel: async (id) => {
      if (cancelFailures > 0) {
        cancelFailures -= 1;
        throw new Error('synthetic cancel failure');
      }
      canceledSubscriptions.push(id);
      return { id, status: 'canceled' };
    },
  },
  charges: {
    retrieve: async (id) => ({
      id,
      customer: 'cus_test',
      invoice: globalThis.starterFixture?.chargeInvoice === undefined ? 'in_1' : globalThis.starterFixture.chargeInvoice,
      payment_intent: globalThis.starterFixture?.chargePaymentIntent || null,
    }),
  },
  invoicePayments: {
    list: async () => ({ data: globalThis.starterFixture?.invoicePayments || [] }),
  },
  invoices: {
    retrieve: async (id) => ({
      id,
      subscription: Object.hasOwn(globalThis.starterFixture?.invoiceSubscriptions || {}, id)
        ? globalThis.starterFixture.invoiceSubscriptions[id]
        : 'sub_pro',
    }),
  },
  billingPortal: { sessions: {
    async create() {
      return { url: 'https://example.invalid/portal' };
    },
  } },
  checkout: { sessions: {
    async retrieve(key, options) {
      assert.deepEqual(options.expand, ['line_items']);
      if (!sessions.has(key)) throw new Error('synthetic retrieval failure');
      return sessions.get(key);
    },
    async create(args) {
      created.push(args);
      return { id: randomUUID(), url: 'https://example.invalid/checkout' };
    },
  } },
};

// Replace only the application adapters. Use the real Stripe signature verifier,
// Express routes, price mapper, Drizzle queries and a private Unix-socket cluster.
test('Starter and subscription checkout', async t => {
  const dir = mkdtempSync(`${tmpdir()}/starter-pg-`);
  const run = (cmd, ...args) => execFileSync(cmd, args, { env: { PATH: process.env.PATH, HOME: dir, LC_ALL: 'C' }, stdio: 'pipe' });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  run('initdb','-D',dir+'/db','-U','fixture','-A','trust','--no-locale','-E','UTF8');
  run('pg_ctl','-D',dir+'/db','-l',dir+'/pg.log','-o',`-k ${dir} -c listen_addresses='' -c timezone=UTC`,'-w','start');
  const pool = new pg.Pool({host:dir,user:'fixture',database:'postgres',port:5432,ssl:false});
  try {
    await pool.query(`SET TIME ZONE 'UTC'`);
    await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text UNIQUE, name text, stripe_customer_id text,
      stripe_subscription_id text, subscription_status text, subscription_expires_at timestamp,
      starter_owned boolean DEFAULT false NOT NULL, billing_flag text, updated_at timestamp);
      CREATE TABLE webhook_events (id text PRIMARY KEY, event_type text, status text, processed_at timestamptz);
      CREATE TABLE grants_log (id uuid);
      CREATE FUNCTION tally() RETURNS trigger AS $$ BEGIN INSERT INTO grants_log VALUES (NEW.id); RETURN NEW; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER tally AFTER UPDATE ON users FOR EACH ROW EXECUTE FUNCTION tally()`);
    const db = drizzle(pool);
    Object.assign(process.env, { STRIPE_SECRET_KEY:'synthetic', STRIPE_WEBHOOK_SECRET:secret,
      STRIPE_PRICE_STARTER:'price_once', STRIPE_PRICE_PRO_MONTHLY:'price_month',
      STRIPE_PRICE_PRO_YEARLY:'price_year',
      STRIPE_PRICE_ELITE_MONTHLY:'price_elite',
      ELITE_CHECKOUT_ENABLED:'false', STARTER_CHECKOUT_ENABLED:'false', PRO_TRIAL_DAYS:'7', PRO_TRIAL_END_DATE:'2000-01-01', APP_BASE_URL:'https://example.invalid' });
    globalThis.starterFixture = { db, fixture, id, subscriptions: [], chargeInvoice: 'in_1', reminders: [], subscriptionListCalls: 0 };
    const mocks = {
      'stripe': 'export default class { constructor(){return globalThis.starterFixture.fixture} }',
      '../db/client.mjs': 'export const db=globalThis.starterFixture.db; export default db',
      '../middleware/auth.mjs': 'export function requireAuth(req,res,next){ req.dbUserId=globalThis.starterFixture.id; next() }',
      '../services/email.mjs': 'export async function sendUpgradeConfirmation(){} export async function sendCancellationAcknowledgment(){} export async function sendTrialEndingReminder(to,name,opts){ globalThis.starterFixture.reminders.push({to,name,opts}); return {success:true}; } export async function sendEliteOnboardingNotice(){} export async function sendAnnualRenewalReminder(){ return {success:true}; } export async function sendPriceChangeNotice(){ return {success:true}; }',
      '../utils/metrics.mjs':'export function increment(){}',
      '../observability/safetyAlerts.mjs':'export function alertWebhookSignatureFailure(){}',
      '../utils/logger.mjs':'export const logger={info(){},warn(){},error(){}}',
    };
    const hooks = registerHooks({ resolve(name, ctx, next) {
      if (Object.hasOwn(mocks, name)) return {url:'data:text/javascript,'+encodeURIComponent(mocks[name]),shortCircuit:true};
      return next(name,ctx);
    }});
    const app = express();
    app.use('/webhooks',(await import('../routes/webhook.mjs')).default);
    app.use(express.json(), (await import('../routes/billing.mjs')).default);
    hooks.deregister();
    const reset = async (plan='free') => {
      globalThis.starterFixture.retrieveFails = false;
      globalThis.starterFixture.chargeInvoice = undefined;
      globalThis.starterFixture.chargePaymentIntent = null;
      globalThis.starterFixture.invoicePayments = [];
      globalThis.starterFixture.subscriptions = [];
      globalThis.starterFixture.subscriptionListCalls = 0;
      globalThis.starterFixture.subscriptionListFails = false;
      await pool.query('TRUNCATE users, grants_log, webhook_events');
      await pool.query(`INSERT INTO users (id,email,name,stripe_customer_id,subscription_status,subscription_expires_at,starter_owned) VALUES ($1,$2,'Buyer','cus_test',$3,'2001-01-01',false)`,[id,email,plan]);
    };
    const account = async () => (await pool.query('SELECT * FROM users')).rows[0];
    const event = (overrides={}, price='price_once') => {
      const session={id:randomUUID(), mode:'payment',payment_status:'paid',customer:'cus_test',subscription:null,
        client_reference_id:id,metadata:{plan:'starter',userId:id},...overrides};
      sessions.set(session.id,{...session,line_items:{data:[{price:{id:price}}]}});
      return {id:randomUUID(),type:'checkout.session.completed',data:{object:session}};
    };
    const post = (evt,status=200) => {
      const payload=JSON.stringify(evt);
      const sig=Stripe.webhooks.generateTestHeaderString({payload,secret});
      return request(app).post('/webhooks/stripe').set('stripe-signature',sig).type('json').send(payload).expect(status);
    };
    await t.test('paid Starter clears old expiry; simultaneous and later duplicates grant once',async()=>{
      await reset(); const e=event(); await Promise.all([post(e),post(e)]);
      assert.equal((await post(e)).body.duplicate,true);
      const row=await account();assert.equal(row.subscription_status,'starter');assert.equal(row.subscription_expires_at,null);
      assert.equal((await pool.query('SELECT * FROM grants_log')).rowCount,1);
      assert.equal((await pool.query('SELECT * FROM webhook_events')).rowCount,1);
      assert.equal((await request(app).get('/subscription-status')).body.status,'active');
      await request(app).post('/checkout').send({plan:'starter'}).expect(400);
    });
    for(const [name,opts,price] of [
      ['unpaid',{payment_status:'unpaid'}],['unrelated price',{},'price_other'],['subscription price',{},'price_month'],
      ['metadata mismatch',{metadata:{plan:'pro',userId:id}}],['unknown metadata plan',{metadata:{plan:'other'}}],
    ]) await t.test(name+' never grants',async()=>{
      await reset();await post(event(opts,price));assert.equal((await account()).subscription_status,'free');
    });
    for(const plan of ['pro','elite']) await t.test('does not downgrade '+plan,async()=>{
      await reset(plan);await post(event());assert.equal((await account()).subscription_status,plan);
    });
    await t.test('missing price, failed lookup and unmatched buyer leave event retryable',async()=>{
      await reset();const e=event();const key=e.data.object.id;const verified=sessions.get(key);
      sessions.delete(key);await post(e,500);sessions.set(key,{...verified,line_items:null});await post(e,500);
      await post(event({client_reference_id:randomUUID(),metadata:{plan:'starter'},customer_email:email}),500);
      assert.equal((await account()).subscription_status,'free');assert.equal((await pool.query('SELECT * FROM webhook_events')).rowCount,0);
      sessions.set(key,verified);await post(e);assert.equal((await account()).subscription_status,'starter');
    });
    for (const [label,opts] of [['metadata',{client_reference_id:null}],['reference',{metadata:{}}],['customer',{client_reference_id:null,metadata:{}}]]) {
      await t.test('matches by '+label,async()=>{await reset();await post(event(opts));assert.equal((await account()).subscription_status,'starter')});
    }
    await t.test('email alone never grants Starter',async()=>{
      await reset();
      await pool.query(`UPDATE users SET stripe_customer_id = NULL`);
      await post(event({client_reference_id:null,metadata:{},customer:'cus_other',customer_details:{email}}),500);
      assert.equal((await account()).subscription_status,'free');
    });
    await t.test('monthly Pro checkout still grants Pro',async()=>{
      await reset();await post(event({mode:'subscription',subscription:'sub_test',metadata:{plan:'pro'},customer_details:{email}},'price_month'));
      assert.equal((await account()).subscription_status,'pro');
      assert.ok((await account()).subscription_expires_at);
    });
    await t.test('checkout stays retryable when the subscription period cannot be read',async()=>{
      await reset();
      globalThis.starterFixture.retrieveFails = true;
      await post(event({mode:'subscription',subscription:'sub_test',metadata:{plan:'pro'},customer_details:{email}},'price_month'), 500);
      assert.equal((await account()).subscription_status,'free');
      assert.equal((await pool.query('SELECT * FROM webhook_events')).rowCount,0);
      globalThis.starterFixture.retrieveFails = false;
    });
    await t.test('Starter checkout rejects tier=starter unless STARTER_CHECKOUT_ENABLED=true',async()=>{
      await reset();
      process.env.STARTER_CHECKOUT_ENABLED = 'false';
      const before = created.length;
      await request(app).post('/checkout').send({tier:'starter'}).expect(400);
      await request(app).post('/checkout').send({plan:'starter'}).expect(400);
      assert.equal(created.length, before);
      process.env.STARTER_CHECKOUT_ENABLED = 'true';
      await request(app).post('/checkout').send({tier:'starter'}).expect(200);
      assert.equal(created.at(-1).line_items[0].price,'price_once');
      process.env.STARTER_CHECKOUT_ENABLED = 'false';
    });
    await t.test('Elite checkout rejects unless ELITE_CHECKOUT_ENABLED=true',async()=>{
      await reset();
      process.env.ELITE_CHECKOUT_ENABLED = 'false';
      const before = created.length;
      await request(app).post('/checkout').send({plan:'elite',interval:'monthly'}).expect(400);
      await request(app).post('/checkout').send({tier:'elite',interval:'monthly'}).expect(400);
      assert.equal(created.length, before);
      process.env.ELITE_CHECKOUT_ENABLED = 'true';
      await request(app).post('/checkout').send({tier:'elite',interval:'monthly'}).expect(200);
      assert.equal(created.at(-1).line_items[0].price,'price_elite');
      process.env.ELITE_CHECKOUT_ENABLED = 'false';
    });
    await t.test('yearly Pro checkout uses the yearly price and the 7-day trial',async()=>{
      await reset();
      await request(app).post('/checkout').send({plan:'pro',interval:'yearly',autoRenewalConsent:true,termsVersion:'2026-12-30.1'}).expect(200);
      const s=created.at(-1);assert.equal(s.mode,'subscription');assert.equal(s.line_items[0].price,'price_year');assert.equal(s.subscription_data.trial_period_days,7);
      assert.equal(s.payment_method_collection,'always');
      assert.equal(globalThis.starterFixture.subscriptionListCalls, 1);
    });
    await t.test('Pro checkout returns 500 when the subscription list fails',async()=>{
      await reset();
      const before = created.length;
      globalThis.starterFixture.subscriptionListFails = true;
      await request(app).post('/checkout').send({plan:'pro',interval:'yearly',autoRenewalConsent:true,termsVersion:'2026-12-30.1'}).expect(500);
      assert.equal(created.length, before);
      globalThis.starterFixture.subscriptionListFails = false;
    });
    await t.test('Pro checkout still requires renewal consent and records it',async()=>{
      await reset();
      await request(app).post('/checkout').send({plan:'pro',interval:'yearly'}).expect(400);
      assert.equal(globalThis.starterFixture.subscriptionListCalls, 0);
      await request(app).post('/checkout').send({plan:'pro',interval:'yearly',autoRenewalConsent:true,termsVersion:'2026-12-30.1'}).expect(200);
      const row = await account();
      assert.ok(row.auto_renewal_consent_at);
      assert.equal(row.auto_renewal_terms_version, '2026-12-30.1');
    });
    await t.test('a 7-day trial reaches Stripe checkout and still requires a card',async()=>{
      await reset();
      const previousDays = process.env.PRO_TRIAL_DAYS;
      delete process.env.PRO_TRIAL_DAYS;
      process.env.PRO_TRIAL_END_DATE = '2000-01-01';
      await request(app).post('/checkout').send({plan:'pro',interval:'monthly',autoRenewalConsent:true,termsVersion:'2026-12-30.1'}).expect(200);
      process.env.PRO_TRIAL_DAYS = previousDays;
      const s=created.at(-1);
      assert.equal(s.mode,'subscription');
      assert.equal(s.line_items[0].price,'price_month');
      assert.equal(s.subscription_data.trial_period_days,7);
      assert.equal(s.payment_method_collection,'always');
    });
    const signed = (type, object, created = Math.floor(Date.now() / 1000)) => ({ id: randomUUID(), type, created, data: { object } });
    await t.test('trial_will_end sends one reminder and ignores a duplicate delivery',async()=>{
      await reset('pro');
      globalThis.starterFixture.reminders = [];
      const trialEnd = Math.floor(Date.now()/1000) + 3*86400;
      const evt = signed('customer.subscription.trial_will_end', {
        id: 'sub_trial', customer: 'cus_test', status: 'trialing', trial_end: trialEnd, cancel_at_period_end: false,
      });
      await post(evt);
      assert.equal(globalThis.starterFixture.reminders.length, 1);
      assert.equal(globalThis.starterFixture.reminders[0].to, email);
      assert.equal(globalThis.starterFixture.reminders[0].opts.trialEnd, trialEnd);
      assert.equal((await post(evt)).body.duplicate, true);
      assert.equal(globalThis.starterFixture.reminders.length, 1);
    });
    await t.test('failed invoice keeps Pro during past_due grace', async () => {
      await reset();
      await post(event({ mode: 'subscription', subscription: 'sub_test', metadata: { plan: 'pro' } }, 'price_month'));
      await post(signed('invoice.payment_failed', { id: 'in_fail', customer: 'cus_test', subscription: 'sub_test' }));
      const row = await account();
      assert.equal(row.subscription_status, 'pro');
      assert.equal(row.billing_flag, 'past_due');
      await post(signed('customer.subscription.updated', {
        id: 'sub_test', customer: 'cus_test', status: 'past_due', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      assert.equal((await account()).subscription_status, 'pro');
    });
    await t.test('Starter ownership survives Pro upgrade and cancel', async () => {
      await reset();
      await post(event());
      assert.equal((await account()).starter_owned, true);
      await post(event({ mode: 'subscription', subscription: 'sub_pro', metadata: { plan: 'pro' } }, 'price_month'));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).starter_owned, true);
      await post(signed('customer.subscription.deleted', {
        id: 'sub_pro', customer: 'cus_test', status: 'canceled', current_period_end: 2000000000,
      }));
      const row = await account();
      assert.equal(row.subscription_status, 'starter');
      assert.equal(row.starter_owned, true);
    });
    await t.test('full Pro refund holds access and keeps a Starter fallback active', async () => {
      await reset();
      await post(event());
      await post(event({ mode: 'subscription', subscription: 'sub_pro', metadata: { plan: 'pro' } }, 'price_month'));
      await post(signed('charge.refunded', { id: 'ch_pro_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_pro' }));
      const row = await account();
      assert.equal(row.subscription_status, 'starter');
      assert.match(row.billing_flag, /^refunded_hold:sub_pro:\d+$/);
      assert.equal(row.subscription_expires_at, null);
      await post(signed('customer.subscription.updated', {
        id: 'sub_pro', customer: 'cus_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      assert.equal((await account()).subscription_status, 'starter');
      await post(signed('invoice.paid', {
        id: 'in_repurchase', customer: 'cus_test', subscription: 'sub_new',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).stripe_subscription_id, 'sub_new');
      assert.equal((await account()).billing_flag, null);
      assert.ok(new Date((await account()).subscription_expires_at) > new Date());
      await post(signed('customer.subscription.updated', {
        id: 'sub_new', customer: 'cus_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).stripe_subscription_id, 'sub_new');
      await post(event({ mode: 'subscription', subscription: 'sub_new', metadata: { plan: 'pro' } }, 'price_month'));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).billing_flag, null);
      await post(signed('customer.subscription.deleted', {
        id: 'sub_pro', customer: 'cus_test', status: 'canceled', current_period_end: 2000000000,
      }));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).stripe_subscription_id, 'sub_new');
    });
    await t.test('repurchase invoice restores a current Pro expiry before checkout', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      await post(signed('charge.refunded', { id: 'ch_free_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_pro' }));
      const refunded = await account();
      assert.equal(refunded.subscription_status, 'free');
      assert.match(refunded.billing_flag, /^refunded_hold:sub_pro:\d+$/);
      assert.ok(refunded.subscription_expires_at);
      assert.notEqual(new Date(refunded.subscription_expires_at).getUTCFullYear(), 2033);
      await post(signed('invoice.paid', {
        id: 'in_free_repurchase', customer: 'cus_test', subscription: 'sub_new',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      const restored = await account();
      assert.equal(restored.subscription_status, 'pro');
      assert.equal(restored.stripe_subscription_id, 'sub_new');
      assert.equal(restored.billing_flag, null);
      assert.ok(new Date(restored.subscription_expires_at) > new Date());
      await post(signed('customer.subscription.deleted', {
        id: 'sub_pro', customer: 'cus_test', status: 'canceled', current_period_end: 2000000000,
      }));
      const afterOldCancel = await account();
      assert.equal(afterOldCancel.subscription_status, 'pro');
      assert.equal(afterOldCancel.stripe_subscription_id, 'sub_new');
      assert.ok(new Date(afterOldCancel.subscription_expires_at) > new Date());
    });
    await t.test('repurchase invoice reads the subscription from newer invoice payloads', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      await post(signed('customer.subscription.deleted', {
        id: 'sub_pro', customer: 'cus_test', status: 'canceled', current_period_end: 2000000000,
      }));
      const canceled = await account();
      assert.equal(canceled.subscription_status, 'free');
      assert.ok(canceled.subscription_expires_at);
      assert.notEqual(new Date(canceled.subscription_expires_at).getUTCFullYear(), 2033);
      await post(signed('invoice.paid', {
        id: 'in_parent_repurchase', customer: 'cus_test',
        parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_new' } },
        lines: { data: [{ pricing: { price_details: { price: 'price_month' } } }] },
      }));
      const restored = await account();
      assert.equal(restored.subscription_status, 'pro');
      assert.equal(restored.stripe_subscription_id, 'sub_new');
      assert.ok(new Date(restored.subscription_expires_at) > new Date());
    });
    await t.test('leftover sibling subscription cannot lift a refund hold', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      await post(signed('charge.refunded', { id: 'ch_sibling_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_pro' }));
      const refunded = await account();
      assert.equal(refunded.subscription_status, 'free');
      assert.match(refunded.billing_flag, /^refunded_hold:sub_pro:\d+$/);
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_old', status: 'active', current_period_end: 2000000000, created: 1700000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      await post(signed('customer.subscription.updated', {
        id: 'sub_old', customer: 'cus_test', status: 'active', created: 1700000000, current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      await post(signed('invoice.paid', {
        id: 'in_sibling', customer: 'cus_test', subscription: 'sub_old',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      const held = await account();
      assert.equal(held.subscription_status, 'free');
      assert.match(held.billing_flag, /^refunded_hold:sub_pro:\d+$/);
      assert.equal(held.stripe_subscription_id, 'sub_pro');
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('delayed refund uses Stripe time and leaves a newer repurchase alone', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      const refundedAt = Math.floor(Date.now() / 1000) - 120;
      const repurchaseCreated = refundedAt + 30;
      canceledSubscriptions.length = 0;
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_new', status: 'active', current_period_end: 2000000000, created: repurchaseCreated,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      await post(signed('charge.refunded', { id: 'ch_delayed_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_pro' }, refundedAt));
      assert.equal(canceledSubscriptions.includes('sub_new'), false);
      assert.match((await account()).billing_flag, new RegExp(`^refunded_hold:sub_pro:${refundedAt}$`));
      await post(signed('invoice.paid', {
        id: 'in_delayed_repurchase', customer: 'cus_test', subscription: 'sub_new',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      const restored = await account();
      assert.equal(restored.subscription_status, 'pro');
      assert.equal(restored.stripe_subscription_id, 'sub_new');
      assert.equal(restored.billing_flag, null);
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('refund cancels an older live subscription beyond the first list page', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      canceledSubscriptions.length = 0;
      globalThis.starterFixture.subscriptions = [
        ...Array.from({ length: 100 }, (_, index) => ({ id: `sub_canceled_${index}`, status: 'canceled', created: 1600000000 })),
        { id: 'sub_old_live', status: 'active', current_period_end: 2000000000, created: 1700000000 },
      ];
      await post(signed('charge.refunded', { id: 'ch_paged_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_pro' }));
      assert.equal(canceledSubscriptions.includes('sub_old_live'), true);
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('full refund stays retryable when the invoice subscription cannot be read', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      globalThis.starterFixture.invoiceSubscriptions = { in_missing: null };
      await post(signed('charge.refunded', { id: 'ch_missing_sub', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_missing' }));
      assert.equal((await account()).subscription_status, 'pro');
      globalThis.starterFixture.invoiceSubscriptions = {};
    });
    await t.test('dahlia refund without charge.invoice still cancels the subscription', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro', subscription_expires_at = '2033-05-18' WHERE id = $1`, [id]);
      globalThis.starterFixture.chargeInvoice = 'in_pro';
      canceledSubscriptions.length = 0;
      await post(signed('charge.refunded', {
        id: 'ch_dahlia', customer: 'cus_test', refunded: true, amount_refunded: 1299, payment_intent: 'pi_dahlia',
      }));
      const row = await account();
      assert.equal(row.subscription_status, 'free');
      assert.match(row.billing_flag, /^refunded_hold:sub_pro:\d+$/);
      assert.equal(canceledSubscriptions.includes('sub_pro'), true);
      globalThis.starterFixture.chargeInvoice = undefined;
    });
    await t.test('unresolvable refund invoice returns 200 and leaves Pro in place', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      globalThis.starterFixture.chargeInvoice = null;
      globalThis.starterFixture.chargePaymentIntent = null;
      await post(signed('charge.refunded', {
        id: 'ch_unresolved', customer: 'cus_test', refunded: true, amount_refunded: 1299,
      }));
      assert.equal((await account()).subscription_status, 'pro');
      globalThis.starterFixture.chargeInvoice = undefined;
    });
    await t.test('subscription update reads the item period end from newer payloads', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      await post(signed('customer.subscription.updated', {
        id: 'sub_pro', customer: 'cus_test', status: 'active',
        items: { data: [{ current_period_end: 2000000000, price: { id: 'price_month' } }] },
      }));
      const row = await account();
      assert.equal(row.subscription_status, 'pro');
      assert.ok(row.subscription_expires_at);
      assert.equal(new Date(row.subscription_expires_at).getUTCFullYear(), 2033);
    });
    await t.test('checkout refuses a second subscription when Stripe already has an active one', async () => {
      await reset('free');
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_live', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      const blocked = await request(app).post('/checkout').send({
        plan: 'pro', interval: 'monthly', autoRenewalConsent: true, termsVersion: '2026-12-30.1',
      }).expect(409);
      assert.equal(blocked.body.manageUrl, '/account/billing');
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('checkout sends a past due customer to the billing portal', async () => {
      await reset('free');
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_past_due', status: 'past_due', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      const redirected = await request(app).post('/checkout').send({
        plan: 'pro', interval: 'monthly', autoRenewalConsent: true, termsVersion: '2026-12-30.1',
      }).expect(200);
      assert.equal(redirected.body.url, 'https://example.invalid/portal');
      assert.equal(redirected.body.portal, true);
      await pool.query(`UPDATE users SET billing_flag = 'past_due', stripe_customer_id = 'cus_test' WHERE id = $1`, [id]);
      const withoutConsent = await request(app).post('/checkout').send({
        plan: 'pro', interval: 'monthly',
      }).expect(200);
      assert.equal(withoutConsent.body.url, 'https://example.invalid/portal');
      assert.equal(withoutConsent.body.portal, true);
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('checkout refuses a second subscription when Stripe already has an unpaid one', async () => {
      await reset('free');
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_unpaid', status: 'unpaid', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      const blocked = await request(app).post('/checkout').send({
        plan: 'pro', interval: 'monthly', autoRenewalConsent: true, termsVersion: '2026-12-30.1',
      }).expect(409);
      assert.equal(blocked.body.manageUrl, '/account/billing');
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('refund of an older invoice does not cancel the current subscription', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_new' WHERE id = $1`, [id]);
      canceledSubscriptions.length = 0;
      globalThis.starterFixture.invoiceSubscriptions = { in_old: 'sub_old' };
      await post(signed('charge.refunded', { id: 'ch_old_refund', customer: 'cus_test', refunded: true, amount_refunded: 1299, invoice: 'in_old' }));
      const row = await account();
      assert.equal(row.subscription_status, 'pro');
      assert.equal(row.stripe_subscription_id, 'sub_new');
      assert.deepEqual(canceledSubscriptions, []);
      globalThis.starterFixture.invoiceSubscriptions = {};
    });
    await t.test('Starter refund revokes the entitlement once', async () => {
      await reset();
      await post(event());
      const refund = signed('charge.refunded', { id: 'ch_refund', customer: 'cus_test', refunded: true, amount_refunded: 999, invoice: null });
      await post(refund);
      await post(refund);
      const row = await account();
      assert.equal(row.starter_owned, false);
      assert.equal(row.subscription_status, 'free');
    });
    await t.test('dispute revokes access until the dispute is won', async () => {
      await reset('pro');
      await post(signed('charge.dispute.created', { id: 'dp_1', customer: 'cus_test', charge: 'ch_1' }));
      assert.equal((await account()).subscription_status, 'free');
      assert.match((await account()).billing_flag, /^disputed:pro:0:dp_1$/);
      await post(signed('customer.subscription.updated', {
        id: 'sub_test', customer: 'cus_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      await post(signed('invoice.paid', {
        id: 'in_restore', customer: 'cus_test', subscription: 'sub_test',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      globalThis.starterFixture.subscriptions = [];
      assert.equal((await account()).subscription_status, 'free');
      assert.match((await account()).billing_flag, /^disputed:/);
      await post(signed('charge.dispute.closed', { id: 'dp_1', customer: 'cus_test', charge: 'ch_1', status: 'won' }));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).billing_flag, 'dispute_won:dp_1');
    });
    await t.test('won dispute stays restored if the created event arrives later', async () => {
      await reset('pro');
      await post(signed('charge.dispute.closed', { id: 'dp_late', customer: 'cus_test', charge: 'ch_late', status: 'won' }));
      await post(signed('charge.dispute.created', { id: 'dp_late', customer: 'cus_test', charge: 'ch_late' }));
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).billing_flag, 'dispute_won:dp_late');
    });
    await t.test('lost dispute keeps access revoked', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      canceledSubscriptions.length = 0;
      await post(signed('charge.dispute.created', { id: 'dp_2', charge: 'ch_2' }));
      await post(signed('charge.dispute.closed', { id: 'dp_2', charge: 'ch_2', status: 'lost' }));
      assert.equal((await account()).subscription_status, 'free');
      assert.equal((await account()).billing_flag, 'revoked');
      assert.deepEqual(canceledSubscriptions, ['sub_pro']);
      await post(signed('customer.subscription.updated', {
        id: 'sub_pro', customer: 'cus_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }));
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_pro', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_month' } }] },
      }];
      await post(signed('invoice.paid', {
        id: 'in_after_loss', customer: 'cus_test', subscription: 'sub_pro',
        lines: { data: [{ price: { id: 'price_month' } }] },
      }));
      globalThis.starterFixture.subscriptions = [];
      assert.equal((await account()).subscription_status, 'free');
      assert.equal((await account()).billing_flag, 'revoked');
    });
    await t.test('Starter dispute clears starter ownership until the dispute is won', async () => {
      await reset();
      await post(event());
      globalThis.starterFixture.chargeInvoice = null;
      await post(signed('charge.dispute.created', { id: 'dp_starter', charge: 'ch_starter' }));
      let row = await account();
      assert.equal(row.starter_owned, false);
      assert.equal(row.subscription_status, 'free');
      await post(signed('charge.dispute.closed', { id: 'dp_starter', charge: 'ch_starter', status: 'won' }));
      row = await account();
      assert.equal(row.starter_owned, true);
      assert.equal(row.subscription_status, 'starter');
      globalThis.starterFixture.chargeInvoice = 'in_1';
    });
    await t.test('async payment failure flags the buyer and does not grant Starter', async () => {
      await reset();
      await post(signed('checkout.session.async_payment_failed', {
        id: 'cs_async', mode: 'payment', customer: 'cus_test', client_reference_id: id, metadata: { plan: 'starter', userId: id },
      }));
      const row = await account();
      assert.equal(row.subscription_status, 'free');
      assert.equal(row.billing_flag, 'async_payment_failed');
    });
    await t.test('async payment success grants Starter', async () => {
      await reset();
      const e = event({ payment_status: 'paid' });
      e.type = 'checkout.session.async_payment_succeeded';
      await post(e);
      assert.equal((await account()).subscription_status, 'starter');
    });
    await t.test('Pro to Elite upgrade changes the existing subscription instead of opening a second one', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      process.env.ELITE_CHECKOUT_ENABLED = 'true';
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_pro', status: 'active', items: { data: [{ id: 'si_pro', price: { id: 'price_month' } }] },
      }];
      const before = created.length;
      const upgraded = await request(app).post('/checkout').send({ plan: 'elite', interval: 'monthly' }).expect(200);
      assert.equal(created.length, before);
      assert.equal(updatedSubscriptions.at(-1).id, 'sub_pro');
      assert.equal(updatedSubscriptions.at(-1).args.items[0].price, 'price_elite');
      assert.equal(updatedSubscriptions.at(-1).args.proration_behavior, 'always_invoice');
      assert.equal(updatedSubscriptions.at(-1).args.payment_behavior, 'pending_if_incomplete');
      assert.match(upgraded.body.url, /\/account\/billing\?elite=pending/);
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await account()).billing_flag, 'elite_upgrade_pending');
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_pro', status: 'active', current_period_end: 2000000000,
        items: { data: [{ id: 'si_elite', price: { id: 'price_elite' } }] },
      }];
      await post(signed('customer.subscription.updated', {
        id: 'sub_pro', customer: 'cus_test', status: 'active', current_period_end: 2000000000,
        items: { data: [{ price: { id: 'price_elite' } }] },
      }));
      assert.equal((await account()).subscription_status, 'elite');
      await post(signed('invoice.paid', {
        id: 'in_elite_upgrade', customer: 'cus_test', subscription: 'sub_pro',
        lines: { data: [
          { amount: -400, proration: true, price: { id: 'price_month' } },
          { amount: 900, proration: true, price: { id: 'price_elite' } },
          { amount: 2999, proration: false, price: { id: 'price_elite' } },
        ] },
      }));
      assert.equal((await account()).subscription_status, 'elite');
      process.env.ELITE_CHECKOUT_ENABLED = 'false';
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('proration invoice with a Pro credit first does not downgrade paid Elite', async () => {
      await reset('elite');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_elite' WHERE id = $1`, [id]);
      globalThis.starterFixture.subscriptions = [{
        id: 'sub_elite', status: 'active', current_period_end: 2000000000,
        items: { data: [{ id: 'si_elite', price: { id: 'price_elite' } }] },
      }];
      await post(signed('invoice.paid', {
        id: 'in_proration', customer: 'cus_test', subscription: 'sub_elite',
        lines: { data: [
          { amount: -650, proration: true, price: { id: 'price_month' } },
          { amount: 1200, proration: true, price: { id: 'price_elite' } },
          { amount: 2999, proration: false, price: { id: 'price_elite' } },
        ] },
      }));
      assert.equal((await account()).subscription_status, 'elite');
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('Elite checkout webhook cancels a leftover Pro subscription', async () => {
      await reset('pro');
      await pool.query(`UPDATE users SET stripe_subscription_id = 'sub_pro' WHERE id = $1`, [id]);
      canceledSubscriptions.length = 0;
      globalThis.starterFixture.subscriptions = [
        { id: 'sub_pro', status: 'active', current_period_end: 2000000000 },
        { id: 'sub_elite', status: 'active', current_period_end: 2000000000 },
      ];
      await post(event({ mode: 'subscription', subscription: 'sub_elite', metadata: { plan: 'elite' } }, 'price_elite'));
      assert.equal((await account()).subscription_status, 'elite');
      assert.deepEqual(canceledSubscriptions, ['sub_pro']);
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('failed leftover cancel stays retryable and does not mark the event processed', async () => {
      await reset('pro');
      canceledSubscriptions.length = 0;
      cancelFailures = 1;
      globalThis.starterFixture.subscriptions = [
        { id: 'sub_pro', status: 'active', current_period_end: 2000000000 },
        { id: 'sub_elite', status: 'active', current_period_end: 2000000000 },
      ];
      const eliteCheckout = event({ mode: 'subscription', subscription: 'sub_elite', metadata: { plan: 'elite' } }, 'price_elite');
      await post(eliteCheckout, 500);
      assert.equal((await account()).subscription_status, 'pro');
      assert.equal((await pool.query('SELECT * FROM webhook_events')).rowCount, 0);
      await post(eliteCheckout);
      assert.equal((await account()).subscription_status, 'elite');
      assert.deepEqual(canceledSubscriptions, ['sub_pro']);
      globalThis.starterFixture.subscriptions = [];
    });
    await t.test('Elite onboarding API rejects accounts that are not active Elite', async () => {
      await reset('pro');
      await request(app).get('/elite-onboarding').expect(403);
      await reset('elite');
      await request(app).get('/elite-onboarding').expect(200);
      await pool.query(`UPDATE users SET billing_flag = 'revoked' WHERE id = $1`, [id]);
      await request(app).get('/elite-onboarding').expect(403);
    });
  } finally {
    await pool.end();run('pg_ctl','-D',dir+'/db','-m','fast','-w','stop');
    delete globalThis.starterFixture;
  }
});

test('Starter grants 25 messages including turns used before upgrading that day', () => {
  const reserve = createChatQuota({});
  assert.equal(reserve({userId:id}), null);
  const buyer = {userId:id, plan:'starter'};
  for (let i=1; i<25; i++) assert.equal(reserve(buyer), null);
  assert.equal(reserve(buyer).error,'starter_limit');
});
