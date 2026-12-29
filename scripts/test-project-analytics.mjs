import assert from "node:assert/strict";
import { trackProjectEvent } from "../client/src/lib/projectAnalytics.js";

let consent = true;
let blockedStorage = false;
const calls = [];
globalThis.localStorage = { getItem(key) {
  if (blockedStorage) throw new Error("Storage denied");
  return key === "glp_cookie_consent" ? JSON.stringify({ preferences: { analytics: consent } }) : null;
} };
globalThis.window = {
  location: { pathname: "/", search: "", hash: "", origin: "https://example.test" },
  umami: { track: (...args) => calls.push(args) },
};
globalThis.document = { referrer: "" };
const events = ["newsletter_submitted", "newsletter_subscription_confirmed", "newsletter_submission_failed"];
for (const event of events) trackProjectEvent(event, { email: "must-not-be-sent" });
assert.deepEqual(calls, events.map(event => [event]));
const denied = (setup, restore) => {
  setup();
  const before = calls.length;
  trackProjectEvent(events[0]);
  assert.equal(calls.length, before);
  restore();
};
denied(() => { consent = false; }, () => { consent = true; });
denied(() => { blockedStorage = true; }, () => { blockedStorage = false; });
denied(() => { window.location.pathname = "/journal"; }, () => { window.location.pathname = "/"; });
denied(() => { window.location.search = "?email=private"; }, () => { window.location.search = ""; });
denied(() => { window.location.hash = "#private"; }, () => { window.location.hash = ""; });
denied(() => { document.referrer = "https://example.test/journal"; }, () => { document.referrer = ""; });
const before = calls.length;
trackProjectEvent("unapproved_event");
assert.equal(calls.length, before);
window.umami = undefined;
assert.doesNotThrow(() => trackProjectEvent(events[0]));
window.umami = { track() { throw new Error("Tracker unavailable"); } };
assert.doesNotThrow(() => trackProjectEvent(events[0]));
window.umami = { track: () => Promise.reject(new Error("Tracker unavailable")) };
trackProjectEvent(events[0]);
await new Promise(resolve => setTimeout(resolve, 0));
console.log("PASS: event allowlist, payload exclusion, consent, denied storage, private URLs/referrers, and tracker failures");
