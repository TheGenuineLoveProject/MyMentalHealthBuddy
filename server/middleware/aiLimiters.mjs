// Shared OpenAI cost/abuse limits. Signed-out visitors get a lower ceiling;
// signed-in users keep a higher, still bounded, per-minute allowance.
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

export const AI_GUEST_RATE_LIMIT_PER_MIN = Number(process.env.AI_GUEST_RATE_LIMIT_PER_MIN || 8);
export const AI_AUTH_RATE_LIMIT_PER_MIN = Number(process.env.AI_AUTH_RATE_LIMIT_PER_MIN || 30);

export const AI_RATE_LIMIT_MESSAGE = "Too many requests, please try again later.";

export function aiRateLimitKey(req) {
  if (req.dbUserId) return `user:${req.dbUserId}`;
  if (req.user?.id) return `user:${req.user.id}`;
  if (req.session?.userId) return `user:${req.session.userId}`;
  return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
}

export function isSignedInAiRequest(req) {
  return Boolean(req.dbUserId || req.user?.id || req.session?.userId || req.session?.user?.id);
}

// Defer chat burst denials until after the orchestrator's safety checks so
// crisis messages still receive 988 / 741741 / 911 resources.
export function deferChatBurstLimit(req, res, next, options) {
  if (req.method === "POST" && /^\/chat\/?$/i.test(req.path)) {
    res.locals.chatBurstLimited = true;
    return next();
  }
  return res.status(options.statusCode).send(options.message);
}

export const aiGuestLimiter = rateLimit({
  handler: deferChatBurstLimit,
  windowMs: 60 * 1000,
  max: AI_GUEST_RATE_LIMIT_PER_MIN,
  standardHeaders: true,
  legacyHeaders: false,
  message: AI_RATE_LIMIT_MESSAGE,
  keyGenerator: aiRateLimitKey,
  skip: (req) => isSignedInAiRequest(req),
});

export const aiAuthLimiter = rateLimit({
  handler: deferChatBurstLimit,
  windowMs: 60 * 1000,
  max: AI_AUTH_RATE_LIMIT_PER_MIN,
  standardHeaders: true,
  legacyHeaders: false,
  message: AI_RATE_LIMIT_MESSAGE,
  keyGenerator: aiRateLimitKey,
  skip: (req) => !isSignedInAiRequest(req),
});
