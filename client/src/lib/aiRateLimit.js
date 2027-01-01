import {
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_MESSAGE,
  AI_RATE_LIMIT_RESOURCES_URL,
} from "@shared/aiRateLimit.mjs";

export {
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_MESSAGE,
  AI_RATE_LIMIT_RESOURCES_URL,
};

const QUOTA_ERRORS = new Set(["guest_limit", "free_limit", "starter_limit"]);

function isQuotaLimit(body) {
  return QUOTA_ERRORS.has(body?.error) || QUOTA_ERRORS.has(body?.response?.error);
}

function parseBody(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/^\d{3}:\s*/, "").trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return { message: trimmed };
  }
}

export function readAiRateLimit(input) {
  if (!input) return null;

  const status = Number(input.status ?? input.statusCode ?? 0);
  const body = parseBody(input.body) || parseBody(input.data) || parseBody(input.message) || input;
  if (isQuotaLimit(body)) return null;
  if (status && status !== 429) return null;
  if (status !== 429 && !(body?.crisisLine && body?.resourcesUrl === AI_RATE_LIMIT_RESOURCES_URL)) {
    return null;
  }

  return {
    message:
      (typeof body?.message === "string" && body.message.trim()) ||
      AI_RATE_LIMIT_MESSAGE,
    crisisLine:
      (typeof body?.crisisLine === "string" && body.crisisLine.trim()) ||
      AI_RATE_LIMIT_CRISIS_LINE,
    resourcesUrl:
      body?.resourcesUrl === AI_RATE_LIMIT_RESOURCES_URL
        ? AI_RATE_LIMIT_RESOURCES_URL
        : AI_RATE_LIMIT_RESOURCES_URL,
  };
}

export function aiRateLimitFromStatus(status, body) {
  if (Number(status) !== 429) return null;
  return readAiRateLimit({ status: 429, body });
}

function chatLimitBody(body) {
  if (!body || typeof body !== "object") return null;
  if (body.outcome === "crisis" || body.isCrisis === true || body.response?.isCrisis === true) return null;
  const nested = body.response && typeof body.response === "object" ? body.response : null;
  if (body.error === "rate_limit" || (body.ok === false && body.crisisLine && body.resourcesUrl === AI_RATE_LIMIT_RESOURCES_URL)) {
    return body;
  }
  if (nested && (nested.error === "rate_limit" || (nested.crisisLine && nested.resourcesUrl === AI_RATE_LIMIT_RESOURCES_URL && body.ok === false))) {
    return { ...body, ...nested };
  }
  return null;
}

export function readAiChatQuotaReply(body) {
  if (!isQuotaLimit(body)) return null;
  const reply = body?.reply || body?.response?.reply || body?.message;
  return typeof reply === "string" && reply.trim() ? reply.trim() : null;
}

export function readAiChatQuotaMessage(body) {
  const reply = readAiChatQuotaReply(body);
  if (!reply) return null;
  const crisisLine = typeof body?.crisisLine === "string" ? body.crisisLine.trim() : "";
  const resourcesUrl = body?.resourcesUrl === AI_RATE_LIMIT_RESOURCES_URL ? AI_RATE_LIMIT_RESOURCES_URL : "";
  return [reply, crisisLine, resourcesUrl ? `Open crisis resources: ${resourcesUrl}` : ""]
    .filter(Boolean)
    .join("\n");
}

export function readAiChatQuotaNotice(body) {
  const reply = readAiChatQuotaReply(body);
  if (!reply) return null;
  const source = isQuotaLimit(body?.response) ? { ...body, ...body.response } : body;
  const crisisLine = typeof source?.crisisLine === "string" && source.crisisLine.trim()
    ? source.crisisLine.trim()
    : AI_RATE_LIMIT_CRISIS_LINE;
  return {
    message: reply,
    crisisLine,
    resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
  };
}

export function readAiChatLimit(status, body) {
  if (isQuotaLimit(body)) return null;
  if (Number(status) === 429) return readAiRateLimit({ status: 429, body });
  const payload = chatLimitBody(body);
  if (!payload) return null;
  return readAiRateLimit({
    status: 429,
    body: {
      message: payload.message || payload.reply,
      crisisLine: payload.crisisLine,
      resourcesUrl: payload.resourcesUrl,
    },
  });
}
