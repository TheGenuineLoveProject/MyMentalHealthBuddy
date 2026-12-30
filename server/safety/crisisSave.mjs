import { detectCrisis } from "../ai/safety/crisis.mjs";

function collect(value, out, depth = 0) {
  if (depth > 4 || value == null || out.join(" ").length > 8000) return;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) out.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 40)) collect(item, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) collect(item, out, depth + 1);
  }
}

export function crisisTextFrom(...values) {
  const parts = [];
  for (const value of values) collect(value, parts);
  return parts.join("\n");
}

export function saveHasCrisis(...values) {
  const text = crisisTextFrom(...values);
  return Boolean(text) && detectCrisis(text) === true;
}

// Never blocks a save. Adds crisis: true only after the write succeeded.
export function withCrisisFlag(payload, ...values) {
  if (!saveHasCrisis(...values)) return payload;
  return { ...payload, crisis: true };
}
