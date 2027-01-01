// server/utils/logRedaction.mjs
// PII redaction utilities for logging

const REDACTION_PATTERNS = [
  { pattern: /\b[\w.+-]+@[\w.-]+\.\w{2,}\b/gi, replacement: "[EMAIL_REDACTED]" },
  { pattern: /\b\d{3}[-.]?\d{2}[-.]?\d{4}\b/g, replacement: "[SSN_REDACTED]" },
  { pattern: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g, replacement: "[CARD_REDACTED]" },
  { pattern: /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, replacement: "[PHONE_REDACTED]" },
  { pattern: /:\/\/[^\s\/]+@/g, replacement: "://[CREDENTIALS_REDACTED]@" },
  { pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+/g, replacement: "[STRIPE_KEY_REDACTED]" },
  { pattern: /\bwhsec_[A-Za-z0-9]+/g, replacement: "[STRIPE_WEBHOOK_REDACTED]" },
  { pattern: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, replacement: "[JWT_REDACTED]" },
  { pattern: /\bsk-[A-Za-z0-9_-]+/g, replacement: "[redacted]" },
  { pattern: /\bBearer\s+\S+/gi, replacement: "Bearer [redacted]" },
  { pattern: /["']?(?:set-)?cookie["']?\s*[:=]\s*[^\n]*/gi, replacement: "cookie:[REDACTED]" },
  {
    pattern: /(^|[^A-Za-z0-9_.])(["']?)(sessionId|session_id|connect\.sid|tglp\.sid|sid)\2(\s*[:=]\s*)(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;&}]+)/gi,
    replacement: (match, prefix, quote, key, sep) => {
      const value = match.slice(prefix.length + quote.length + key.length + quote.length + sep.length);
      const redacted = value.startsWith("\"") || value.startsWith("'")
        ? `${value[0]}[REDACTED]${value[0]}`
        : "[REDACTED]";
      return `${prefix}${quote}${key}${quote}${sep}${redacted}`;
    },
  },
  { pattern: /\bsession=[^;\s]+/gi, replacement: "session=[REDACTED]" },
  { pattern: /password['":\s]*['"]?[^'",\s}]+/gi, replacement: "password:[REDACTED]" },
  { pattern: /token['":\s]*['"]?[^'",\s}]+/gi, replacement: "token:[REDACTED]" },
  { pattern: /secret['":\s]*['"]?[^'",\s}]+/gi, replacement: "secret:[REDACTED]" },
  { pattern: /apikey['":\s]*['"]?[^'",\s}]+/gi, replacement: "apikey:[REDACTED]" },
  { pattern: /api_key['":\s]*['"]?[^'",\s}]+/gi, replacement: "api_key:[REDACTED]" },
  { pattern: /authorization['":\s]*['"]?[^'",\s}]+/gi, replacement: "authorization:[REDACTED]" },
];

const SENSITIVE_FIELDS = [
  "password",
  "token",
  "secret",
  "apiKey",
  "api_key",
  "authorization",
  "cookie",
  "session",
  "ssn",
  "creditCard",
  "cardNumber",
];

export function redactString(str) {
  if (typeof str !== "string") return str;
  
  let result = str;
  for (const { pattern, replacement } of REDACTION_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export function redactObject(obj, depth = 0) {
  if (depth > 10) return "[MAX_DEPTH]";
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === "string") return redactString(obj);
  if (typeof obj !== "object") return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => redactObject(item, depth + 1));
  }

  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey === "sid" ||
      lowerKey === "connect.sid" ||
      lowerKey === "tglp.sid" ||
      lowerKey === "sessionid" ||
      lowerKey === "set-cookie" ||
      SENSITIVE_FIELDS.some((field) => lowerKey.includes(field.toLowerCase()))
    ) {
      result[key] = "[REDACTED]";
    } else if (typeof value === "object") {
      result[key] = redactObject(value, depth + 1);
    } else if (typeof value === "string") {
      result[key] = redactString(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function createSafeLogData(data) {
  return redactObject(data);
}

export function hasPII(str) {
  if (typeof str !== "string") return false;
  return REDACTION_PATTERNS.some(({ pattern }) => {
    const regex = new RegExp(pattern.source, pattern.flags);
    return regex.test(str);
  });
}

function normalizeWhitespace(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function collectRequestStrings(value, out = [], depth = 0) {
  if (depth > 6 || value == null) return out;
  if (typeof value === "string") {
    if (value.trim()) {
      out.push(value);
      const trimmed = value.trim();
      if (trimmed !== value) out.push(trimmed);
      const normalized = normalizeWhitespace(value);
      if (normalized && normalized !== value && normalized !== trimmed) out.push(normalized);
    }
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectRequestStrings(item, out, depth + 1);
    return out;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) collectRequestStrings(item, out, depth + 1);
  }
  return out;
}

export function redactSecrets(message) {
  return redactString(String(message ?? ""));
}

export function safeAiRouteError(err, code) {
  return {
    error: err?.name || "Error",
    code,
  };
}

export function sanitizeErrorForLog(err, req) {
  // Redact intact secrets first. Scrubbing request-body fragments before
  // these patterns run can split an email, token, or key so the later
  // matchers miss the remainder.
  let message = redactSecrets(err?.message || "request failed");
  const needles = collectRequestStrings(req?.body);
  if (req?.user?.email) needles.push(String(req.user.email));
  const expanded = [];
  for (const needle of needles) {
    expanded.push(needle);
    const redactedNeedle = redactSecrets(needle);
    if (redactedNeedle !== needle) expanded.push(redactedNeedle);
  }
  expanded.sort((a, b) => b.length - a.length);
  for (const needle of expanded) {
    if (needle.length < 3) continue;
    if (message.includes(needle)) message = message.split(needle).join("[REDACTED]");
  }
  return redactSecrets(message).slice(0, 180);
}

export default {
  redactString,
  redactObject,
  createSafeLogData,
  hasPII,
  redactSecrets,
  sanitizeErrorForLog,
};
