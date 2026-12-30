import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyticsEnabled, parseFunnelEvent } from "../server/funnelEvents.mjs";

test("analytics stays off unless ANALYTICS_ENABLED is true", () => {
  assert.equal(analyticsEnabled({}), false);
  assert.equal(analyticsEnabled({ ANALYTICS_ENABLED: "false" }), false);
  assert.equal(analyticsEnabled({ ANALYTICS_ENABLED: "true" }), true);
});

import { analyticsRequestAllowed, allowedAnalyticsPath } from "../server/funnelEvents.mjs";

test("funnel events accept only the five named events and a path", () => {
  assert.equal(parseFunnelEvent({ event: "visit", path: "/pricing" }).ok, true);
  assert.equal(parseFunnelEvent({ event: "journal", path: "/journal" }).ok, false);
  assert.equal(parseFunnelEvent({ event: "visit", path: "/journal", note: "private" }).ok, false);
  assert.equal(parseFunnelEvent({ event: "signup", path: "/signup?email=a" }).ok, false);
  assert.equal(allowedAnalyticsPath("/crisis"), false);
  assert.equal(allowedAnalyticsPath("/journal"), false);
  assert.equal(allowedAnalyticsPath("/%6Aournal/secret"), false);
  assert.equal(allowedAnalyticsPath("/pricing/private-note"), false);
});

test("funnel client sends a CSRF token and honors opt-out and Do Not Track", () => {
  const funnel = readFileSync(new URL("../client/src/lib/funnel.ts", import.meta.url), "utf8");
  const csrf = readFileSync(new URL("../server/security/csrf.mjs", import.meta.url), "utf8");
  assert.match(funnel, /x-csrf-token|csrfHeaders/);
  assert.match(funnel, /analytics_opt_out/);
  assert.match(funnel, /yes/);
  assert.doesNotMatch(csrf, /\/api\/analytics\/event"\) return next/);
  assert.match(csrf, /\/api\/funnel\/event/);
});

test("analytics writes nothing when disabled, without consent, or with DNT or GPC", () => {
  const req = (headers) => ({ headers, get: (name) => headers[name] });
  assert.equal(analyticsRequestAllowed(req({ "x-analytics-consent": "granted" }), {}), false);
  assert.equal(analyticsRequestAllowed(req({}), { ANALYTICS_ENABLED: "true" }), false);
  assert.equal(analyticsRequestAllowed(req({ "x-analytics-consent": "granted", dnt: "1" }), { ANALYTICS_ENABLED: "true" }), false);
  assert.equal(analyticsRequestAllowed(req({ "x-analytics-consent": "granted", "sec-gpc": "1" }), { ANALYTICS_ENABLED: "true" }), false);
  assert.equal(analyticsRequestAllowed(req({ "x-analytics-consent": "granted" }), { ANALYTICS_ENABLED: "true" }), true);
});

test("analytics event route returns before writing when disabled", () => {
  const source = readFileSync(new URL("../server/routes/analytics-events.mjs", import.meta.url), "utf8");
  const guard = source.indexOf("analyticsRequestAllowed");
  const insert = source.indexOf("db.insert");
  assert.ok(guard >= 0 && insert > guard);
  assert.match(source, /status\(204\)/);
});
