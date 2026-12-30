// Optional Umami analytics loader (privacy-first, consent-gated, off by default).
// Loads https://cloud.umami.is/script.js only when ALL are true:
//   1. the build has VITE_UMAMI_WEBSITE_ID,
//   2. the visitor turned analytics on in cookie settings,
//   3. Do Not Track and Global Privacy Control are off,
//   4. the current path is a marketing page.
// data-auto-track stays false. Page views are sent only for marketing paths.
import { isAnalyticsAllowed, ANALYTICS_CONSENT_CHANGED_EVENT } from "./analyticsConsent.js";

const WEBSITE_ID = String(import.meta.env?.VITE_UMAMI_WEBSITE_ID || "").trim();
const SCRIPT_SRC = "https://cloud.umami.is/script.js";
const MARKETING_PATHS = new Set(["/", "/about", "/pricing", "/contact", "/landing", "/features", "/blog", "/faq", "/register", "/signup"]);
const BLOCKED_PATH = /^\/(chat|ai-chat|wellness-chat|journal|checkin|check-in|wellness-tools|tools|crisis|account|settings|dashboard|onboarding)(\/|$)/i;

let loaded = false;
let pendingPageView = false;

export function isUmamiBlockedPath(pathname = "") {
  const path = String(pathname || "");
  return BLOCKED_PATH.test(path) || path.startsWith("/tools/");
}

export function isUmamiMarketingPath(pathname = "") {
  const path = String(pathname || "");
  return MARKETING_PATHS.has(path) && !isUmamiBlockedPath(path);
}

function currentNonce() {
  const existing = document.querySelector("script[nonce]");
  return existing?.nonce || existing?.getAttribute("nonce") || "";
}

function canLoad() {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (!WEBSITE_ID) return false;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(WEBSITE_ID)) return false;
  if (!isAnalyticsAllowed()) return false;
  if (isUmamiBlockedPath(window.location.pathname)) return false;
  return true;
}

function sendPageView() {
  try {
    if (!isUmamiMarketingPath(window.location.pathname)) return;
    if (window.location.search || window.location.hash) return;
    if (!window.umami?.track) {
      pendingPageView = true;
      return;
    }
    pendingPageView = false;
    const result = window.umami.track();
    result?.catch?.(() => {});
  } catch {
    // Optional analytics must never break the app.
  }
}

function loadUmami() {
  try {
    if (loaded || !canLoad()) return;
    loaded = true;
    const script = document.createElement("script");
    script.defer = true;
    script.src = SCRIPT_SRC;
    script.setAttribute("data-website-id", WEBSITE_ID);
    script.setAttribute("data-auto-track", "false");
    script.setAttribute("data-do-not-track", "true");
    const nonce = currentNonce();
    if (nonce) script.setAttribute("nonce", nonce);
    script.addEventListener("load", () => {
      if (pendingPageView) sendPageView();
    });
    document.head.appendChild(script);
  } catch {
    loaded = false;
  }
}

export function trackUmamiPageView() {
  try {
    if (!canLoad() || !isUmamiMarketingPath(window.location.pathname)) return;
    loadUmami();
    sendPageView();
  } catch {
    // Optional analytics must never break the app.
  }
}

export function initUmami() {
  loadUmami();
  trackUmamiPageView();
  try {
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, (event) => {
      if (event?.detail?.analyticsEnabled) {
        loadUmami();
        trackUmamiPageView();
      }
    });
    window.addEventListener("popstate", () => trackUmamiPageView());
    const push = history.pushState.bind(history);
    history.pushState = (...args) => {
      const result = push(...args);
      trackUmamiPageView();
      return result;
    };
  } catch {
    // ignore
  }
}
