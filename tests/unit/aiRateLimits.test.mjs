import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { AI_RATE_LIMIT_MESSAGE } from "../../server/middleware/aiLimiters.mjs";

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

test("route list has no /api/therapy mount and unmounted AI route files are gone", () => {
  assert.doesNotMatch(APP_SOURCE, /\/api\/therapy/);
  assert.doesNotMatch(APP_SOURCE, /therapyRoutes/);
  assert.equal(existsSync(new URL("../../server/routes/therapy.mjs", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../server/routes/awareness.mjs", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../server/routes/auth.mjsmbMB", import.meta.url)), false);
});

test("guest reflection prompt limit and crisis route stay independent", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL is required to boot the server");
    return;
  }

  const port = 5095;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("../..", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      DATABASE_SSL: process.env.DATABASE_SSL || "false",
      OPENAI_API_KEY: "",
      AI_INTEGRATIONS_OPENAI_API_KEY: "",
      AI_GUEST_RATE_LIMIT_PER_MIN: "8",
      JWT_SECRET: process.env.JWT_SECRET || "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: process.env.SESSION_SECRET || "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: process.env.REPL_ID || "ci-only-nonproduction-repl-id",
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
    assert.match(ninthText, new RegExp(AI_RATE_LIMIT_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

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
