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

test("Sentry drops bodies, emails, and journal or chat text", async () => {
  const { scrubSentryEvent, scrubSentryBreadcrumb } = await import("../server/utils/sentry.mjs");
  const event = scrubSentryEvent({
    message: "failed for pat@example.com",
    request: {
      data: { journal: "private journal text" },
      cookies: { session: "secret" },
      headers: { authorization: "Bearer abc", cookie: "a=b" },
      query_string: "token=abc",
    },
    user: { id: "user-1", email: "pat@example.com", username: "pat" },
    extra: { chat: "chat secret text", note: "ok" },
    breadcrumbs: [{ message: "saved journal for pat@example.com", data: { journal: "private journal text", path: "/journal" } }],
    exception: { values: [{ value: "token eyJhbGciOiJIUzI1NiJ9.abc.def for pat@example.com" }] },
  });
  assert.equal(event.request.data, undefined);
  assert.equal(event.request.cookies, undefined);
  assert.equal(event.user.email, undefined);
  assert.equal(event.extra.chat, undefined);
  assert.match(event.message, /\[redacted-email\]/);
  assert.doesNotMatch(event.message, /pat@example.com/);
  assert.equal(event.breadcrumbs[0].data.journal, undefined);
  assert.doesNotMatch(event.breadcrumbs[0].message, /pat@example.com/);
  assert.doesNotMatch(event.exception.values[0].value, /pat@example.com/);
  assert.doesNotMatch(event.exception.values[0].value, /eyJ/);
  const crumb = scrubSentryBreadcrumb({ message: "chat from pat@example.com", data: { text: "chat secret text", route: "/chat" } });
  assert.equal(crumb.data.text, undefined);
  assert.doesNotMatch(crumb.message, /pat@example.com/);
  assert.match(read("server/app.mjs"), /req\.path === "\/" \|\| req\.path === "\/index\.html"/);
});

test("Sentry drops sentinel journal and chat text from user-content events", async () => {
  const { scrubSentryEvent } = await import("../server/utils/sentry.mjs");
  const sentinel = "SENTINEL_JOURNAL_CHAT_TEXT";
  const event = scrubSentryEvent({
    message: sentinel,
    transaction: "/api/chat",
    request: { url: "https://www.mymentalhealthbuddy.com/api/chat", data: { message: sentinel, text: sentinel } },
    extra: { content: sentinel, note: "ok" },
    contexts: { state: { value: sentinel } },
    exception: { values: [{ value: `failed while saving ${sentinel}` }] },
    breadcrumbs: [
      { category: "console", message: sentinel, data: { text: sentinel } },
      { category: "http", message: sentinel, data: { url: "/api/journal", content: sentinel } },
      { category: "ui.click", message: sentinel },
    ],
  });
  const serialized = JSON.stringify(event);
  assert.equal(serialized.includes(sentinel), false);
  assert.equal(event.request.data, undefined);
  assert.equal(event.exception.values[0].value, "Request failed");
  assert.equal(event.message, "Request failed");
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
