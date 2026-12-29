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
const fixture = {
  webhooks: Stripe.webhooks,
  subscriptions: { list: async () => ({ data: [] }) },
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
  run('pg_ctl','-D',dir+'/db','-l',dir+'/pg.log','-o',`-k ${dir} -c listen_addresses=''`,'-w','start');
  const pool = new pg.Pool({host:dir,user:'fixture',database:'postgres',port:5432,ssl:false});
  try {
    await pool.query(`CREATE TABLE users (id uuid PRIMARY KEY, email text UNIQUE, stripe_customer_id text,
      subscription_status text, subscription_expires_at timestamp, updated_at timestamp);
      CREATE TABLE webhook_events (id text PRIMARY KEY, event_type text, status text, processed_at timestamptz);
      CREATE TABLE grants_log (id uuid);
      CREATE FUNCTION tally() RETURNS trigger AS $$ BEGIN INSERT INTO grants_log VALUES (NEW.id); RETURN NEW; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER tally AFTER UPDATE ON users FOR EACH ROW EXECUTE FUNCTION tally()`);
    const db = drizzle(pool);
    Object.assign(process.env, { STRIPE_SECRET_KEY:'synthetic', STRIPE_WEBHOOK_SECRET:secret,
      STRIPE_PRICE_STARTER:'price_once', STRIPE_PRICE_PRO_MONTHLY:'price_month',
      ELITE_CHECKOUT_ENABLED:'false', STARTER_CHECKOUT_ENABLED:'true', PRO_TRIAL_DAYS:'90', PRO_TRIAL_END_DATE:'2099-01-01', APP_BASE_URL:'https://example.invalid' });
    globalThis.starterFixture = { db, fixture, id };
    const mocks = {
      'stripe': 'export default class { constructor(){return globalThis.starterFixture.fixture} }',
      '../db/client.mjs': 'export const db=globalThis.starterFixture.db; export default db',
      '../middleware/auth.mjs': 'export function requireAuth(req,res,next){ req.dbUserId=globalThis.starterFixture.id; next() }',
      '../services/email.mjs': 'export async function sendUpgradeConfirmation(){} export async function sendCancellationAcknowledgment(){} export async function sendTrialEndingReminder(){}',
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
      await pool.query('TRUNCATE users, grants_log, webhook_events');
      await pool.query(`INSERT INTO users VALUES ($1,$2,'cus_test',$3,'2001-01-01',NULL)`,[id,email,plan]);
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
    for (const [label,opts] of [['metadata',{client_reference_id:null}],['reference',{metadata:{}}],['email',{client_reference_id:null,metadata:{},customer_details:{email}}]]) {
      await t.test('matches by '+label,async()=>{await reset();await post(event(opts));assert.equal((await account()).subscription_status,'starter')});
    }
    await t.test('monthly Pro checkout still grants Pro',async()=>{
      await reset();await post(event({mode:'subscription',subscription:'sub_test',metadata:{plan:'pro'},customer_details:{email}},'price_month'));
      assert.equal((await account()).subscription_status,'pro');
    });
    await t.test('Starter checkout uses server price, one-time mode, account identity and no trial',async()=>{
      await reset();await request(app).post('/checkout').send({plan:'starter',userId:'ignored'}).expect(200);
      const s=created.at(-1);assert.equal(s.mode,'payment');assert.equal(s.line_items[0].price,'price_once');
      assert.equal(s.metadata.plan,'starter');assert.equal(s.metadata.userId,id);assert.equal(s.client_reference_id,id);assert.equal(s.subscription_data,undefined);
      for(const body of [{plan:'elite'},{plan:'starter',priceId:'price_month'},{plan:'starter',interval:'yearly'},{plan:'pro',interval:'yearly'}]) await request(app).post('/checkout').send(body).expect(400);
      assert.equal(created.length,1);
    });
    await t.test('monthly Pro checkout retains its opt-in trial',async()=>{
      await request(app).post('/checkout').send({plan:'pro',interval:'monthly'}).expect(200);
      const s=created.at(-1);assert.equal(s.mode,'subscription');assert.equal(s.line_items[0].price,'price_month');assert.equal(s.subscription_data.trial_period_days,90);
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
