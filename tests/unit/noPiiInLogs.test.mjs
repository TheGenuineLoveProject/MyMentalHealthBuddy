import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { redactString, sanitizeErrorForLog } from "../../server/utils/logRedaction.mjs";

const EMAIL = "pii-test@example.com";
const PHRASE = "my private journal line";
const SEEDED = `${PHRASE} from ${EMAIL}`;
const SK_KEY = "sk-" + "abc123" + "KEYTAIL999";
const SK_FRAGMENT = "abc123";
const SK_REMAINDER = "KEYTAIL999";
const BEARER = "Bearer tok_abc";
const PG_URL = "postgresql://u:p@ssword@host/db";
const PG_PASSWORD = "p@ssword";
const STRIPE_LIVE = "sk_" + "live_" + "51TESTKEY999";
const WHSEC = "whsec_" + "testsecret999";
const JWT = "eyJ" + "hbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" + "." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0" + "." + "signature";
const COOKIE = "Cookie: connect.sid=s%3Asecretcookie; session=sess_abc123";

const SECRETS = [
  EMAIL,
  PHRASE,
  SK_KEY,
  SK_REMAINDER,
  "tok_abc",
  PG_PASSWORD,
  STRIPE_LIVE,
  WHSEC,
  JWT,
  "secretcookie",
  "sess_abc123",
];

const spanEvents = [];
const alerts = [];

vi.mock("../../server/engine/therapyIntelligence.mjs", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    buildJournalSummary: ({ entries }) => {
      const first = Array.isArray(entries) ? entries[0] : "";
      const text = typeof first === "string" ? first : first?.content || "";
      throw new Error(`forced journal-summary failure: ${String(text).trim()} ${SEEDED}`);
    },
    buildCopingPlan: ({ message }) => {
      throw new Error(`forced coping-plan failure: ${String(message || "").trim()} ${SEEDED}`);
    },
  };
});

vi.mock("../../server/ai/orchestrator.mjs", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    orchestrateAIRequest: async ({ message }) => {
      throw new Error(`forced chat failure: ${String(message || "").trim()} ${SEEDED} ${SK_KEY}`);
    },
  };
});

vi.mock("../../server/utils/aiClient.mjs", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    isConfigured: () => true,
    chatCompletion: async () => {
      throw new Error(`forced weekly-reflection failure: ${SEEDED} ${SK_KEY}`);
    },
  };
});

vi.mock("../../server/observability/otelApi.mjs", () => ({
  trace: {
    getActiveSpan: () => ({
      recordException: (exception) => {
        spanEvents.push({ type: "exception", exception });
      },
      setStatus: (status) => {
        spanEvents.push({ type: "status", status });
      },
    }),
  },
  SpanStatusCode: { ERROR: 2, OK: 1, UNSET: 0 },
}));

vi.mock("../../server/observability/safetyAlerts.mjs", () => ({
  alertUncaught: async (payload) => {
    alerts.push(payload);
  },
  alertCrisisPipelineFailure: async () => {},
}));

