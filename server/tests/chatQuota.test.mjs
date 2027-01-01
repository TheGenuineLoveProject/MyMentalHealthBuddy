// node --test server/tests/chatQuota.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatQuota, freeLimitDenial, guestLimitDenial, starterLimitDenial } from '../utils/chatQuota.mjs';
import { isClientPath } from '../utils/spaPaths.mjs';
import { AI_RATE_LIMIT_CRISIS_LINE, AI_RATE_LIMIT_RESOURCES_URL } from '../../shared/aiRateLimit.mjs';
import { crisisReplyFor } from '../../shared/crisisCopy.mjs';
import { FREE_LIMIT_REPLY, GUEST_LIMIT_REPLY, STARTER_LIMIT_REPLY } from '../utils/chatQuota.mjs';

test('each daily quota denial is the exact body with the shared crisis reply', () => {
  const crisisLine = crisisReplyFor();
  assert.equal(AI_RATE_LIMIT_CRISIS_LINE, crisisLine);
  assert.deepEqual(guestLimitDenial(3), {
    ok: false,
    error: 'guest_limit',
    reply: GUEST_LIMIT_REPLY,
    limit: 3,
    crisisLine,
    resourcesUrl: '/crisis',
  });
  assert.deepEqual(freeLimitDenial(), {
    ok: false,
    error: 'free_limit',
    reply: FREE_LIMIT_REPLY,
    upgradeUrl: '/pricing',
    crisisLine,
    resourcesUrl: '/crisis',
  });
  assert.deepEqual(starterLimitDenial(), {
    ok: false,
    error: 'starter_limit',
    upgradeUrl: '/pricing',
    reply: STARTER_LIMIT_REPLY,
    crisisLine,
    resourcesUrl: '/crisis',
  });
});

test('guest: IP ceiling survives a changed browser ID; other IPs are independent', () => {
  const reserve = createChatQuota({});
  const identity = { ip: '192.0.2.1', sessionId: 'guest' };
  for (let i = 0; i < 3; i++) assert.equal(reserve(identity), null);
  assert.deepEqual(reserve({ ...identity, sessionId: 'different' }), guestLimitDenial(3));
  assert.equal(guestLimitDenial(3).crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
  assert.equal(guestLimitDenial(3).resourcesUrl, AI_RATE_LIMIT_RESOURCES_URL);
  assert.match(guestLimitDenial(3).crisisLine, /988/);
  assert.equal(reserve({ ...identity, ip: '192.0.2.2' }), null);
});

test('guest: default is never above the Free default; env overrides still apply', () => {
  const guest = { ip: '192.0.2.9', sessionId: 'g' };
  const lowered = createChatQuota({ FREE_DAILY_MESSAGE_LIMIT: '2' });
  for (let i = 0; i < 2; i++) assert.equal(lowered(guest), null);
  assert.equal(lowered(guest)?.limit, 2);
  const overridden = createChatQuota({ GUEST_DAILY_MESSAGE_LIMIT: '5' });
  for (let i = 0; i < 5; i++) assert.equal(overridden(guest), null);
  assert.equal(overridden(guest)?.limit, 5);
});

test('account: daily paywall threshold is per user, independent of IP', () => {
  const reserve = createChatQuota({});
  for (let i = 0; i < 3; i++) assert.equal(reserve({ userId: 'first', ip: String(i) }), null);
  assert.deepEqual(reserve({ userId: 'first' }), freeLimitDenial());
  assert.equal(freeLimitDenial().crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
  assert.equal(freeLimitDenial().resourcesUrl, "/crisis");
  assert.equal(reserve({ userId: 'second' }), null);
});

test('starter quota denial keeps the starter reply and carries the crisis line', () => {
  const reserve = createChatQuota({});
  const buyer = { userId: 'starter-user', plan: 'starter' };
  for (let i = 0; i < 25; i++) assert.equal(reserve(buyer), null);
  assert.deepEqual(reserve(buyer), starterLimitDenial());
  assert.equal(starterLimitDenial().error, 'starter_limit');
  assert.equal(starterLimitDenial().crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
  assert.equal(starterLimitDenial().resourcesUrl, AI_RATE_LIMIT_RESOURCES_URL);
  assert.match(starterLimitDenial().reply, /Starter limit/);
});

test('configured limits reset at Pacific midnight in standard and daylight time', () => {
  for (const midnight of ['2026-01-02T08:00:00Z', '2026-07-02T07:00:00Z']) {
    const reserve = createChatQuota({ FREE_DAILY_MESSAGE_LIMIT: '1', GUEST_DAILY_MESSAGE_LIMIT: '1' });
    const boundary = Date.parse(midnight);
    const ids = [{ userId: 'free' }, { ip: '192.0.2.1' }];
    for (const id of ids) {
      assert.equal(reserve(id, boundary - 3600000), null);
      assert.ok(reserve(id, boundary - 1));
    }
    for (const id of ids) assert.equal(reserve(id, boundary), null);
  }
});

test('known SPA pages and dynamic posts are distinct from unknown paths', () => {
  for (const path of ['/', '/pricing', '/terms', '/disclaimer', '/privacy', '/login/', '/account/billing', '/blog/post', '/blog/draft/1', '/learn/guides/topic']) assert.ok(isClientPath(path), path);
  for (const path of ['/no-such-page', '/tools/no-such-page', '/pricing/extra', '/learn/guides/a/b']) assert.equal(isClientPath(path), false, path);
});
