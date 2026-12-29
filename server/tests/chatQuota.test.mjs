// node --test server/tests/chatQuota.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatQuota } from '../utils/chatQuota.mjs';
import { isClientPath } from '../utils/spaPaths.mjs';

test('guest: IP ceiling survives a changed browser ID; other IPs are independent', () => {
  const reserve = createChatQuota({});
  const identity = { ip: '192.0.2.1', sessionId: 'guest' };
  for (let i = 0; i < 3; i++) assert.equal(reserve(identity), null);
  assert.deepEqual(reserve({ ...identity, sessionId: 'different' }), {
    ok: false, error: 'guest_limit', limit: 3,
    reply: "You've reached today's free guest limit. Create a free account to keep chatting.",
  });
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
  assert.deepEqual(reserve({ userId: 'first' }), {
    ok: false, error: 'free_limit', upgradeUrl: '/pricing',
    reply: "You've reached today's free limit. Upgrade to Pro for unlimited chats.",
  });
  assert.equal(reserve({ userId: 'second' }), null);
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
