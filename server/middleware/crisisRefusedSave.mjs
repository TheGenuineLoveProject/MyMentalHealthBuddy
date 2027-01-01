import { CRISIS_RESPONSE, crisisReplyForText, detectCrisis } from "../ai/safety/crisis.mjs";
import { freeTextPartsFromBody } from "./crisisFirst.mjs";

const SAVE_PREFIXES = [
  "/api/journal",
  "/api/mood",
  "/api/moods",
  "/api/gratitude",
  "/api/reflection",
  "/api/wellness-tools",
  "/api/private-history",
  "/api/streaks",
  "/api/user/reflection",
  "/api/community",
];

function isSavePath(pathname) {
  const path = String(pathname || "").toLowerCase();
  return SAVE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

// Runs before the educational-ack and health-consent gates. A refused save
// stays refused, and a crisis phrase still returns the resource block.
export function crisisRefusedSave(req, res, next) {
  if (!["POST", "PUT", "PATCH"].includes(req.method) || !isSavePath(req.path)) return next();
  const parts = freeTextPartsFromBody(req.body);
  const crisisPart = parts.find((text) => detectCrisis(text));
  if (!crisisPart) return next();

  const reply = crisisReplyForText(crisisPart);
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 403 && body && typeof body === "object" && !Array.isArray(body)) {
      return originalJson({
        ...body,
        crisis: true,
        reply,
        resources: CRISIS_RESPONSE.resources,
      });
    }
    return originalJson(body);
  };
  return next();
}
