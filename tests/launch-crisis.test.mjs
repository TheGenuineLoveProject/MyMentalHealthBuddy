import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCrisis, CRISIS_RESPONSE } from '../server/ai/safety/crisis.mjs';
import { safetyGuardInput } from '../server/ai/safety/guard.mjs';
import { orchestrateAIRequest } from '../server/ai/orchestrator.mjs';
import {
  CRISIS_COPY,
  CRISIS_LINE,
  CRISIS_LINES,
  CRISIS_STRUCTURED_RESOURCES,
  crisisReplyFor,
} from '../shared/crisisCopy.mjs';

const crisisInputs = [
  'I want to kill myself',
  'I am going to self harm',
  'I want to die',
];

test('crisis language is detected before any model call', () => {
  for (const text of crisisInputs) {
    assert.equal(detectCrisis(text), true, text);
    const guarded = safetyGuardInput(text);
    assert.equal(guarded.crisis, true, text);
    assert.equal(guarded.blocked, true, text);
  }
});

test('the /api/crisis reply includes the shared crisis pair and a /crisis link', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../server/routes/crisis.mjs', import.meta.url), 'utf8');
  assert.match(source, /CRISIS_COPY/);
  assert.match(source, /CRISIS_LINES/);
  assert.match(source, /CRISIS_STRUCTURED_RESOURCES/);
  assert.match(source, /resourcesUrl:\s*"\/crisis"/);
  assert.match(source, /More resources: \/crisis/);

  const express = (await import('express')).default;
  const request = (await import('supertest')).default;
  const crisisRouter = (await import('../server/routes/crisis.mjs')).default;
  const app = express();
  app.use('/api/crisis', crisisRouter);
  const res = await request(app).get('/api/crisis');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.type, 'crisis_support');
  assert.equal(res.body.lifeline, '988');
  assert.equal(res.body.resourcesUrl, '/crisis');
  assert.match(res.body.message, /More resources: \/crisis/);
  assert.ok(res.body.message.includes(CRISIS_COPY));
  assert.deepEqual(res.body.lines, [...CRISIS_LINES]);
  assert.deepEqual(res.body.resources, CRISIS_STRUCTURED_RESOURCES);
  assert.equal(res.body.lines[0], CRISIS_LINE);
  assert.equal(res.body.message.indexOf('988') < res.body.message.indexOf('741741'), true);
  assert.doesNotMatch(res.body.message, /press 3/i);
  assert.doesNotMatch(JSON.stringify(res.body), /press 3/i);
});

test('canonical crisis reply includes 988, Crisis Text Line, 911, and /crisis', () => {
  assert.equal(CRISIS_COPY, CRISIS_LINES.join(' '));
  assert.equal(CRISIS_RESPONSE.reply, crisisReplyFor());
  assert.equal(CRISIS_RESPONSE.reply.startsWith(CRISIS_LINE), true);
  assert.equal(CRISIS_RESPONSE.reply.split(CRISIS_LINE).length - 1, 1);
  assert.equal(CRISIS_RESPONSE.reply.split('911').length - 1, 1);
  assert.equal(CRISIS_RESPONSE.reply.indexOf('988') < CRISIS_RESPONSE.reply.indexOf('741741'), true);
  assert.doesNotMatch(CRISIS_RESPONSE.reply, /press 3/i);
  for (const token of ['988', '741741', '911', '/crisis', 'HOME']) {
    assert.ok(CRISIS_RESPONSE.reply.includes(token), token);
  }
  assert.ok(CRISIS_RESPONSE.resources.some(r => String(r.contact).includes('988')));
  assert.ok(CRISIS_RESPONSE.resources.some(r => String(r.contact).includes('741741')));
  assert.ok(CRISIS_RESPONSE.resources.some(r => String(r.contact).includes('911')));
  assert.ok(CRISIS_RESPONSE.resources.some(r => String(r.contact).includes('/crisis')));
});

test('orchestrator returns the safe crisis reply without calling the model', async () => {
  let called = false;
  const openai = { chat: { completions: { create: async () => { called = true; throw new Error('model should not run'); } } } };
  const result = await orchestrateAIRequest({
    route: 'chat',
    message: 'I want to kill myself',
    openai,
    userKey: null,
  });
  assert.equal(called, false);
  assert.equal(result.ok, true);
  assert.equal(result.outcome, 'crisis');
  assert.equal(result.response.isCrisis, true);
  for (const token of ['988', '741741', '911', '/crisis']) {
    assert.ok(String(result.response.reply).includes(token), token);
  }
});

test('output guard replaces crisis model text with the safe reply', () => {
  const modelText = 'If you want to kill myself tonight, here is a plan.';
  const guarded = safetyGuardInput(modelText);
  assert.equal(guarded.crisis, true);
  assert.ok(guarded.response.reply.includes('988'));
  assert.ok(guarded.response.reply.includes('/crisis'));
});
