import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import spaPaths from "../server/spaPaths.generated.mjs";
import { isUmamiBlockedPath, isUmamiMarketingPath, sanitizeUmamiPayload, umamiPageViewUrl } from "../client/src/lib/umami.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const ALLOWED = new Set([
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

function allowedByRule(pathname) {
  const path = String(pathname || "");
  if (ALLOWED.has(path)) return true;
  if (path.startsWith("/blog/") && path.length > "/blog/".length) return true;
  if (path.startsWith("/learn/") && path.length > "/learn/".length) return true;
  return false;
}

test("Umami stays off unless a website id is configured, and blocked paths never load it", () => {
  const source = read("client/src/lib/umami.js");
  assert.match(source, /VITE_UMAMI_WEBSITE_ID/);
  assert.match(source, /if \(!WEBSITE_ID\) return false/);
  assert.match(source, /isAnalyticsAllowed/);
  assert.match(source, /data-auto-track", "false"/);
  assert.match(source, /data-do-not-track", "true"/);
  assert.match(source, /nonce/);
  assert.match(source, /isUmamiMarketingPath\(window\.location\.pathname\)/);
  assert.match(read("client/src/lib/analyticsConsent.js"), /globalPrivacyControl/);
  assert.match(read("client/src/lib/analyticsConsent.js"), /doNotTrack/);
  assert.match(read("ENV_CHECKLIST.md"), /VITE_UMAMI_WEBSITE_ID/);
  assert.match(read("server/app.mjs"), /https:\/\/cloud\.umami\.is/);
  assert.match(read("server/app.mjs"), /nonce-\$\{res\.locals\.cspNonce\}/);
  const appSource = read("server/app.mjs");
  const productionCsp = appSource.slice(appSource.indexOf("cloud.umami.is: optional"));
  assert.match(productionCsp, /"script-src": \[[^\]]*https:\/\/cloud\.umami\.is/);
  assert.match(productionCsp, /"connect-src": \[[^\]]*https:\/\/gateway\.umami\.is/);

  for (const path of ["/chat", "/journal", "/checkin", "/tools/phq9", "/tools/gad7", "/crisis", "/account", "/account/billing", "/mood", "/safety", "/start", "/mirror"]) {
    assert.equal(isUmamiBlockedPath(path), true, path);
    assert.equal(isUmamiMarketingPath(path), false, path);
  }
  for (const path of ["/", "/pricing", "/about", "/features", "/landing", "/blog", "/blog/gentle-daily-practice", "/learn", "/learn/articles", "/books", "/contact", "/faq"]) {
    assert.equal(isUmamiMarketingPath(path), true, path);
    assert.equal(isUmamiBlockedPath(path), false, path);
  }
});

test("Umami loads only on the marketing allowlist across every app route", () => {
  assert.ok(spaPaths.length > 100, "expected the generated route list");
  for (const path of spaPaths) {
    const allowed = allowedByRule(path);
    assert.equal(isUmamiMarketingPath(path), allowed, path);
    assert.equal(isUmamiBlockedPath(path), !allowed, path);
  }
  for (const path of ["/mood", "/safety", "/start", "/mirror", "/register", "/signup", "/journal", "/crisis"]) {
    assert.equal(isUmamiMarketingPath(path), false, path);
  }
});

test("marketing page views keep UTM parameters and checkout start sends only the plan", () => {
  assert.equal(
    umamiPageViewUrl("/pricing", "?utm_source=newsletter&utm_medium=email&utm_campaign=spring&checkout=1"),
    "/pricing?utm_source=newsletter&utm_medium=email&utm_campaign=spring",
  );
  assert.equal(umamiPageViewUrl("/pricing", ""), "/pricing");
  const source = read("client/src/lib/umami.js");
  assert.match(source, /data-before-send/);
  assert.match(source, /sanitizeUmamiPayload/);
  assert.doesNotMatch(source, /window\.location\.search \|\| window\.location\.hash/);
  assert.match(source, /name: "checkout_start"/);
  assert.match(source, /data: \{ plan: interval \}/);
  assert.match(read("client/src/pages/Pricing.jsx"), /trackUmamiCheckoutStart/);
  assert.doesNotMatch(read("client/src/pages/Pricing.jsx"), /checkout_start[\s\S]{0,80}email/);
});

test("checkout_start sends a sanitized url and a referrer with no query", () => {
  const payload = sanitizeUmamiPayload(
    {
      url: "http://127.0.0.1:5022/pricing?email=a@b.com&token=x&session_id=cs_123&utm_source=fb",
      referrer: "https://www.facebook.com/share?email=a@b.com&utm_source=fb#frag",
      name: "checkout_start",
      data: { plan: "monthly" },
    },
    {
      origin: "http://127.0.0.1:5022",
      pathname: "/pricing",
      search: "?email=a@b.com&token=x&session_id=cs_123&utm_source=fb",
    },
    "https://www.facebook.com/share?email=a@b.com&utm_source=fb#frag",
  );
  assert.equal(payload.url, "/pricing?utm_source=fb");
  assert.equal(payload.referrer, "https://www.facebook.com/share");
  assert.doesNotMatch(payload.url, /email=|token=|session_id=/);
  assert.doesNotMatch(payload.referrer, /\?|#/);
  assert.deepEqual(payload.data, { plan: "monthly" });
});

test("signup completion is an allowlisted Umami event", () => {
  assert.match(read("client/src/lib/projectAnalytics.js"), /signup_complete/);
  assert.match(read("client/src/pages/Register.jsx"), /trackProjectEvent\("signup_complete"\)/);
});
