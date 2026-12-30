import { isAnalyticsAllowed } from "./analyticsConsent.js";
import { isUmamiBlockedPath, sanitizeUmamiPayload } from "./umami.js";

const EVENTS = new Set([
  "feedback_form_opened", "feedback_submitted", "feedback_submission_failed",
  "newsletter_submitted", "newsletter_subscription_confirmed", "newsletter_submission_failed",
  "signup_complete",
]);
const PUBLIC_PATHS = new Set(["/", "/about", "/contact", "/pricing", "/register", "/signup"]);

// Event names only: callers cannot attach free text, account IDs, or health data.
// Umami may include URL/referrer metadata, so exclude private and parameterized URLs.
export function trackProjectEvent(name) {
  try {
    if (typeof window === "undefined" || !EVENTS.has(name) || !isAnalyticsAllowed()) return;
    const location = window.location;
    if (isUmamiBlockedPath(location.pathname)) return;
    if (!PUBLIC_PATHS.has(location.pathname) || location.search || location.hash) return;
    if (typeof document !== "undefined" && document.referrer) {
      const referrer = new URL(document.referrer);
      if (referrer.origin !== location.origin || !PUBLIC_PATHS.has(referrer.pathname) ||
          referrer.search || referrer.hash) return;
    }
    const result = window.umami?.track((props) => ({
      ...sanitizeUmamiPayload(props, window.location, document.referrer),
      name,
    }));
    result?.catch?.(() => {});
  } catch {
    // Optional analytics must never interrupt the user flow.
  }
}
