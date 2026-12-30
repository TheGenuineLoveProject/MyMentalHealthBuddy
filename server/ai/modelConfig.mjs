// Current generally available chat models.
// https://developers.openai.com/api/docs/models
// gpt-4o-mini shuts down on 2027-01-14; OpenAI recommends gpt-6-luna.
export const DEFAULT_CHAT_MODEL = "gpt-6-luna";
export const FALLBACK_CHAT_MODEL = "gpt-6.1-terra";

export const CHAT_FAILURE_REPLY =
  "I'm here, and I couldn't complete a reply just now. Please try again in a moment. If you need immediate support, call or text 988, or text HOME to 741741. If you are in immediate danger, call 911. More resources: /crisis";

export function resolveChatModel(env = process.env) {
  return env.AI_MODEL || env.OPENAI_MODEL || DEFAULT_CHAT_MODEL;
}

export function resolveFallbackModel(env = process.env) {
  return env.AI_FALLBACK_MODEL || env.OPENAI_FALLBACK_MODEL || FALLBACK_CHAT_MODEL;
}

export function resolveOpenAIBaseURL(env = process.env) {
  const explicit = env.OPENAI_BASE_URL?.trim();
  if (explicit) return explicit;
  const replitBase = env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim();
  if (replitBase) {
    console.warn(
      "[ai] Ignoring AI_INTEGRATIONS_OPENAI_BASE_URL because OPENAI_BASE_URL is not set. Chat uses the standard OpenAI base URL.",
    );
  }
  return undefined;
}

export function openAIBaseHost(env = process.env) {
  const base = resolveOpenAIBaseURL(env);
  if (!base) return "api.openai.com";
  try {
    return new URL(base).host;
  } catch {
    return "invalid-base-url";
  }
}

export function chatModelRequestOptions(model) {
  // GPT-6 chat models default to reasoning. Chat Completions stays compatible
  // and responsive when reasoning effort is none.
  if (String(model || "").startsWith("gpt-6")) return { reasoning_effort: "none" };
  return {};
}

let logged = false;
export function logChatModelStartup(env = process.env) {
  if (logged) return;
  logged = true;
  console.log(`[ai] model=${resolveChatModel(env)} fallback=${resolveFallbackModel(env)} baseHost=${openAIBaseHost(env)}`);
}
