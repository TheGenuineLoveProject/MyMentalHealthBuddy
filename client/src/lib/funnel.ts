const ALLOWED = new Set(["visit", "signup", "trial_start", "checkout_success", "cancel"]);

function analyticsConsentGranted() {
  try {
    const raw = localStorage.getItem("glp_cookie_consent");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.preferences?.analytics === true;
  } catch {
    return false;
  }
}

export async function recordFunnelEvent(event: string) {
  if (!ALLOWED.has(event) || typeof window === "undefined") return;
  if (!analyticsConsentGranted()) return;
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
