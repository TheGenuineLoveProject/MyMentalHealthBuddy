import { isAnalyticsAllowed } from "./analyticsConsent.js";

const ALLOWED = new Set(["visit", "signup", "trial_start", "checkout_success", "cancel"]);

export async function recordFunnelEvent(event: string) {
  if (!ALLOWED.has(event) || typeof window === "undefined") return;
  if (!isAnalyticsAllowed()) return;
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  try {
    const config = await fetch("/api/funnel/config", { credentials: "include" });
    if (!config.ok) return;
    const data = await config.json();
    if (!data?.enabled) return;
    await fetch("/api/funnel/event", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-analytics-consent": "granted" },
      body: JSON.stringify({ event, path: window.location.pathname }),
    });
  } catch {
    // Analytics must never block the page.
  }
}
