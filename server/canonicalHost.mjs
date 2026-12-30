const DEFAULT_ORIGIN = "https://mymentalhealthbuddy.com";

export function canonicalHostName(env = process.env) {
  const raw = env.CANONICAL_HOST?.trim();
  if (!raw) return null;
  return raw.replace(/^https?:\/\//i, "").replace(/\/$/, "").toLowerCase();
}

export function siteOrigin(env = process.env) {
  const host = canonicalHostName(env);
  return host ? `https://${host}` : DEFAULT_ORIGIN;
}

export function apexHostFor(canonicalHost) {
  return canonicalHost?.replace(/^www\./, "") || null;
}

const EXEMPT = [
  /^\/api\/health(?:\/|$)/,
  /^\/healthz$/,
  /^\/readyz$/,
  /^\/ready$/,
  /^\/api\/ready$/,
  /^\/api\/webhooks(?:\/|$)/,
];

export function canonicalRedirect(req, env = process.env) {
  const host = canonicalHostName(env);
  if (!host) return null;
  const requestHost = String(req.headers?.host || "").split(":")[0].toLowerCase();
  const apex = apexHostFor(host);
  if (requestHost !== apex || requestHost === host) return null;
  const path = req.path || "";
  if (EXEMPT.some((pattern) => pattern.test(path))) return null;
  const suffix = req.originalUrl || req.url || "/";
  return `https://${host}${suffix.startsWith("/") ? suffix : `/${suffix}`}`;
}

export function rewritePublicHost(text, env = process.env) {
  const origin = siteOrigin(env);
  if (origin === DEFAULT_ORIGIN) return text;
  return String(text).split(DEFAULT_ORIGIN).join(origin);
}
