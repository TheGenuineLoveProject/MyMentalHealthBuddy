// Run with node --test tests/contact-isolated.test.mjs. No configured DB or email.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';

test('contact form and administrator inbox on private PostgreSQL', async t => {
  const dir = mkdtempSync('/tmp/mmhb-contact-');
  const env = { HOME: dir, PATH: process.env.PATH, LC_ALL: 'C' };
  const run = (command, args) => execFileSync(command, args, { env, cwd: dir, stdio: 'pipe' });
  let started = false, pool;
  const data = `${dir}/db`;
  try {
    run('initdb', ['-D', data, '-U', 'fixture', '-A', 'trust', '--encoding=UTF8']);
    run('pg_ctl', ['-D', data, '-l', `${dir}/postgres.log`, '-o', `-h '' -k ${dir}`, '-w', 'start']);
    started = true;
    Object.assign(process.env, {
      DOTENV_CONFIG_PATH: '/dev/null', NODE_ENV: 'test', DATABASE_SSL: 'false',
      DATABASE_URL: `postgresql://fixture@localhost/postgres?host=${encodeURIComponent(dir)}`,
      JWT_SECRET: randomUUID(), AUTH_SESSION_MAINTENANCE: 'false',
      RESEND_API_KEY: 'fixture-only', RESEND_FROM_EMAIL: 'team@example.invalid', CONTACT_NOTIFY_EMAIL: '',
    });
    const mail = [];
    let failure = false;
    t.mock.method(globalThis, 'fetch', async (_url, options) => {
      mail.push(JSON.parse(options.body));
      return Response.json(failure ? { name: 'failed', message: 'fixture' } : { id: 'receipt' }, { status: failure ? 422 : 200 });
    });
    ({ pool } = await import('../server/db/client.mjs'));
    assert.equal(pool.options.connectionString, process.env.DATABASE_URL);
    assert.equal((await pool.query('SHOW unix_socket_directories')).rows[0].unix_socket_directories, dir);
    const { default: contact, listContactMessages } = await import('../server/routes/contact.mjs');
    const { administratorNamespaceGuard } = await import('../server/middleware/adminAccess.mjs');
    const { createSession } = await import('../server/services/sessionBoundary.mjs');
    const app = express();
    app.use(express.json());
    app.use('/api/contact', contact);
    app.use('/api/admin', administratorNamespaceGuard);
    const inbox = '/api/admin/contact-messages';
    app.get(inbox, listContactMessages);
    const post = data => request(app).post('/api/contact').send(data);
    const entry = { name: 'Test', email: 'sender@example.org', message: '  <b>Test</b>\nsecond line ✓\n' };
    await t.test('unavailable storage never reports success or notifies', async () => {
      const r = await post(entry).expect(503);
      assert.equal(r.body.ok, false);
      assert.equal(mail.length, 0);
    });
    const sql = name => readFileSync(new URL(`../migrations/manual/${name}.sql`, import.meta.url), 'utf8');
    await pool.query(sql('20261229_contact_messages'));
    await pool.query(sql('20261008_revocable_sessions'));
    await pool.query('CREATE TABLE users (id uuid PRIMARY KEY, email text, role text)');
    const user = randomUUID(), admin = randomUUID();
    await pool.query("INSERT INTO users VALUES ($1,'a@example.invalid','user'),($2,'b@example.invalid','admin')", [user,admin]);
    const bearer = async id => `Bearer ${(await createSession({ userId: id })).token}`;
    const auth = await bearer(admin);
    const read = () => request(app).get(inbox).set('Authorization',auth);
    await t.test('guest and ordinary account denied; verified admin sees empty inbox', async () => {
      await request(app).get(inbox).expect(401);
      await request(app).get(inbox).set('Authorization', await bearer(user)).expect(403);
      assert.deepEqual((await read().expect(200)).body.messages, []);
    });
    await t.test('required fields, validation and no email for invalid input', async () => {
      await post({ ...entry, email: 'invalid' }).expect(400);
      await post({ ...entry, message: '  ' }).expect(400);
      assert.equal(mail.length, 0);
    });
    await t.test('confirmed save, exact content, fallback recipient and reply address', async () => {
      await post(entry).expect(201, { ok: true, saved: true });
      assert.equal(mail.length, 1);
      assert.ok([mail[0].to].flat().includes('positivetalkspace@gmail.com'));
      assert.equal(mail[0].from, 'team@example.invalid');
      assert.equal(mail[0].reply_to, entry.email);
      assert.ok(mail[0].text.endsWith(entry.message));
      assert.equal(mail[0].html, undefined);
    });
    await t.test('provider rejection does not undo save; override and newest-first protected reads', async () => {
      process.env.CONTACT_NOTIFY_EMAIL = 'inbox@example.invalid';
      failure = true;
      await post({ ...entry, subject: 'Legacy', message: 'Support' }).expect(201, { ok: true, saved: true });
      assert.ok([mail[1].to].flat().includes('inbox@example.invalid'));
      await pool.query(sql('20261229_contact_messages'));
      const r = await read().expect(200);
      assert.match(r.headers['cache-control'], /no-store/);
      assert.deepEqual(r.body.messages.map(m => m.message), ['Subject: Legacy\n\nSupport', entry.message]);
      const exchanged = await createSession({ kind: 'exchanged_admin' });
      await request(app).get(inbox).set('x-admin-session',exchanged.token).expect(200);
      await pool.query("UPDATE users SET role='user' WHERE id=$1", [admin]);
      await read().expect(403);
    });
    await t.test('sixth request blocked with no third save or notification', async () => {
      await post(entry).expect(429);
      assert.equal(mail.length, 2);
      assert.equal((await pool.query('SELECT id FROM contact_messages')).rowCount, 2);
    });
  } finally {
    await pool?.end();
    if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  }
});
