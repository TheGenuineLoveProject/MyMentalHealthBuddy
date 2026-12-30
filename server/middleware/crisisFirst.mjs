import { appendCrisisBlock, CRISIS_RESPONSE, detectCrisis, journalEntriesHaveCrisis } from "../ai/safety/crisis.mjs";

const CHAT_PATHS = new Set([
  "/api/ai/chat",
  "/api/buddy",
  "/api/ai/healing",
  "/api/ai/business",
  "/api/ai/coping-plan",
  "/api/ai/weekly-reflection",
  "/api/ai/journal-summary",
  "/api/mirror",
  "/api/reflection/prompt",
  "/api/perplexity/ask",
  "/api/perplexity/research",
]);

function collectFreeText(value, out, depth = 0) {
  if (out.join(" ").length > 8000 || depth > 4 || value == null) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 40)) collectFreeText(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) collectFreeText(item, out, depth + 1);
  }
}

export function freeTextFromBody(body) {
  const parts = [];
  collectFreeText(body && typeof body === "object" ? body : {}, parts);
  return parts.join("\n");
}

function messageFrom(req) {
  return freeTextFromBody(req.body);
}

function crisisPayload(path) {
  const reply = appendCrisisBlock(CRISIS_RESPONSE.reply);
  if (path === "/api/buddy") {
    return {
      ok: true,
      state: "crisis",
      text: reply,
      crisis: true,
      resources: CRISIS_RESPONSE.resources,
    };
  }
  if (path === "/api/ai/chat") {
    return {
      ok: true,
      stage: "safety",
      outcome: "crisis",
      mode: "crisis_response",
      response: {
        isCrisis: true,
        reply,
        resources: CRISIS_RESPONSE.resources,
        action: "escalate_immediately",
      },
    };
  }
  if (path === "/api/ai/healing") {
    return {
      engine: "healing",
      isCrisis: true,
      reply,
      resources: CRISIS_RESPONSE.resources,
    };
  }
  if (path === "/api/ai/weekly-reflection") {
    return { ok: true, source: "crisis", insight: reply };
  }
  if (path === "/api/ai/journal-summary") {
    return {
      ok: true,
      source: "crisis",
      isCrisis: true,
      summary: {
        observation: reply,
        consent: "This is a reflection, not a diagnosis.",
      },
      reply,
      resources: CRISIS_RESPONSE.resources,
      action: "escalate_immediately",
    };
  }
  if (path === "/api/mirror") {
    return {
      ok: true,
      crisis: true,
      isCrisis: true,
      reflection: reply,
      reply,
      text: reply,
      resources: CRISIS_RESPONSE.resources,
    };
  }
  if (path === "/api/reflection/prompt") {
    return { ok: true, source: "crisis", prompt: reply, reply, isCrisis: true };
  }
  if (path === "/api/perplexity/ask" || path === "/api/perplexity/research") {
    return { answer: reply, reply, isCrisis: true, resources: CRISIS_RESPONSE.resources };
  }
  if (path === "/api/ai/business") {
    return { engine: "business", isCrisis: true, reply, resources: CRISIS_RESPONSE.resources };
  }
  return {
    isCrisis: true,
    reply,
    resources: CRISIS_RESPONSE.resources,
    action: "escalate_immediately",
  };
}

// Runs after JSON parsing and before CSRF and rate limits so a crisis
// message still receives the fixed resource block.
export function crisisFirst(req, res, next) {
  if (req.method !== "POST" || !CHAT_PATHS.has(req.path)) return next();
  const crisis = req.path === "/api/ai/journal-summary"
    ? journalEntriesHaveCrisis(req.body?.entries)
    : Boolean(messageFrom(req) && detectCrisis(messageFrom(req)));
  if (!crisis) return next();
  res.set("Cache-Control", "no-store");
  return res.status(200).json(crisisPayload(req.path));
}
