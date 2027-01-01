let allowed = false;
let resetTimer = null;

export function allowIntentionalLeave() {
  allowed = true;
  if (typeof window === "undefined") return;
  if (resetTimer) window.clearTimeout(resetTimer);
  // If navigation is cancelled or never starts, restore unsaved-work warnings.
  resetTimer = window.setTimeout(() => {
    allowed = false;
    resetTimer = null;
  }, 2000);
}

export function resetIntentionalLeave() {
  allowed = false;
  if (resetTimer && typeof window !== "undefined") {
    window.clearTimeout(resetTimer);
    resetTimer = null;
  }
}

export function isIntentionalLeave() {
  return allowed === true;
}

if (typeof window !== "undefined") {
  window.addEventListener("pageshow", () => {
    resetIntentionalLeave();
  });
}
