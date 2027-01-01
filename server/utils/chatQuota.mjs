import { STARTER_DAILY_MESSAGES } from "../../shared/starter.mjs";
import { DAILY_THRESHOLD } from '../ai/paywallPolicy.mjs';
import {
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_RESOURCES_URL,
} from "../../shared/aiRateLimit.mjs";

const QUOTA_CRISIS_FIELDS = Object.freeze({
  crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
});

export const GUEST_LIMIT_REPLY = "You've reached today's free guest limit. Create a free account to keep chatting.";
export const FREE_LIMIT_REPLY = "You've reached today's free limit. Upgrade to Pro for unlimited chats.";
export const STARTER_LIMIT_REPLY = "You've reached today's Starter limit. You can chat again tomorrow or upgrade to Pro for unlimited chats.";

export function guestLimitDenial(limit) {
  return {
    ok: false,
    error: "guest_limit",
    reply: GUEST_LIMIT_REPLY,
    limit,
    ...QUOTA_CRISIS_FIELDS,
  };
}

export function freeLimitDenial() {
  return {
    ok: false,
    error: "free_limit",
    reply: FREE_LIMIT_REPLY,
    upgradeUrl: "/pricing",
    ...QUOTA_CRISIS_FIELDS,
  };
}

export function starterLimitDenial() {
  return {
    ok: false,
    error: "starter_limit",
    upgradeUrl: "/pricing",
    reply: STARTER_LIMIT_REPLY,
    ...QUOTA_CRISIS_FIELDS,
  };
}

const pacific = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const chatDay = (now = new Date()) => pacific.format(now);

function configuredLimit(raw, fallback) {
  const n = Number(raw);
  return /^\d+$/.test(raw?.trim() || '') && Number.isSafeInteger(n) ? n : fallback;
}

// No database chat-usage table exists. Per-process only: a restart clears
// reservations and separate replicas do not share them. Never store messages.
export function createChatQuota(env = process.env) {
  const freeLimit = configuredLimit(env.FREE_DAILY_MESSAGE_LIMIT, DAILY_THRESHOLD);
  // Guests get no more than a signed-in Free account (3/day by default), so signing
  // up is never a downgrade. GUEST_DAILY_MESSAGE_LIMIT still overrides when set.
  // Crisis replies are returned before the quota is reserved (orchestrator), so
  // they stay available after the limit.
  const guestLimit = configuredLimit(env.GUEST_DAILY_MESSAGE_LIMIT, Math.min(3, freeLimit));
  const counts = new Map();
  let day;
  function keysFor({ userId, ip, sessionId }) {
    const keys = userId ? [`user:${userId}`] : [`ip:${ip}`];
    if (!userId && sessionId) keys.push(JSON.stringify([ip, String(sessionId).slice(0, 128)]));
    return keys;
  }
  function reserve({ userId, ip, sessionId, plan }, now) {
    const today = chatDay(now);
    if (day !== today) {
      counts.clear();
      day = today;
    }
    const starter = userId && plan === 'starter';
    const limit = !userId ? guestLimit : starter ? STARTER_DAILY_MESSAGES : freeLimit;
    const keys = keysFor({ userId, ip, sessionId });
    // Retain an IP ceiling too: a client can discard or change x-guest-id.
    // Check and reserve synchronously, with no await between them.
    if (keys.some(key => (counts.get(key) || 0) >= limit)) {
      if (starter) return starterLimitDenial();
      return userId ? freeLimitDenial() : guestLimitDenial(limit);
    }
    for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
    return null;
  }
  reserve.release = (identity, now) => {
    const today = chatDay(now);
    if (day !== today) return;
    for (const key of keysFor(identity || {})) {
      const current = counts.get(key) || 0;
      if (current <= 1) counts.delete(key);
      else counts.set(key, current - 1);
    }
  };
  return reserve;
}
