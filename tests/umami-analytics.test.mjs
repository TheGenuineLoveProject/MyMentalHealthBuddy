import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isUmamiBlockedPath, isUmamiMarketingPath } from "../client/src/lib/umami.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Umami stays off unless a website id is configured, and blocked paths never load it", () => {
  const source = read("client/src/lib/umami.js");
  assert.match(source, /VITE_UMAMI_WEBSITE_ID/);
  assert.match(source, /if \(!WEBSITE_ID\) return false/);
  assert.match(source, /isAnalyticsAllowed/);
  assert.match(source, /data-auto-track", "false"/);
  assert.match(source, /data-do-not-track", "true"/);
  assert.match(source, /nonce/);
  assert.match(read("client/src/lib/analyticsConsent.js"), /globalPrivacyControl/);
  assert.match(read("client/src/lib/analyticsConsent.js"), /doNotTrack/);
  assert.match(read("ENV_CHECKLIST.md"), /VITE_UMAMI_WEBSITE_ID/);
  assert.match(read("server/app.mjs"), /https:\/\/cloud\.umami\.is/);
  assert.match(read("server/app.mjs"), /nonce-\$\{res\.locals\.cspNonce\}/);

  for (const path of ["/chat", "/journal", "/checkin", "/tools/phq9", "/tools/gad7", "/crisis", "/account", "/account/billing"]) {
    assert.equal(isUmamiBlockedPath(path), true, path);
    assert.equal(isUmamiMarketingPath(path), false, path);
  }
  assert.equal(isUmamiMarketingPath("/"), true);
  assert.equal(isUmamiMarketingPath("/pricing"), true);
  assert.equal(isUmamiMarketingPath("/about"), true);
});

test("signup completion is an allowlisted Umami event", () => {
  assert.match(read("client/src/lib/projectAnalytics.js"), /signup_complete/);
  assert.match(read("client/src/pages/Register.jsx"), /trackProjectEvent\("signup_complete"\)/);
});
