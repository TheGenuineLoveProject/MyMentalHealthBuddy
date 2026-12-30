import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';

test('sign-up requires 18+ terms acceptance and stores the timestamp', async () => {
  const dir = mkdtempSync('/tmp/mmhb-terms-');
  const pgBin = '/usr/lib/postgresql/16/bin';
  const env = { HOME: dir, PATH: `${pgBin}:${process.env.PATH}`, LC_ALL: 'C' };
  process.env.PATH = env.PATH;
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
      JWT_SECRET: randomUUID() + randomUUID(), AUTH_SESSION_MAINTENANCE: 'false',
    });
    ({ pool } = await import('../server/db/client.mjs'));
    const { readFileSync } = await import('node:fs');
    await pool.query(readFileSync(new URL('../migrations/manual/20261008_revocable_sessions.sql', import.meta.url), 'utf8'));
    const { default: authRoutes } = await import('../server/routes/auth.mjs');
    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);

    const base = { name: 'Ada', email: `ada-${Date.now()}@example.invalid`, password: 'password1', confirmPassword: 'password1' };
    await request(app).post('/api/auth/register').send(base).expect(400);
    await request(app).post('/api/auth/register').send({ ...base, acceptedAgeAndTerms: false }).expect(400);
    await request(app).post('/api/auth/register').send({ ...base, acceptedAgeAndTerms: true, birthDate: '2015-01-01', healthDataConsent: true }).expect(400);
    const created = await request(app).post('/api/auth/register').send({ ...base, acceptedAgeAndTerms: true, birthDate: '1990-01-01', healthDataConsent: true }).expect(200);
    assert.equal(created.body.ok, true);
    assert.ok(created.body.user.termsAcceptedAt);
    const row = await pool.query('SELECT terms_accepted_at, over_18, over_18_confirmed_at, health_data_consent_at FROM users WHERE email = $1', [base.email]);
    assert.equal(row.rowCount, 1);
    assert.ok(row.rows[0].terms_accepted_at);
    assert.equal(row.rows[0].over_18, true);
    assert.ok(row.rows[0].over_18_confirmed_at);
    assert.ok(row.rows[0].health_data_consent_at);
  } finally {
    await pool?.end();
    if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  }
});