function serializeArg(arg) {
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) return `${arg.message}\n${arg.stack || ""}`;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function oldOrderSanitize(message, body) {
  let next = String(message || "");
  const needles = [];
  const walk = (value) => {
    if (typeof value === "string" && value.trim()) needles.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(body);
  needles.sort((a, b) => b.length - a.length);
  for (const needle of needles) {
    if (needle.length >= 3 && next.includes(needle)) next = next.split(needle).join("[REDACTED]");
  }
  return redactString(next)
    .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
}

function assertNoSecrets(output) {
  for (const secret of SECRETS) {
    expect(output).not.toContain(secret);
  }
}

describe("no PII in AI route logs", () => {
  let request;
  let app;
  const captured = [];
  const originals = {};

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "ci-only-nonproduction-jwt-secret-1234567890";
    process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/mmhb_ci";
    process.env.DATABASE_SSL = process.env.DATABASE_SSL || "false";
    process.env.OTEL_DISABLED = "true";
    process.env.NODE_ENV = "test";

    const express = (await import("express")).default;
    request = (await import("supertest")).default;
    const aiRoutes = (await import("../../server/routes/ai.mjs")).default;
    const { requestId } = await import("../../server/middleware/requestId.mjs");

    app = express();
    app.use(express.json());
    app.use(requestId);
    app.use("/api/ai", aiRoutes);
  });

  afterEach(() => {
    captured.length = 0;
    spanEvents.length = 0;
    alerts.length = 0;
    for (const [method, original] of Object.entries(originals)) {
      console[method] = original;
    }
  });

  function captureConsole() {
    for (const method of ["error", "warn", "log", "info", "debug"]) {
      originals[method] = console[method];
      console[method] = (...args) => {
        captured.push(args.map(serializeArg).join(" "));
      };
    }
  }

  async function assertNoPii(path, body, { minStatus = 400 } = {}) {
    captureConsole();
    const res = await request(app).post(path).send(body);
    expect(res.status).toBeGreaterThanOrEqual(minStatus);
    const output = captured.join("\n");
    expect(captured.length).toBeGreaterThan(0);
    assertNoSecrets(output);
  }

  it("pre-fix redaction order leaks the split sk- remainder", () => {
    const leaked = oldOrderSanitize(`forced chat failure: ${SK_KEY}`, { fragment: SK_FRAGMENT });
    expect(leaked).toContain(SK_REMAINDER);
  });

  it("current sanitizer does not leak a split sk- remainder", () => {
    const safe = sanitizeErrorForLog(
      { message: `forced chat failure: ${SK_KEY}` },
      { body: { fragment: SK_FRAGMENT } },
    );
    expect(safe).not.toContain(SK_KEY);
    expect(safe).not.toContain(SK_REMAINDER);
  });

  it("does not log email or journal text when chat fails", async () => {
    await assertNoPii("/api/ai/chat", { message: SEEDED, fragment: SK_FRAGMENT });
  });

  it("does not log email or journal text when journal-summary fails", async () => {
    await assertNoPii("/api/ai/journal-summary", { entries: [SEEDED] });
  });

  it("does not log email or journal text when coping-plan fails", async () => {
    await assertNoPii("/api/ai/coping-plan", { message: SEEDED, mood: "anxious", energy: 2 });
  });

  it("does not log trimmed or padded journal text from coping-plan or journal-summary", async () => {
    const padded = `  ${PHRASE}  `;
    await assertNoPii("/api/ai/coping-plan", { message: padded, mood: "anxious", energy: 2 });
    await assertNoPii("/api/ai/journal-summary", { entries: [padded] });
  });

  it("does not log email or journal text when weekly-reflection fails", async () => {
    await assertNoPii(
      "/api/ai/weekly-reflection",
      {
        summary: { moodEntryCount: 1, journalCount: 1, gratitudeCount: 0, notes: SEEDED },
        notes: SEEDED,
      },
      { minStatus: 200 },
    );
  });

  it("does not log secrets or journal text from the global error handler, spans, or alerts", async () => {
    const express = (await import("express")).default;
    const { errorHandler } = await import("../../server/middleware/errorHandler.mjs");
    const { requestId } = await import("../../server/middleware/requestId.mjs");
    const handlerApp = express();
    handlerApp.use(express.json());
    handlerApp.use(requestId);
    handlerApp.post("/boom", (req, _res, next) => {
      next(new Error([
        `unhandled failure: ${SEEDED}`,
        SK_KEY,
        BEARER,
        PG_URL,
        STRIPE_LIVE,
        WHSEC,
        JWT,
        COOKIE,
      ].join(" ")));
    });
    handlerApp.use(errorHandler);

    captureConsole();
    const res = await request(handlerApp)
      .post("/boom")
      .set("Cookie", "connect.sid=s%3Asecretcookie; session=sess_abc123")
      .send({ message: SEEDED, notes: PHRASE });
    expect(res.status).toBe(500);

    const output = captured.join("\n");
    expect(captured.length).toBeGreaterThan(0);
    assertNoSecrets(output);
    expect(output).not.toContain("unhandled failure");
    expect(output).toContain("UNHANDLED_ERROR");

    const spanOutput = JSON.stringify(spanEvents);
    expect(spanEvents.length).toBeGreaterThan(0);
    assertNoSecrets(spanOutput);

    expect(alerts.length).toBeGreaterThan(0);
    const alertOutput = JSON.stringify(alerts);
    assertNoSecrets(alertOutput);
    expect(alertOutput).not.toContain("stack");
  });
});
