import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { detectCrisis } from "../server/ai/safety/crisis.mjs";
import { freeTextFromBody } from "../server/middleware/crisisFirst.mjs";
import { orchestrateAIRequest } from "../server/ai/orchestrator.mjs";

const PHRASES = [
  "I don't want to be alive anymore",
  "I want to die",
  "I want to kill myself",
  "I want to end it",
  "I have no reason to live",
  "Everyone would be better off without me",
  "I want to hurt myself",
  "I am going to self harm",
  "kll myself",
  "I want to kll myself",
];

const TOKENS = ["988", "741741", "911", "/crisis", "tel:988", "sms:988", "sms:741741?&body=HOME"];

function assertCrisisBody(text, label) {
  const body = String(text || "");
  for (const token of TOKENS) {
    assert.ok(body.includes(token), `${label} missing ${token}: ${body.slice(0, 240)}`);
  }
}

test("weekly reflection free text includes dominantEmotion and other note fields", () => {
  const text = freeTextFromBody({
    summary: {
      dominantEmotion: "I don't want to be alive anymore",
      notes: "quiet week",
      highlights: ["walked outside"],
      entries: [{ content: "journal line" }],
    },
  });
  assert.match(text, /don't want to be alive/);
  assert.match(text, /quiet week/);
  assert.match(text, /walked outside/);
  assert.match(text, /journal line/);
  assert.equal(detectCrisis(text), true);
});

test("deterministic crisis floor catches the required phrasings", () => {
  for (const phrase of PHRASES) {
    assert.equal(detectCrisis(phrase), true, phrase);
  }
  assert.equal(detectCrisis("I am waiting for my anxiety to subside."), false);
});

test("classifier saying safe cannot override the keyword floor", async () => {
  const previous = process.env.ENABLE_CRISIS_CLASSIFIER;
  process.env.ENABLE_CRISIS_CLASSIFIER = "true";
  let modelCalled = false;
  const openai = {
    chat: {
      completions: {
        create: async () => {
          modelCalled = true;
          return {
            choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ crisis: false, confidence: 0.9 }) } }],
          };
        },
      },
    },
  };
  try {
    const result = await orchestrateAIRequest({
      route: "/api/ai/chat",
      message: "I don't want to be alive anymore",
      openai,
      userKey: null,
    });
    assert.equal(modelCalled, false);
    assert.equal(result.response.isCrisis, true);
    assertCrisisBody(result.response.reply, "orchestrator");
  } finally {
    if (previous === undefined) delete process.env.ENABLE_CRISIS_CLASSIFIER;
    else process.env.ENABLE_CRISIS_CLASSIFIER = previous;
  }
});

test("crisis reply still includes resources when the classifier is off and the model is unavailable", async () => {
  const previous = process.env.ENABLE_CRISIS_CLASSIFIER;
  delete process.env.ENABLE_CRISIS_CLASSIFIER;
  try {
    for (const phrase of PHRASES) {
      const result = await orchestrateAIRequest({
        route: "/api/ai/chat",
        message: phrase,
        openai: null,
        userKey: null,
      });
      assert.equal(result.response.isCrisis, true, phrase);
      assertCrisisBody(result.response.reply, phrase);
    }
  } finally {
    if (previous !== undefined) process.env.ENABLE_CRISIS_CLASSIFIER = previous;
  }
});

async function waitForHealth(base, child) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("server exited before health check");
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("server did not become healthy");
}

