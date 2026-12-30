import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { signUnsubscribeToken, readUnsubscribeToken } from "../server/services/emailUnsubscribe.mjs";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-unsubscribe-secret-value-32chars";

test("unsubscribe tokens round-trip and reject tampering", () => {
  const token = signUnsubscribeToken("user-123");
  assert.equal(readUnsubscribeToken(token), "user-123");
  assert.equal(readUnsubscribeToken(token + "x"), null);
  assert.equal(readUnsubscribeToken("not-a-token"), null);
});

test("unsubscribe and digest settings do not require a login redirect", () => {
  const app = readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/email-unsubscribe"/);
  assert.match(app, /path="\/settings\/email-digest">\{\(\) => <EmailDigest \/>\}/);
  assert.doesNotMatch(app, /path="\/settings\/email-digest">\{\(\) => <ProtectedRoute>/);
  const digest = readFileSync(new URL("../client/src/pages/settings/EmailDigest.jsx", import.meta.url), "utf8");
  assert.match(digest, /\/email-preferences/);
  assert.match(digest, /\/email-unsubscribe\?token=/);
  const routes = readFileSync(new URL("../server/routes/email.mjs", import.meta.url), "utf8");
  assert.match(routes, /router\.post\("\/unsubscribe"/);
  const csrf = readFileSync(new URL("../server/security/csrf.mjs", import.meta.url), "utf8");
  assert.match(csrf, /\/api\/email\/unsubscribe/);
  const email = readFileSync(new URL("../server/services/email.mjs", import.meta.url), "utf8");
  assert.match(email, /optionalEmailsAllowed/);
  assert.match(email, /marketingEmails === false/);
  assert.doesNotMatch(email, /digestEnabled === false/);
  assert.match(email, /lower\(u\.email\)/);
  assert.match(email, /Optional email preference lookup failed[\s\S]*throw error/);
  assert.match(email, /skipped: true/);
  assert.match(email, /sendChallengeReminder[\s\S]*optionalEmailsAllowed/);
  assert.match(email, /sendMilestoneEmail[\s\S]*optionalEmailsAllowed/);
  assert.match(routes, /result\.skipped/);
  assert.match(routes, /where\(eq\(userPreferences\.userId, userId\)\)/);
});
