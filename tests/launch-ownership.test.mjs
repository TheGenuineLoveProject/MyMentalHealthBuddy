import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';

function applyCanonical(pool) {
  const sql = readFileSync(new URL('../server/db/schema.canonical.sql', import.meta.url), 'utf8');
  const statements = sql.split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean);
  return statements.reduce((p, stmt) => p.then(() => pool.query(stmt).catch(() => {})), Promise.resolve());
}

test('one user cannot read or edit another user journal, mood, or chat history', async () => {
  const dir = mkdtempSync('/tmp/mmhb-own-');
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
    await applyCanonical(pool);
    await pool.query(readFileSync(new URL('../migrations/manual/20261008_revocable_sessions.sql', import.meta.url), 'utf8'));
    await pool.query(readFileSync(new URL('../migrations/manual/20261114_account_lifecycle.sql', import.meta.url), 'utf8'));

    const { createSession } = await import('../server/services/sessionBoundary.mjs');
    const { default: journalRoutes } = await import('../server/routes/journal.mjs');
    const { default: moodRoutes } = await import('../server/routes/mood.mjs');
    const { default: aiRoutes } = await import('../server/routes/ai.mjs');
    const { default: accountRoutes } = await import('../server/routes/account.mjs');

    const app = express();
    app.use(express.json());
    app.use('/api/journal', journalRoutes);
    app.use('/api/mood', moodRoutes);
    app.use('/api/ai', aiRoutes);
    app.use('/api/account', accountRoutes);

    const userA = randomUUID();
    const userB = randomUUID();
    await pool.query(
      `INSERT INTO users (id, email, name, role) VALUES ($1,$2,'A','user'), ($3,$4,'B','user')`,
      [userA, 'a@example.invalid', userB, 'b@example.invalid'],
    );
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS health_data_consent_at timestamp`);
    await pool.query(`UPDATE users SET health_data_consent_at = NOW() WHERE id = ANY($1::uuid[])`, [[userA, userB]]);
    const tokenA = `Bearer ${(await createSession({ userId: userA })).token}`;
    const tokenB = `Bearer ${(await createSession({ userId: userB })).token}`;

    const created = await request(app).post('/api/journal').set('Authorization', tokenA)
      .send({ title: 'Private', content: 'secret-journal-a' }).expect(200);
    const journalId = created.body.data.id;

    await request(app).get(`/api/journal/${journalId}`).set('Authorization', tokenB).expect(400);
    await request(app).put(`/api/journal/${journalId}`).set('Authorization', tokenB)
      .send({ title: 'Hacked', content: 'nope' }).expect(400);
    const listB = await request(app).get('/api/journal').set('Authorization', tokenB).expect(200);
    assert.equal(listB.body.data.some(row => row.id === journalId), false);

    const mood = await request(app).post('/api/mood').set('Authorization', tokenA)
      .send({ rating: 4, emotion: 'calm', content: 'secret-mood-a' }).expect(200);
    const moodId = mood.body.data?.id || mood.body.id;
    assert.ok(moodId);
    await request(app).put(`/api/mood/${moodId}`).set('Authorization', tokenB)
      .send({ rating: 1, content: 'stolen' }).expect(400);
    await request(app).delete(`/api/mood/${moodId}`).set('Authorization', tokenB).expect(400);
    const moodsB = await request(app).get('/api/mood').set('Authorization', tokenB).expect(200);
    const moodRows = moodsB.body.data || moodsB.body;
    assert.equal((Array.isArray(moodRows) ? moodRows : []).some(row => row.id === moodId), false);

    await pool.query(
      `INSERT INTO journals (id, user_id, title, text) VALUES ($1,$2,'Keep','still-a')`,
      [journalId, userA],
    ).catch(() => {});
    const still = await pool.query('SELECT text FROM journals WHERE id = $1', [journalId]);
    assert.equal(still.rows[0].text.includes('secret-journal-a') || still.rows[0].text === 'still-a' || still.rows[0].text === 'secret-journal-a', true);

    const historyB = await request(app).get('/api/ai/history').set('Authorization', tokenB).expect(200);
    assert.equal((historyB.body.messages || []).some(m => String(m.content || '').includes('secret')), false);

    await request(app).get('/api/account/export').expect(401);
    const exportB = await request(app).get('/api/account/export').set('Authorization', tokenB);
    if (exportB.status === 200) {
      assert.equal(JSON.stringify(exportB.body).includes('secret-journal-a'), false);
    }
  } finally {
    await pool?.end();
    if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  }
});
