import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const phase = process.argv[2];
assert(['prepare', 'verify'].includes(phase));
const require = createRequire(path.join(root, 'repo/package.json'));
const { Client } = require('pg');
const express = require('express');
const cookieParser = require('cookie-parser');
const config = JSON.parse(await fs.readFile(path.join(root, 'runtime/connection.json'), 'utf8'));
const ca = await fs.readFile(path.join(root, 'runtime/server.crt'), 'utf8');
const ssl = { ca, rejectUnauthorized: true };
const database = 'mmhb_atomic_restart';
const admin = new Client({ ...config, ssl });
await admin.connect();
if (phase === 'prepare') {
  const found = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database]);
  if (!found.rowCount) await admin.query(`CREATE DATABASE ${database}`);
}
await admin.end();
const observer = new Client({ ...config, database, ssl });
await observer.connect();
assert.equal((await observer.query('SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()')).rows[0].ssl, true);
if (phase === 'prepare') {
  const statements = (await fs.readFile(path.join(root, 'repo/server/db/schema.canonical.sql'), 'utf8')).split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean);
  for (const statement of statements) await observer.query(statement);
}
const databaseUrl = new URL(`postgresql://${config.host}:${config.port}/${database}`);
databaseUrl.username = config.user;
databaseUrl.password = config.password;
Object.assign(process.env, {
  DATABASE_URL: databaseUrl.href, DATABASE_SSL: 'true', DATABASE_SSL_CA_PEM: ca,
  JWT_SECRET: 'mmhb-isolated-restart-fixture-secret-only-20261110', NODE_ENV: 'test', LOG_LEVEL: 'error',
  DOTENV_CONFIG_PATH: path.join(root, 'runtime/absent.env'),
});
const importRepo = name => import(pathToFileURL(path.join(root, 'repo', name)).href);
const { default: auth } = await importRepo('server/routes/auth.mjs');
const { pool } = await importRepo('server/db/client.mjs');
const { csrfProtection } = await importRepo('server/security/csrf.mjs');
const app = express();
app.use(express.json(), cookieParser(), csrfProtection);
app.use('/api/auth', auth);
const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const origin = `http://127.0.0.1:${server.address().port}`;
const statePath = path.join(root, 'runtime/restart-private-state.json');
const receiptPath = path.join(root, 'qualification/restart.json');
const source = {};
for (const name of ['server/routes/auth.mjs', 'server/services/refreshTokens.service.mjs']) {
  source[name] = createHash('sha256').update(await fs.readFile(path.join(root, 'repo', name))).digest('hex');
}
async function call(route, body, cookie, token) {
  const headers = { Origin: origin, 'Sec-Fetch-Site': 'same-origin' };
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(origin + '/api/auth/' + route, { method: route === 'me' ? 'GET' : 'POST', headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) });
  const data = await res.json();
  const setCookie = res.headers.getSetCookie().find(value => value.startsWith('refresh_token='));
  return { status: res.status, data, cookie: setCookie?.split(';', 1)[0] };
}
async function count(userId) {
  const q = await observer.query('SELECT (SELECT count(*)::int FROM users WHERE id=$1) AS users, (SELECT count(*)::int FROM refresh_tokens WHERE user_id=$1) AS refresh', [userId]);
  return q.rows[0];
}
let receipt;
try {
  if (phase === 'prepare') {
    const email = `mmhb-native-restart-${randomUUID()}@example.invalid`;
    const password = `Fixture-only-${randomUUID()}`;
    const registration = await call('register', { email, password });
    assert.equal(registration.status, 200);
    const login = await call('login', { email, password });
    assert.equal(login.status, 200);
    const rotation = await call('refresh', undefined, registration.cookie);
    assert.equal(rotation.status, 200);
    const logout = await call('logout', undefined, rotation.cookie);
    assert.equal(logout.status, 200);
    const userId = registration.data.user.id;
    assert.deepEqual(await count(userId), { users: 1, refresh: 1 });
    await fs.writeFile(statePath, JSON.stringify({ userId, predecessor: registration.cookie, revokedSuccessor: rotation.cookie, unrelated: login.cookie, source }), { mode: 0o600 });
    receipt = { schema: 'MMHB_NATIVE_RESTART_V1', source, prepared: { statuses: [registration.status, login.status, rotation.status, logout.status], durable: await count(userId) }, verified: null };
  } else {
    const state = JSON.parse(await fs.readFile(statePath, 'utf8'));
    assert.deepEqual(source, state.source);
    receipt = JSON.parse(await fs.readFile(receiptPath, 'utf8'));
    const before = await count(state.userId);
    assert.deepEqual(before, { users: 1, refresh: 1 });
    const predecessor = await call('refresh', undefined, state.predecessor);
    const successor = await call('refresh', undefined, state.revokedSuccessor);
    assert.equal(predecessor.status, 409);
    assert.equal(successor.status, 409);
    assert(!predecessor.data.token && !successor.data.token);
    const unrelated = await call('refresh', undefined, state.unrelated);
    assert.equal(unrelated.status, 200);
    assert.equal(unrelated.data.user.id, state.userId);
    const profile = await call('me', undefined, undefined, unrelated.data.token);
    assert.equal(profile.status, 200);
    assert.equal(profile.data.user.id, state.userId);
    const after = await count(state.userId);
    assert.deepEqual(after, before);
    receipt.verified = { postgresql_restarted: true, node_process_restarted: true, durable_before: before, predecessor_refresh: predecessor.status, revoked_successor_refresh: successor.status, independent_session_refresh: unrelated.status, profile: profile.status, durable_after: after };
  }
  await fs.writeFile(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
  console.log(JSON.stringify(receipt));
} finally {
  await new Promise(resolve => server.close(resolve));
  await pool.end();
  await observer.end();
}
