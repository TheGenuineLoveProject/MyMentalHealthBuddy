export const CRISIS_SAVE_EVENT = "mmhb:crisis-save";

export function crisisSaveMessage(saved) {
  return saved ? "Your entry was saved." : "Your entry wasn't saved.";
}

export function noteCrisisSave(payload, { saved = true } = {}) {
  try {
    if (!payload || payload.crisis !== true || typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(CRISIS_SAVE_EVENT, { detail: { saved: saved === true } }));
  } catch {
    // A resource card must never interrupt a successful save.
  }
}
