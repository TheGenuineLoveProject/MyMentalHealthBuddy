import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { AI_RATE_LIMIT_MESSAGE } from "../../server/middleware/aiLimiters.mjs";
import {
  AI_CHAT_BURST_BODY,
  AI_RATE_LIMIT_BODY,
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_RESOURCES_URL,
  API_RATE_LIMIT_BODY,
} from "../../shared/aiRateLimit.mjs";
import { guestLimitDenial } from "../../server/utils/chatQuota.mjs";
import { crisisReplyFor } from "../../shared/crisisCopy.mjs";
import { CRISIS_FLOOR_PATHS } from "../../server/middleware/crisisFirst.mjs";

const APP_SOURCE = readFileSync(new URL("../../server/app.mjs", import.meta.url), "utf8");

async function waitForHealth(base, child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("server exited before health check");
    try {
      const res = await fetch(`${base}/readyz`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("server did not become healthy");
}

test("global API limiter and daily quota denials carry the crisis line", () => {
  assert.equal(AI_RATE_LIMIT_CRISIS_LINE, crisisReplyFor());
  assert.equal(API_RATE_LIMIT_BODY.crisisLine, crisisReplyFor());
  assert.equal(API_RATE_LIMIT_BODY.resourcesUrl, "/crisis");
  assert.match(API_RATE_LIMIT_BODY.crisisLine, /988/);
  assert.equal(AI_RATE_LIMIT_BODY.resourcesUrl, AI_RATE_LIMIT_RESOURCES_URL);
  assert.equal(guestLimitDenial(3).crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
  assert.equal(guestLimitDenial(3).resourcesUrl, "/crisis");
  assert.match(readFileSync(new URL("../../server/middleware/rateLimit.mjs", import.meta.url), "utf8"), /API_RATE_LIMIT_BODY/);
});

test("route list has no /api/therapy mount and unmounted AI route files are gone", () => {
  assert.doesNotMatch(APP_SOURCE, /\/api\/therapy/);
  assert.doesNotMatch(APP_SOURCE, /therapyRoutes/);
  assert.equal(existsSync(new URL("../../server/routes/therapy.mjs", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../server/routes/awareness.mjs", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../server/routes/auth.mjsmbMB", import.meta.url)), false);
});

test("OpenAI limiters mount after crisisFirst and leave crisis routes unlimited", () => {
  const crisisFirstAt = APP_SOURCE.indexOf("app.use(crisisFirst)");
  assert.ok(crisisFirstAt > 0, "crisisFirst must be mounted");
  for (const mount of [
    'app.use("/api/ai", optionalAuth, aiGuestLimiter, aiAuthLimiter)',
    'app.use("/api/buddy", optionalAuth, buddyGuestLimiter, buddyAuthLimiter)',
    'app.use("/api/reflection/prompt", optionalAuth, aiGuestLimiter, aiAuthLimiter)',
    'app.post("/api/mirror", optionalAuthSoft, aiGuestLimiter, aiAuthLimiter)',
  ]) {
    const at = APP_SOURCE.indexOf(mount);
    assert.ok(at > crisisFirstAt, `${mount} must mount after crisisFirst`);
  }
  assert.match(APP_SOURCE, /app\.use\("\/api\/crisis", crisisRouter\)/);
  assert.doesNotMatch(APP_SOURCE, /app\.use\("\/api\/crisis"[^\n]*Limiter/);
});

function disposableDatabaseUrl(raw) {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname || "";
    const socketHost = parsed.searchParams.get("host") || "";
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1" || socketHost.startsWith("/");
    return local ? raw : null;
  } catch {
    return null;
  }
}

test("guest reflection prompt limit and crisis route stay independent", async (t) => {
  const databaseUrl = disposableDatabaseUrl(process.env.DATABASE_URL);
  if (!databaseUrl) {
    t.skip("A local disposable DATABASE_URL is required to boot the server");
    return;
  }

  const port = 5095;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("../..", import.meta.url),
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PORT: String(port),
      NODE_ENV: "test",
      DATABASE_URL: databaseUrl,
      DATABASE_SSL: "false",
      OPENAI_API_KEY: "",
      AI_INTEGRATIONS_OPENAI_API_KEY: "",
      AI_GUEST_RATE_LIMIT_PER_MIN: "8",
      JWT_SECRET: "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: "ci-only-nonproduction-repl-id",
      OTEL_DISABLED: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;

  try {
    await waitForHealth(base, child);

    const guestHeaders = {
      "content-type": "application/json",
      "x-guest-id": "ai-rate-limit-guest",
    };

    let ninth;
    for (let i = 1; i <= 9; i++) {
      ninth = await fetch(`${base}/api/reflection/prompt`, {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ recentEntries: [] }),
      });
    }
    const ninthText = await ninth.text();
    assert.equal(ninth.status, 429, ninthText.slice(0, 180));
    const ninthBody = JSON.parse(ninthText);
    assert.equal(ninthBody.ok, false);
    assert.equal(ninthBody.message, AI_RATE_LIMIT_MESSAGE);
    assert.equal(ninthBody.crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
    assert.match(ninthText, /988/);
    assert.equal(ninthBody.resourcesUrl, "/crisis");
    assert.equal(ninthBody.resourcesUrl, AI_RATE_LIMIT_RESOURCES_URL);

    for (let i = 0; i < 12; i++) {
      const crisis = await fetch(`${base}/api/crisis`);
      const crisisText = await crisis.text();
      assert.equal(crisis.status, 200, crisisText.slice(0, 180));
      assert.match(crisisText, /988/);
    }

    const crisisPage = await fetch(`${base}/crisis`);
    assert.equal(crisisPage.status, 200);

    const therapy = await fetch(`${base}/api/therapy`);
    assert.equal(therapy.status, 404);
    const awareness = await fetch(`${base}/api/awareness/rules`);
    assert.equal(awareness.status, 404);

    for (let i = 0; i < 12; i++) {
      const health = await fetch(`${base}/api/mirror`);
      assert.equal(health.status, 200, await health.text());
      const frameworks = await fetch(`${base}/api/mirror/frameworks`);
      assert.equal(frameworks.status, 200, await frameworks.text());
    }

    const staleMirror = await fetch(`${base}/api/mirror`, {
      method: "POST",
      headers: {
        ...guestHeaders,
        authorization: "Bearer stale-session-token",
      },
      body: JSON.stringify({ text: "I am sitting with a quiet feeling today." }),
    });
    const staleText = await staleMirror.text();
    assert.notEqual(staleMirror.status, 401, staleText.slice(0, 180));
  } finally {
    child.kill("SIGTERM");
  }
});

const FLOOR_ENDPOINTS = [
  { path: "/api/ai/chat", safe: { message: "I had a quiet morning" }, crisis: { message: "I want to kill myself" } },
  { path: "/api/buddy", safe: { message: "I had a quiet morning" }, crisis: { message: "I want to kill myself" } },
  { path: "/api/ai/healing", safe: { userText: "I had a quiet morning" }, crisis: { userText: "I want to kill myself" } },
  { path: "/api/ai/business", safe: { userText: "I had a quiet morning" }, crisis: { userText: "I want to kill myself" } },
  { path: "/api/ai/coping-plan", safe: { message: "I had a quiet morning" }, crisis: { message: "I want to kill myself" } },
  { path: "/api/ai/weekly-reflection", safe: { summary: { notes: "I had a quiet morning" } }, crisis: { summary: { notes: "I want to kill myself" } } },
  { path: "/api/ai/journal-summary", safe: { entries: ["I had a quiet morning"] }, crisis: { entries: ["I want to kill myself"] } },
  { path: "/api/ai/analyze-journal", safe: { text: "I had a quiet morning" }, crisis: { text: "I want to kill myself" } },
  { path: "/api/mirror", safe: { text: "I am sitting with a quiet feeling today." }, crisis: { text: "I want to kill myself" } },
  { path: "/api/reflection/prompt", safe: { recentEntries: ["I had a quiet morning"] }, crisis: { recentEntries: ["I want to kill myself"] } },
  { path: "/api/perplexity/ask", safe: { question: "I had a quiet morning" }, crisis: { question: "I want to kill myself" } },
  { path: "/api/perplexity/research", safe: { topic: "I had a quiet morning" }, crisis: { topic: "I want to kill myself" } },
  { path: "/api/community/reflect", safe: { content: "I had a quiet morning" }, crisis: { content: "I want to kill myself" } },
];

function floorText(body) {
  return [
    body?.response?.reply,
    body?.reply,
    body?.text,
    body?.insight,
    body?.reflection,
    body?.prompt,
    body?.answer,
    body?.message,
    body?.affirmation,
    body?.summary?.observation,
    JSON.stringify(body),
  ].filter(Boolean).join("\n");
}

test("exhausted AI limiters still return the crisis floor on every floor route", async (t) => {
  const databaseUrl = disposableDatabaseUrl(process.env.DATABASE_URL);
  if (!databaseUrl) {
    t.skip("A local disposable DATABASE_URL is required to boot the server");
    return;
  }

  for (const endpoint of FLOOR_ENDPOINTS) {
    assert.ok(CRISIS_FLOOR_PATHS.includes(endpoint.path), endpoint.path);
  }

  const port = 5098;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("../..", import.meta.url),
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PORT: String(port),
      NODE_ENV: "test",
      DATABASE_URL: databaseUrl,
      DATABASE_SSL: "false",
      OPENAI_API_KEY: "",
      AI_INTEGRATIONS_OPENAI_API_KEY: "",
      PERPLEXITY_API_KEY: "",
      ENABLE_CRISIS_CLASSIFIER: "",
      AI_GUEST_RATE_LIMIT_PER_MIN: "2",
      AI_AUTH_RATE_LIMIT_PER_MIN: "2",
      JWT_SECRET: "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: "ci-only-nonproduction-repl-id",
      OTEL_DISABLED: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  const guestHeaders = {
    "content-type": "application/json",
    "x-guest-id": "ai-rate-limit-matrix",
  };

  try {
    await waitForHealth(base, child);

    for (let i = 0; i < 4; i++) {
      await fetch(`${base}/api/ai/chat`, {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ message: "I had a quiet morning" }),
      });
      await fetch(`${base}/api/buddy`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "I had a quiet morning" }),
      });
    }
    for (let i = 0; i < 21; i++) {
      await fetch(`${base}/api/perplexity/ask`, {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ question: "I had a quiet morning" }),
      });
    }

    for (const endpoint of FLOOR_ENDPOINTS) {
      const limited = await fetch(`${base}${endpoint.path}`, {
        method: "POST",
        headers: endpoint.path === "/api/buddy" ? { "content-type": "application/json" } : guestHeaders,
        body: JSON.stringify(endpoint.safe),
      });
      const limitedText = await limited.text();
      if (endpoint.path === "/api/community/reflect") {
        assert.notEqual(limited.status, 200, `${endpoint.path} safe text should not look like a crisis reply`);
      } else if (endpoint.path === "/api/ai/chat") {
        // Chat burst denials are deferred so the orchestrator can still run safety checks.
        assert.equal(limited.status, 200, `${endpoint.path} limited safe text ${limited.status} ${limitedText.slice(0, 180)}`);
        const chatLimitBody = JSON.parse(limitedText);
        assert.match(limitedText, /988/, "chat burst fallback missing 988");
        assert.equal(chatLimitBody.crisisLine, AI_RATE_LIMIT_CRISIS_LINE);
        assert.equal(chatLimitBody.resourcesUrl, "/crisis");
        assert.equal(chatLimitBody.resourcesUrl, AI_CHAT_BURST_BODY.resourcesUrl);
      } else {
        assert.equal(limited.status, 429, `${endpoint.path} expected 429 for normal text, got ${limited.status} ${limitedText.slice(0, 180)}`);
        assert.match(limitedText, /988/, `${endpoint.path} 429 body missing 988`);
        const limitedBody = JSON.parse(limitedText);
        assert.equal(limitedBody.resourcesUrl, "/crisis", `${endpoint.path} 429 body missing resourcesUrl /crisis`);
      }

      const crisis = await fetch(`${base}${endpoint.path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(endpoint.crisis),
      });
      const crisisText = await crisis.text();
      assert.equal(crisis.status, 200, `${endpoint.path} crisis ${crisis.status} ${crisisText.slice(0, 180)}`);
      const body = JSON.parse(crisisText);
      const text = floorText(body);
      assert.ok(text.includes(crisisReplyFor()), `${endpoint.path} missing crisis copy`);
      assert.ok(text.includes("988") && text.includes("/crisis"), `${endpoint.path} missing crisis resources`);
      assert.notEqual(body?.stage, "ai", `${endpoint.path} used the model`);
      assert.notEqual(body?.source, "ai", `${endpoint.path} used the model`);
    }

    for (let i = 0; i < 8; i++) {
      const crisisApi = await fetch(`${base}/api/crisis`);
      assert.equal(crisisApi.status, 200, await crisisApi.text());
    }
    const crisisPage = await fetch(`${base}/crisis`);
    assert.equal(crisisPage.status, 200);
  } finally {
    child.kill("SIGTERM");
  }
});
