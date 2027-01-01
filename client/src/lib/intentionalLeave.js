let allowed = false;
let resetTimer = null;

function clearResetTimer() {
  if (resetTimer && typeof window !== "undefined") {
    window.clearTimeout(resetTimer);
    resetTimer = null;
  }
}

export function allowIntentionalLeave() {
  allowed = true;
  if (typeof window === "undefined") return;
  clearResetTimer();
  // If navigation is cancelled or never starts, restore unsaved-work warnings
  // as soon as this page is still active. beforeunload runs in the same turn
  // as location changes, so a zero-delay reset does not race a real leave.
  resetTimer = window.setTimeout(() => {
    resetTimer = null;
    if (typeof document === "undefined" || document.visibilityState === "visible") {
      allowed = false;
    }
  }, 0);
}

export function resetIntentionalLeave() {
  allowed = false;
  clearResetTimer();
}

export function isIntentionalLeave() {
  return allowed === true;
}

if (typeof window !== "undefined") {
  const resetIfPresent = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    resetIntentionalLeave();
  };
  window.addEventListener("pageshow", () => {
    resetIntentionalLeave();
  });
  window.addEventListener("focus", resetIfPresent);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") resetIntentionalLeave();
    });
  }
}
