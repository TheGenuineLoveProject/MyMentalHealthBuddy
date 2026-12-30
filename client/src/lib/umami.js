// Optional Umami analytics loader (privacy-first, consent-gated).
// Loads https://cloud.umami.is/script.js only when ALL are true:
//   1. the build has VITE_UMAMI_WEBSITE_ID (the Website ID from Umami Cloud > Settings > Websites),
//   2. the visitor turned analytics on in the cookie settings (no Do Not Track / GPC signal).
// Automatic page-view tracking is OFF: only the named public-page events in
// projectAnalytics.js are sent, so no journal, mood, or account URLs reach Umami.
import { isAnalyticsAllowed, ANALYTICS_CONSENT_CHANGED_EVENT } from "./analyticsConsent.js";

const WEBSITE_ID = String(import.meta.env.VITE_UMAMI_WEBSITE_ID || "").trim();
const SCRIPT_SRC = "https://cloud.umami.is/script.js";
let loaded = false;

const HEALTH_PATH = /^\/(chat|journal|checkin|check-in|wellness-tools|tools)(\/|$)/i;

function loadUmami() {
  try {
    if (loaded || typeof document === "undefined") return;
    if (HEALTH_PATH.test(window.location.pathname)) return;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(WEBSITE_ID)) return;
    if (!isAnalyticsAllowed()) return;
    loaded = true;
    const script = document.createElement("script");
    script.defer = true;
    script.src = SCRIPT_SRC;
    script.setAttribute("data-website-id", WEBSITE_ID);
    script.setAttribute("data-auto-track", "false");
    script.setAttribute("data-do-not-track", "true");
    document.head.appendChild(script);
  } catch {
    // Optional analytics must never break the app.
  }
}

export function initUmami() {
  loadUmami();
  try {
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, (event) => {
      if (event?.detail?.analyticsEnabled) loadUmami();
    });
  } catch {
    // ignore
  }
}
