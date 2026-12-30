import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  readUnsubscribeToken,
  redactUnsubscribeTokens,
  signUnsubscribeToken,
  unsubscribeHeaders,
} from "../server/services/emailUnsubscribe.mjs";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-unsubscribe-secret-value-32chars";

test("unsubscribe tokens round-trip, require two parts, and reject tampering", () => {
  const token = signUnsubscribeToken("user-123");
  assert.equal(token.split(".").length, 2);
  assert.equal(readUnsubscribeToken(token), "user-123");
  assert.equal(readUnsubscribeToken(token + ".extra"), null);
  assert.equal(readUnsubscribeToken(token + "x"), null);
  assert.equal(readUnsubscribeToken("not-a-token"), null);
  const headers = unsubscribeHeaders("user-123");
  assert.match(headers["List-Unsubscribe"], /^<https:\/\/www\.mymentalhealthbuddy\.com\/api\/email\/unsubscribe\?token=/);
  assert.equal(headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.equal(
    redactUnsubscribeTokens("/api/email/unsubscribe?token=abc.def&next=1"),
    "/api/email/unsubscribe?token=redacted&next=1",
  );
});

test("unsubscribe GET confirms without changing state, and digest settings stay public", () => {
  const app = readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/email-unsubscribe"/);
  assert.match(app, /path="\/settings\/email-digest">\{\(\) => <EmailDigest \/>\}/);
  assert.doesNotMatch(app, /path="\/settings\/email-digest">\{\(\) => <ProtectedRoute>/);
  const page = readFileSync(new URL("../client/src/pages/EmailUnsubscribe.jsx", import.meta.url), "utf8");
  assert.match(page, /button-confirm-unsubscribe/);
  assert.match(page, /method: "POST"/);
  assert.doesNotMatch(page, /useEffect/);
  const digest = readFileSync(new URL("../client/src/pages/settings/EmailDigest.jsx", import.meta.url), "utf8");
  assert.match(digest, /\/email-preferences/);
  assert.match(digest, /\/email-unsubscribe\?token=/);
  const routes = readFileSync(new URL("../server/routes/email.mjs", import.meta.url), "utf8");
  assert.match(routes, /router\.get\("\/unsubscribe", previewUnsubscribe\)/);
  assert.match(routes, /res\.redirect\(302/);
  assert.match(routes, /express\.urlencoded/);
  assert.doesNotMatch(readFileSync(new URL("../server/app.mjs", import.meta.url), "utf8"), /express\.urlencoded/);
  assert.match(routes, /result\.skipped && result\.success/);
  assert.match(routes, /router\.post\("\/unsubscribe", express\.urlencoded/);
  assert.match(routes, /readUnsubscribeToken/);
  assert.match(routes, /status\(503\)/);
  const csrf = readFileSync(new URL("../server/security/csrf.mjs", import.meta.url), "utf8");
  assert.match(csrf, /\/api\/email\/unsubscribe/);
  const email = readFileSync(new URL("../server/services/email.mjs", import.meta.url), "utf8");
  assert.match(email, /optionalEmailsAllowed/);
  assert.match(email, /marketingEmails === false/);
  assert.doesNotMatch(email, /digestEnabled === false/);
  assert.match(email, /lower\(u\.email\)/);
  assert.match(email, /Optional email preference lookup failed[\s\S]*throw error/);
  assert.match(email, /skipped: true/);
  assert.match(email, /List-Unsubscribe|unsubscribe\.headers/);
  assert.match(email, /Welcome email skipped because the unsubscribe link could not be created/);
  assert.doesNotMatch(email, /success: false, skipped: true/);
  const auth = readFileSync(new URL("../server/routes/auth.mjs", import.meta.url), "utf8");
  assert.match(auth, /if \(!result\?\.success\)/);
  assert.match(email, /sendChallengeReminder[\s\S]*optionalEmailsAllowed/);
  assert.match(email, /sendMilestoneEmail[\s\S]*optionalEmailsAllowed/);
  assert.match(routes, /result\.skipped/);
  assert.match(routes, /where\(eq\(userPreferences\.userId, userId\)\)/);
  const audit = readFileSync(new URL("../server/middleware/audit.mjs", import.meta.url), "utf8");
  assert.match(audit, /redactUnsubscribeTokens/);
});
