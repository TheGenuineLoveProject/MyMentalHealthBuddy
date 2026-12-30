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
  if (path && (!path.startsWith("/") || path.includes("?") || /journal|mood|chat/i.test(path))) {
    return { ok: false, error: "Invalid path" };
  }
  return { ok: true, event: body.event, path };
}
