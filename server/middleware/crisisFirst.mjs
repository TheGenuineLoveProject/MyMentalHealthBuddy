import { appendCrisisBlock, CRISIS_RESPONSE, detectCrisis } from "../ai/safety/crisis.mjs";

const CHAT_PATHS = new Set([
  "/api/ai/chat",
  "/api/buddy",
  "/api/ai/healing",
  "/api/ai/coping-plan",
  "/api/ai/weekly-reflection",
]);

function messageFrom(req) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const summary = body.summary && typeof body.summary === "object" ? body.summary : {};
  return String(body.message || body.userText || body.text || summary.dominantEmotionRaw || "").trim();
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
  const message = messageFrom(req);
  if (!message || !detectCrisis(message)) return next();
  res.set("Cache-Control", "no-store");
  return res.status(200).json(crisisPayload(req.path));
}
