export const FUNNEL_EVENTS = new Set([
  "visit",
  "signup",
  "trial_start",
  "checkout_success",
  "cancel",
]);

const BLOCKED_KEYS = /journal|mood|health|message|content|note|entry|chat/i;

export function analyticsEnabled(env = process.env) {
  return env.ANALYTICS_ENABLED === "true";
}

const ALLOWED_PATHS = [/^\/$/, /^\/pricing$/, /^\/signup$/, /^\/login$/, /^\/about$/, /^\/faq$/, /^\/contact$/];

export function privacySignalBlocks(req) {
  const dnt = String(req?.headers?.dnt || req?.get?.("dnt") || "").toLowerCase();
  const gpc = String(req?.headers?.["sec-gpc"] || req?.get?.("sec-gpc") || "");
  return dnt === "1" || dnt === "yes" || gpc === "1";
}

export function analyticsRequestAllowed(req, env = process.env) {
  if (!analyticsEnabled(env)) return false;
  if (privacySignalBlocks(req)) return false;
  const consent = req?.headers?.["x-analytics-consent"] || req?.get?.("x-analytics-consent");
  return consent === "granted";
}

export function allowedAnalyticsPath(path) {
  if (typeof path !== "string" || path.includes("?")) return false;
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (!decoded.startsWith("/") || decoded.includes("?") || decoded.includes("..")) return false;
  if (/^\/(journal|crisis|chat|mood|dashboard|account|admin|checkin|check-in|wellness-tools|tools)(\/|$)/i.test(decoded)) return false;
  return ALLOWED_PATHS.some((pattern) => pattern.test(decoded));
}

export function parseFunnelEvent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid event" };
  }
  const keys = Object.keys(body);
  if (keys.some((key) => key !== "event" && key !== "path")) {
    return { ok: false, error: "Only event and path are accepted" };
  }
  if (keys.some((key) => BLOCKED_KEYS.test(key))) {
    return { ok: false, error: "Health or journal content is not accepted" };
  }
  if (!FUNNEL_EVENTS.has(body.event)) {
    return { ok: false, error: "Unknown funnel event" };
  }
  const path = typeof body.path === "string" ? body.path.slice(0, 200) : null;
  if (!path || !allowedAnalyticsPath(path)) {
    return { ok: false, error: "Invalid path" };
  }
  return { ok: true, event: body.event, path };
}
