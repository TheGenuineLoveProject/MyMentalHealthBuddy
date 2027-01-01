import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const EMAIL = "pii-test@example.com";
const PHRASE = "my private journal line";
const SEEDED = `${PHRASE} from ${EMAIL}`;

vi.mock("../../server/engine/therapyIntelligence.mjs", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    buildJournalSummary: () => {
      throw new Error(`forced journal-summary failure: ${SEEDED}`);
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
      throw new Error(`forced chat failure: ${String(message || "").trim()} ${SEEDED} sk-abc123secret`);
    },
  };
});

function serializeArg(arg) {
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) return `${arg.message}\n${arg.stack || ""}`;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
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

  async function assertNoPii(path, body) {
    captureConsole();
    const res = await request(app).post(path).send(body);
    expect(res.status).toBeGreaterThanOrEqual(400);
    const output = captured.join("\n");
    expect(captured.length).toBeGreaterThan(0);
    expect(output).not.toContain(EMAIL);
    expect(output).not.toContain(PHRASE);
    expect(output).not.toContain("sk-abc123secret");
    expect(output).not.toContain("abc123secret");
  }

  it("does not log email or journal text when chat fails", async () => {
    await assertNoPii("/api/ai/chat", { message: SEEDED, fragment: "abc123" });
  });

  it("does not log email or journal text when journal-summary fails", async () => {
    await assertNoPii("/api/ai/journal-summary", { entries: [SEEDED] });
  });

  it("does not log email or journal text when coping-plan fails", async () => {
    await assertNoPii("/api/ai/coping-plan", { message: SEEDED, mood: "anxious", energy: 2 });
  });

  it("does not log trimmed journal text when chat or coping-plan fail", async () => {
    const padded = `  ${SEEDED}  `;
    await assertNoPii("/api/ai/chat", { message: padded, fragment: "abc123" });
    await assertNoPii("/api/ai/coping-plan", { message: padded, mood: "anxious", energy: 2 });
  });

  it("does not log seeded journal text from the global error handler", async () => {
    const express = (await import("express")).default;
    const { errorHandler } = await import("../../server/middleware/errorHandler.mjs");
    const { requestId } = await import("../../server/middleware/requestId.mjs");
    const handlerApp = express();
    handlerApp.use(express.json());
    handlerApp.use(requestId);
    handlerApp.post("/boom", (req, _res, next) => {
      next(new Error(`unhandled failure: ${SEEDED}`));
    });
    handlerApp.use(errorHandler);

    captureConsole();
    const res = await request(handlerApp).post("/boom").send({ message: SEEDED });
    expect(res.status).toBe(500);
    const output = captured.join("\n");
    expect(captured.length).toBeGreaterThan(0);
    expect(output).not.toContain(EMAIL);
    expect(output).not.toContain(PHRASE);
  });
});
