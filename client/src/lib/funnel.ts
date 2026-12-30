import { csrfHeaders } from "./csrfToken";

const ALLOWED = new Set(["visit", "signup", "trial_start", "checkout_success", "cancel"]);

function analyticsConsentGranted() {
  try {
    if (localStorage.getItem("analytics_opt_out") === "true") return false;
    const raw = localStorage.getItem("glp_cookie_consent");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.preferences?.analytics === true;
  } catch {
    return false;
  }
}

function privacySignalOn() {
  const dnt = String(navigator.doNotTrack || "").toLowerCase();
  return dnt === "1" || dnt === "yes" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

export async function recordFunnelEvent(event: string) {
  if (!ALLOWED.has(event) || typeof window === "undefined") return;
  if (/^\/(chat|journal|checkin|check-in|wellness-tools|tools)(\/|$)/i.test(window.location.pathname)) return;
  if (!analyticsConsentGranted() || privacySignalOn()) return;
  try {
    const config = await fetch("/api/funnel/config", { credentials: "include" });
    if (!config.ok) return;
    const data = await config.json();
    if (!data?.enabled) return;
    const csrf = await csrfHeaders();
    await fetch("/api/funnel/event", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-analytics-consent": "granted", ...csrf },
      body: JSON.stringify({ event, path: window.location.pathname }),
    });
  } catch {
    // Analytics must never block the page.
  }
}
