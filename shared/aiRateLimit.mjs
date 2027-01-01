export const AI_RATE_LIMIT_MESSAGE = "Too many requests, please try again later.";

export const AI_RATE_LIMIT_CRISIS_LINE =
  "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).";

export const AI_RATE_LIMIT_RESOURCES_URL = "/crisis";

export const API_RATE_LIMIT_MESSAGE = "Too many requests. Please try again in a minute.";

export const API_RATE_LIMIT_BODY = Object.freeze({
  ok: false,
  message: API_RATE_LIMIT_MESSAGE,
  crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
});

export const AI_ROUTE_RATE_LIMIT_MESSAGE = "You're sending messages too quickly. Please slow down.";

export const AI_ROUTE_RATE_LIMIT_BODY = Object.freeze({
  ok: false,
  message: AI_ROUTE_RATE_LIMIT_MESSAGE,
  crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
});

export const AI_RATE_LIMIT_BODY = Object.freeze({
  ok: false,
  message: AI_RATE_LIMIT_MESSAGE,
  crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
});

export const AI_CHAT_BURST_MESSAGE = "Please wait a moment before sending another message.";

export const AI_CHAT_BURST_BODY = Object.freeze({
  ok: false,
  error: "rate_limit",
  message: AI_CHAT_BURST_MESSAGE,
  reply: AI_CHAT_BURST_MESSAGE,
  crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
  response: Object.freeze({
    reply: AI_CHAT_BURST_MESSAGE,
    crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
    resourcesUrl: AI_RATE_LIMIT_RESOURCES_URL,
  }),
});