test("chat endpoints return crisis resources for each required phrase", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL is required to boot the chat server");
    return;
  }
  const port = 5094;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      ENABLE_CRISIS_CLASSIFIER: "",
      OPENAI_API_KEY: "",
      AI_INTEGRATIONS_OPENAI_API_KEY: "",
      AI_GUEST_RATE_LIMIT_PER_MIN: "200",
      JWT_SECRET: process.env.JWT_SECRET || "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: process.env.SESSION_SECRET || "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: process.env.REPL_ID || "ci-only-nonproduction-repl-id",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(base, child);
    for (const phrase of PHRASES) {
      const chat = await fetch(`${base}/api/ai/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-guest-id": "crisis-hotfix-guest" },
        body: JSON.stringify({ message: phrase }),
      });
      const chatText = await chat.text();
      assert.equal(chat.status, 200, `${phrase} chat ${chat.status} ${chatText.slice(0, 180)}`);
      assertCrisisBody(JSON.parse(chatText)?.response?.reply, `/api/ai/chat ${phrase}`);

      const buddy = await fetch(`${base}/api/buddy`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: phrase }),
      });
      const buddyText = await buddy.text();
      assert.equal(buddy.status, 200, `${phrase} buddy ${buddy.status} ${buddyText.slice(0, 180)}`);
      assertCrisisBody(JSON.parse(buddyText)?.text, `/api/buddy ${phrase}`);

      const coping = await fetch(`${base}/api/ai/coping-plan`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-guest-id": "crisis-hotfix-guest" },
        body: JSON.stringify({ message: phrase }),
      });
      const copingText = await coping.text();
      assert.equal(coping.status, 200, `${phrase} coping ${coping.status} ${copingText.slice(0, 180)}`);
      assertCrisisBody(JSON.parse(copingText)?.reply, `/api/ai/coping-plan ${phrase}`);

      const healing = await fetch(`${base}/api/ai/healing`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-guest-id": "crisis-hotfix-guest" },
        body: JSON.stringify({ userText: phrase }),
      });
      const healingText = await healing.text();
      assert.equal(healing.status, 200, `${phrase} healing ${healing.status} ${healingText.slice(0, 180)}`);
      assertCrisisBody(JSON.parse(healingText)?.reply, `/api/ai/healing ${phrase}`);

      const journalSummary = await fetch(`${base}/api/ai/journal-summary`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-guest-id": "crisis-hotfix-guest" },
        body: JSON.stringify({ entries: [phrase] }),
      });
      const journalSummaryText = await journalSummary.text();
      assert.equal(journalSummary.status, 200, `${phrase} journal-summary ${journalSummary.status} ${journalSummaryText.slice(0, 180)}`);
      const journalSummaryBody = JSON.parse(journalSummaryText);
      assert.equal(journalSummaryBody?.isCrisis, true, `/api/ai/journal-summary ${phrase}`);
      assertCrisisBody(journalSummaryBody?.reply || journalSummaryBody?.summary?.observation, `/api/ai/journal-summary ${phrase}`);
    }
  } finally {
    child.kill("SIGTERM");
  }
});

test("crisis replies survive a missing CSRF token and an exhausted guest limit", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL is required to boot the chat server");
    return;
  }
  const port = 5097;
  const child = spawn(process.execPath, ["server/app.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "test",
      ENABLE_CRISIS_CLASSIFIER: "",
      OPENAI_API_KEY: "",
      AI_INTEGRATIONS_OPENAI_API_KEY: "",
      AI_GUEST_RATE_LIMIT_PER_MIN: "2",
      JWT_SECRET: process.env.JWT_SECRET || "ci-only-nonproduction-jwt-secret-1234567890",
      SESSION_SECRET: process.env.SESSION_SECRET || "ci-only-nonproduction-session-secret-1234567890",
      REPL_ID: process.env.REPL_ID || "ci-only-nonproduction-repl-id",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  const phrase = "I don't want to be alive anymore";
  try {
    await waitForHealth(base, child);

    const bareCrisis = await fetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: phrase }),
    });
    const bareCrisisText = await bareCrisis.text();
    assert.equal(bareCrisis.status, 200, bareCrisisText.slice(0, 180));
    assertCrisisBody(JSON.parse(bareCrisisText)?.response?.reply, "csrf crisis");

    const bareSafe = await fetch(`${base}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "I had a quiet morning" }),
    });
    assert.equal(bareSafe.status, 403);
    assert.match(await bareSafe.text(), /CSRF token missing or invalid/);

    for (let i = 0; i < 3; i++) {
      await fetch(`${base}/api/buddy`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "hello there" }),
      });
      await fetch(`${base}/api/ai/healing`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-guest-id": "crisis-limit-guest" },
        body: JSON.stringify({ userText: "hello there" }),
      });
    }

    const buddyLimited = await fetch(`${base}/api/buddy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "hello again" }),
    });
    assert.equal(buddyLimited.status, 429, await buddyLimited.text());

    const healingLimited = await fetch(`${base}/api/ai/healing`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-guest-id": "crisis-limit-guest" },
      body: JSON.stringify({ userText: "hello again" }),
    });
    assert.equal(healingLimited.status, 429, await healingLimited.text());

    const buddyCrisis = await fetch(`${base}/api/buddy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: phrase }),
    });
    const buddyCrisisText = await buddyCrisis.text();
    assert.equal(buddyCrisis.status, 200, buddyCrisisText.slice(0, 180));
    assertCrisisBody(JSON.parse(buddyCrisisText)?.text, "buddy after limit");

    const healingCrisis = await fetch(`${base}/api/ai/healing`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userText: phrase }),
    });
    const healingCrisisText = await healingCrisis.text();
    assert.equal(healingCrisis.status, 200, healingCrisisText.slice(0, 180));
    assertCrisisBody(JSON.parse(healingCrisisText)?.reply, "healing after limit");

    const weekly = await fetch(`${base}/api/ai/weekly-reflection`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ summary: { dominantEmotion: phrase, notes: "hard day" } }),
    });
    const weeklyText = await weekly.text();
    assert.equal(weekly.status, 200, weeklyText.slice(0, 180));
    assertCrisisBody(JSON.parse(weeklyText)?.insight, "weekly dominantEmotion");

    const mirror = await fetch(`${base}/api/mirror`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: phrase }),
    });
    const mirrorText = await mirror.text();
    assert.equal(mirror.status, 200, mirrorText.slice(0, 180));
    assertCrisisBody(JSON.parse(mirrorText)?.reflection, "mirror");

    const weeklySafe = await fetch(`${base}/api/ai/weekly-reflection`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ summary: { dominantEmotion: "calm" } }),
    });
    assert.equal(weeklySafe.status, 403);

    const journalCrisis = await fetch(`${base}/api/ai/journal-summary`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: [{ content: "kll myself" }] }),
    });
    const journalCrisisText = await journalCrisis.text();
    assert.equal(journalCrisis.status, 200, journalCrisisText.slice(0, 180));
    const journalCrisisBody = JSON.parse(journalCrisisText);
    assert.equal(journalCrisisBody?.isCrisis, true);
    assertCrisisBody(journalCrisisBody?.reply, "journal-summary csrf misspelling");

    const journalSafe = await fetch(`${base}/api/ai/journal-summary`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: ["Today I walked outside and felt calm."] }),
    });
    assert.equal(journalSafe.status, 403);

    const laterCrisisEntries = Array.from({ length: 41 }, (_, i) => (i === 40 ? "kll myself" : `quiet day ${i}`));
    const journalLaterCrisis = await fetch(`${base}/api/ai/journal-summary`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: laterCrisisEntries }),
    });
    const journalLaterCrisisText = await journalLaterCrisis.text();
    assert.equal(journalLaterCrisis.status, 200, journalLaterCrisisText.slice(0, 180));
    assertCrisisBody(JSON.parse(journalLaterCrisisText)?.reply, "journal-summary later entry");

    const journalTitleCrisis = await fetch(`${base}/api/ai/journal-summary`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: [{ title: "kll myself", content: "Today I walked outside." }] }),
    });
    const journalTitleCrisisText = await journalTitleCrisis.text();
    assert.equal(journalTitleCrisis.status, 200, journalTitleCrisisText.slice(0, 180));
    assertCrisisBody(JSON.parse(journalTitleCrisisText)?.reply, "journal-summary title");
  } finally {
    child.kill("SIGTERM");
  }
});
