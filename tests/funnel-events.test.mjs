import test from "node:test";
import assert from "node:assert/strict";
import { analyticsEnabled, parseFunnelEvent } from "../server/funnelEvents.mjs";

test("analytics stays off unless ANALYTICS_ENABLED is true", () => {
  assert.equal(analyticsEnabled({}), false);
  assert.equal(analyticsEnabled({ ANALYTICS_ENABLED: "false" }), false);
  assert.equal(analyticsEnabled({ ANALYTICS_ENABLED: "true" }), true);
});

test("funnel events accept only the five named events and a path", () => {
  assert.equal(parseFunnelEvent({ event: "visit", path: "/pricing" }).ok, true);
  assert.equal(parseFunnelEvent({ event: "journal", path: "/journal" }).ok, false);
  assert.equal(parseFunnelEvent({ event: "visit", path: "/journal", note: "private" }).ok, false);
  assert.equal(parseFunnelEvent({ event: "signup", path: "/signup?email=a" }).ok, false);
});
