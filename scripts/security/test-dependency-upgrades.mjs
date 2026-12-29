import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import express from 'express';
import request from 'supertest';
import { minimatch, Minimatch } from 'minimatch';
import { z } from 'zod';
import { loginSchema, createMoodSchema, createJournalSchema } from '../../server/validation/schemas.mjs';

// No application startup, credentials, database, or provider calls.
test('Express parses JSON and compressed JSON after the parser upgrade', async () => {
  const app = express();
  app.use(express.json());
  app.post('/', (req, res) => res.json(req.body));
  await request(app).post('/').send({ ok: true }).expect(200, { ok: true });
  await request(app).post('/')
    .set('Content-Type', 'application/json')
    .set('Content-Encoding', 'gzip')
    .serialize(body => body)
    .send(gzipSync('{"ok":true}'))
    .expect(200, { ok: true });
});

test('invalid trailing compressed bytes do not crash the request parser', async () => {
  const app = express();
  app.use(express.json());
  app.post('/', (req, res) => res.json(req.body));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ rejected: true }));
  await request(app).post('/')
    .set('Content-Type', 'application/json')
    .set('Content-Encoding', 'gzip')
    .serialize(body => body)
    .send(Buffer.concat([gzipSync('{"ok":true}'), Buffer.from('not a gzip frame')]))
    .expect(400, { rejected: true });
  await new Promise(resolve => setTimeout(resolve, 50));
  await request(app).post('/').send({ alive: true }).expect(200, { alive: true });
});

test('the upgraded schema validator preserves application validation', () => {
  assert(loginSchema.safeParse({ email: 'synthetic@example.invalid', password: 'test' }).success);
  assert(!loginSchema.safeParse({ email: 'not-an-email', password: '' }).success);
  assert(createMoodSchema.safeParse({ rating: 7, activities: ['walking'] }).success);
  assert(!createMoodSchema.safeParse({ rating: 11 }).success);
  assert(createJournalSchema.safeParse({ title: 'Test', content: 'Synthetic entry' }).success);
  assert(!createJournalSchema.safeParse({ title: '', content: '' }).success);
  const result = z.array(z.number()).max(2).safeParse(['invalid', 'invalid', 'invalid']);
  assert.equal(result.success, false);
});

test('glob consumers retain the minimatch API after the security override', () => {
  assert(minimatch('server/routes/test.mjs', '**/*.{mjs,js}'));
  assert(new Minimatch('server/**').match('server/routes/test.mjs'));
  assert(!minimatch('.private', '*'));
  // Resolve from the real nodemon consumer, not only the top-level package.
  const consumer = createRequire(import.meta.resolve('nodemon'));
  assert(consumer('minimatch').minimatch('server/app.mjs', '**/*.mjs'));
});
