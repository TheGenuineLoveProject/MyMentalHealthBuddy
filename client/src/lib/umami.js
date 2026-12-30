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
const MARKETING_PATHS = new Set([
  "/",
  "/pricing",
  "/about",
  "/features",
  "/landing",
  "/blog",
  "/learn",
  "/books",
  "/contact",
  "/faq",
]);

let loaded = false;
let pendingPageView = false;
let pendingCheckoutPlan = "";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"];

// Keep the marketing path and the three UTM parameters Umami uses for its
// campaign report. Other query values stay out of the page-view URL.
export function umamiPageViewUrl(pathname = "", search = "") {
  const path = normalizePath(pathname);
  const incoming = new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const kept = new URLSearchParams();
  for (const key of UTM_KEYS) {
    const value = incoming.get(key);
    if (value) kept.set(key, value.slice(0, 200));
  }
  const query = kept.toString();
  return query ? `${path}?${query}` : path;
}

export function umamiSafeReferrer(referrer = "", origin = "") {
  const raw = String(referrer || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw, origin || "https://www.mymentalhealthbuddy.com");
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "";
  }
}

export function sanitizeUmamiPayload(payload = {}, location = {}, referrer = "") {
  const next = payload && typeof payload === "object" ? { ...payload } : {};
  next.url = umamiPageViewUrl(location.pathname || "/", location.search || "");
  next.referrer = umamiSafeReferrer(referrer || next.referrer || "", location.origin || "");
  return next;
}

function currentSanitizedPayload(payload = {}) {
  const location = typeof window !== "undefined" ? window.location : {};
  const referrer = typeof document !== "undefined" ? document.referrer : "";
  return sanitizeUmamiPayload(payload, location, referrer);
}

function normalizePath(pathname = "") {
  const path = String(pathname || "").split("?")[0].split("#")[0];
  if (!path || path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
}

export function isUmamiMarketingPath(pathname = "") {
  const path = normalizePath(pathname);
  if (MARKETING_PATHS.has(path)) return true;
  if (path.startsWith("/blog/") && path.length > "/blog/".length) return true;
  if (path.startsWith("/learn/") && path.length > "/learn/".length) return true;
  return false;
}

export function isUmamiBlockedPath(pathname = "") {
  return !isUmamiMarketingPath(pathname);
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
  if (!isUmamiMarketingPath(window.location.pathname)) return false;
  return true;
}

function sendPageView() {
  try {
    if (!isUmamiMarketingPath(window.location.pathname)) return;
    if (window.location.hash) return;
    if (!window.umami?.track) {
      pendingPageView = true;
      return;
    }
    pendingPageView = false;
    const result = window.umami.track((props) => currentSanitizedPayload(props));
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
    window.mmhbUmamiBeforeSend = (_type, payload) => currentSanitizedPayload(payload);
    script.setAttribute("data-before-send", "mmhbUmamiBeforeSend");
    const nonce = currentNonce();
    if (nonce) script.setAttribute("nonce", nonce);
    script.addEventListener("load", () => {
      if (pendingPageView) sendPageView();
      if (pendingCheckoutPlan) trackUmamiCheckoutStart(pendingCheckoutPlan);
    });
    document.head.appendChild(script);
  } catch {
    loaded = false;
  }
}

export function trackUmamiCheckoutStart(plan) {
  try {
    const interval = plan === "yearly" ? "yearly" : plan === "monthly" ? "monthly" : "";
    if (!interval || !canLoad() || window.location.pathname !== "/pricing") return;
    if (!window.umami?.track) {
      pendingCheckoutPlan = interval;
      loadUmami();
      return;
    }
    pendingCheckoutPlan = "";
    const result = window.umami.track((props) => ({
      ...currentSanitizedPayload(props),
      name: "checkout_start",
      data: { plan: interval },
    }));
    result?.catch?.(() => {});
  } catch {
    // Optional analytics must never break checkout.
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
