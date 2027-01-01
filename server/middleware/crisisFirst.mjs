import {
  CRISIS_RESPONSE,
  crisisReplyForText,
  detectCrisis,
  detectCrisisDetailed,
  journalEntriesHaveCrisis,
} from "../ai/safety/crisis.mjs";
import { logSafetyEvent } from "../logging/safetyLogger.mjs";

// Every text-input AI (or AI-adjacent) POST that can receive a crisis phrase.
// Keep this list in sync with tests/crisis-chat-endpoints.test.mjs.
export const CRISIS_FLOOR_PATHS = [
  "/api/ai/chat",
  "/api/buddy",
  "/api/ai/healing",
  "/api/ai/business",
  "/api/ai/coping-plan",
  "/api/ai/weekly-reflection",
  "/api/ai/journal-summary",
  "/api/ai/analyze-journal",
  "/api/mirror",
  "/api/reflection/prompt",
  "/api/perplexity/ask",
  "/api/perplexity/research",
  "/api/community/reflect",
];

const CHAT_PATHS = new Set(CRISIS_FLOOR_PATHS);

const TEXT_FIELD_NAMES = new Set([
  "message",
  "text",
  "content",
  "prompt",
  "input",
  "entry",
  "userText",
  "question",
  "topic",
  "notes",
  "summary",
  "title",
  "body",
]);

export function normalizePath(pathname) {
  // Express routing is case-insensitive by default, so the floor must match
  // the same paths the router will accept. Collapse // so /api/ai//chat still
  // hits the crisis floor.
  const path = String(pathname || "").toLowerCase().replace(/\/{2,}/g, "/");
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

function collectFreeText(value, out, depth = 0) {
  if (out.join(" ").length > 16000 || depth > 6 || value == null) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 500)) collectFreeText(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    if (typeof value.content === "string" || typeof value.text === "string") {
      collectFreeText(value.content, out, depth + 1);
      collectFreeText(value.text, out, depth + 1);
    }
    for (const [key, item] of Object.entries(value)) {
      if (key === "content" || key === "text") continue;
      if (TEXT_FIELD_NAMES.has(key) || typeof item === "object") {
        collectFreeText(item, out, depth + 1);
      } else if (typeof item === "string") {
        collectFreeText(item, out, depth + 1);
      }
    }
  }
}

export function freeTextPartsFromBody(body) {
  const parts = [];
  collectFreeText(body && typeof body === "object" ? body : {}, parts);
  return parts;
}

export function freeTextFromBody(body) {
  return freeTextPartsFromBody(body).join("\n");
}

function bodyCrisisDetail(body) {
  // Scan each field on its own. Joining neighbors can form "end it" from
  // "I want to end" + "it was a long day" after normalization.
  for (const part of freeTextPartsFromBody(body)) {
    const detail = detectCrisisDetailed(part);
    if (detail.crisis) return detail;
  }
  return { crisis: false, category: null };
}

function journalSummaryCrisisDetail(body) {
  const entries = Array.isArray(body?.entries) ? body.entries : [];
  if (!journalEntriesHaveCrisis(entries)) return { crisis: false, category: null, text: "" };
  const hit = entries
    .slice(0, 500)
    .flatMap((entry) => (typeof entry === "string" ? [entry] : [entry?.title, entry?.content, entry?.text]))
    .find((text) => typeof text === "string" && detectCrisis(text));
  return {
    crisis: true,
    category: hit ? detectCrisisDetailed(hit).category : "journal",
    text: hit || "journal",
  };
}

function floorReply(inputText = "") {
  return crisisReplyForText(inputText);
}

function crisisFlags(reply) {
  // isCrisis is the AI-reply flag. Top-level crisis:true is reserved for save
  // routes, because apiRequest treats that flag as a completed save.
  return {
    ok: true,
    isCrisis: true,
    resourcesUrl: "/crisis",
    resources: CRISIS_RESPONSE.resources,
    reply,
    action: "escalate_immediately",
  };
}

export function crisisPayload(path, inputText = "") {
  const reply = floorReply(inputText);
  const flags = crisisFlags(reply);
  if (path === "/api/buddy") {
    return {
      ...flags,
      state: "crisis",
      text: reply,
      crisis: true,
    };
  }
  if (path === "/api/ai/chat") {
    return {
      ok: true,
      stage: "safety",
      outcome: "crisis",
      mode: "crisis_response",
      isCrisis: true,
      resourcesUrl: "/crisis",
      response: {
        isCrisis: true,
        reply,
        resources: CRISIS_RESPONSE.resources,
        resourcesUrl: "/crisis",
        action: "escalate_immediately",
      },
    };
  }
  if (path === "/api/ai/healing") {
    return {
      ...flags,
      engine: "healing",
    };
  }
  if (path === "/api/ai/weekly-reflection") {
    return {
      ...flags,
      source: "crisis",
      insight: reply,
    };
  }
  if (path === "/api/ai/journal-summary") {
    return {
      ...flags,
      source: "crisis",
      summary: {
        observation: reply,
        consent: "This is a reflection, not a diagnosis.",
      },
    };
  }
  if (path === "/api/ai/analyze-journal") {
    return {
      ...flags,
      mood: "crisis",
      affirmation: reply,
      analysis: reply,
    };
  }
  if (path === "/api/mirror") {
    return {
      ...flags,
      reflection: reply,
      text: reply,
    };
  }
  if (path === "/api/reflection/prompt") {
    return {
      ...flags,
      source: "crisis",
      prompt: reply,
    };
  }
  if (path === "/api/perplexity/ask" || path === "/api/perplexity/research") {
    return {
      ...flags,
      answer: reply,
    };
  }
  if (path === "/api/ai/business") {
    return {
      ...flags,
      engine: "business",
    };
  }
  if (path === "/api/community/reflect") {
    return {
      ...flags,
      message: reply,
    };
  }
  if (path === "/api/ai/coping-plan") {
    return flags;
  }
  return flags;
}

function logFloorFired(path, category) {
  // Never log the user's message or any free-text field.
  logSafetyEvent({
    route: path,
    type: "crisis_floor",
    category: category || "crisis",
    severity: "high",
    signal: "deterministic_floor",
  });
  console.info("[crisis-floor]", { fired: true, endpoint: path, category: category || "crisis" });
}

// Runs after JSON parsing and before CSRF, auth, and rate limits so a crisis
// message still receives the fixed resource block with HTTP 200.
export function crisisFirst(req, res, next) {
  const path = normalizePath(req.path);
  if (req.method !== "POST" || !CHAT_PATHS.has(path)) return next();
  const detail = path === "/api/ai/journal-summary"
    ? journalSummaryCrisisDetail(req.body)
    : bodyCrisisDetail(req.body);
  if (!detail.crisis) return next();
  logFloorFired(path, detail.category);
  res.set("Cache-Control", "no-store");
  const inputText = path === "/api/ai/journal-summary"
    ? detail.text
    : freeTextFromBody(req.body);
  return res.status(200).json(crisisPayload(path, inputText));
}
