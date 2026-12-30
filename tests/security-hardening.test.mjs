import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("production framing, nonce CSP, and security headers are locked down", () => {
  const app = read("server/app.mjs");
  assert.match(app, /frameguard: \{ action: "sameorigin" \}/);
  assert.match(app, /"frame-ancestors": \["'self'"\]/);
  assert.doesNotMatch(app, /frame-ancestors": \["'self'", "https:\/\/replit.com"/);
  assert.match(app, /nonce-\$\{res\.locals\.cspNonce\}/);
  assert.match(app, /Permissions-Policy/);
  assert.match(app, /\/\.well-known\/security\.txt/);
  assert.match(app, /positivetalkspace@gmail.com/);
  assert.match(app, /Malformed JSON/);
  assert.match(app, /processDueDeletionRequests/);
});

test("unused Canva asset proxy is closed and reset links use the public host", () => {
  assert.match(read("server/routes/canva-oauth.mjs"), /asset-proxy[\s\S]*404/);
  assert.match(read("server/routes/account.mjs"), /https:\/\/mymentalhealthbuddy.com/);
  assert.doesNotMatch(read("server/routes/account.mjs"), /genuineloveproject\.com/);
});

test("Sentry drops bodies, emails, and journal or chat text", () => {
  const sentry = read("server/utils/sentry.mjs");
  assert.match(sentry, /delete event\.request\.data/);
  assert.match(sentry, /delete event\.user\.email/);
  assert.match(sentry, /journal\|chat\|message/);
});

test("privacy policy states OpenAI retention for abuse monitoring", () => {
  const privacy = read("client/src/legal/legalContent.ts");
  assert.match(privacy, /does not use data sent through its business API to train its models by default/);
  assert.match(privacy, /up to 30 days for abuse monitoring/);
});

test("account deletion processor imports the transactional email helper", () => {
  assert.match(read("server/account/processDeletionRequests.mjs"), /from "\.\.\/utils\/email\.mjs"/);
  assert.doesNotMatch(read("server/account/processDeletionRequests.mjs"), /from "\.\.\/services\/email\.mjs"/);
  assert.match(read("server/utils/email.mjs"), /export async function sendTransactionalEmail/);
});
