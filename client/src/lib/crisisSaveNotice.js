export const CRISIS_SAVE_EVENT = "mmhb:crisis-save";

export function noteCrisisSave(payload) {
  try {
    if (!payload || payload.crisis !== true || typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(CRISIS_SAVE_EVENT));
  } catch {
    // A resource card must never interrupt a successful save.
  }
}
