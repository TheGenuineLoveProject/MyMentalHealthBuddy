// Actual route handlers; synthetic DB, files, scheduler and subprocess/provider boundaries.
// Run in env -i. No application boot or configured integrations.
import { vi, test, expect, beforeEach, afterAll } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const fixture = vi.hoisted(() => ({
  effects: [], fail: false, paused: false, currentAccount: "admin",
  counts: Object.fromEntries(["users","adminCount","proUsers","freeUsers","blogPosts","publishedBlogs","socialPosts","socialDrafts","campaigns","leads"].map(k => [k, "2"])),
}));
vi.mock("../../server/config/secrets.mjs", () => ({ JWT_SECRET: process.env.JWT_SECRET }));
vi.mock("../../server/db/helpers.mjs", () => ({
  findUserById: async id => {
    if (fixture.currentAccount === "error") throw Error("Synthetic authorization outage");
    if (fixture.currentAccount === "missing") return null;
    return { id, role: fixture.currentAccount };
  },
}));
vi.mock("../../server/utils/logger.mjs", () => ({ logger: { info() {}, warn() {}, error() {} } }));
vi.mock("../../server/db/client.mjs", async () => ({
  // Real session SQL, separate from controlled business/provider effects.
  db: {
    transaction: (...args) => fixture.sessionDb.transaction(...args),
    execute: async (...args) => {
      if (fixture.currentAccount === "error") throw Error("Synthetic authorization outage");
      if (fixture.currentAccount === "missing") {
        await fixture.sessionPool.query("DELETE FROM users WHERE id=$1", [fixture.adminId]);
      } else if (fixture.currentAccount !== "admin") {
        await fixture.sessionPool.query("UPDATE users SET role=$1 WHERE id=$2", [fixture.currentAccount, fixture.adminId]);
      }
      return fixture.sessionDb.execute(...args);
    },
  },
  pool: { query: async () => ({ rows: [{ count: "2" }] }) },
  default: { ...(await import("../../server/db.mjs")).db,
    // Business SQL remains substituted; durable session SQL above is real.
    // Match the transaction API used by bounded billing reads. Real timeout/
    // rollback behavior is qualified separately against disposable PostgreSQL.
    transaction: async function (callback) { return callback(this); },
    execute: async statement => {
    fixture.effects.push("db");
    if (fixture.fail) throw Error("synthetic outage");
    const { PgDialect } = await import("drizzle-orm/pg-core");
    if (new PgDialect().sqlToQuery(statement).sql.includes("information_schema.columns")) {
      return { rows: ["id","user_id","tier","status","current_period_start",
        "current_period_end","cancel_at_period_end","created_at","updated_at"]
        .map(column_name => ({ column_name })) };
    }
    return { rows: [{ count: "2", tier: "pro", status: "active" }] };
  }},
}));
vi.mock("../../server/utils/aiClient.mjs", () => ({ isConfigured: () => false, chatCompletion: vi.fn(), getOpenAIClient: () => null }));
vi.mock("../../server/ai/orchestrator.mjs", () => ({ orchestrateAIRequest: vi.fn() }));
vi.mock("../../server/ai/openaiClient.mjs", () => ({ openai: {} }));
vi.mock("../../server/awareness/detection/pipeline.mjs", () => ({ scanLayer1Middleware: () => (_req, _res, next) => next() }));
vi.mock("../../server/db/connection.mjs", async () => ({
  db: (await import("../../server/db.mjs")).db,
  pool: { query: async () => {
    fixture.effects.push("db");
    if (fixture.fail) throw Error("synthetic outage");
    return { rows: [fixture.counts] };
  }},
}));
vi.mock("../../server/db.mjs", () => {
  const chain = () => {
    const obj = { then(resolve, reject) {
      fixture.effects.push("audit-db");
      return (fixture.fail ? Promise.reject(Error("synthetic outage")) :
        Promise.resolve([{ id: "synthetic", action: "qualification", count: "2", total: 2,
          interests: [], createdAt: new Date("2026-01-01"), email: "fixture@example.invalid" }])).then(resolve, reject);
    }};
    for (const name of ["from","where","orderBy","limit","offset","groupBy","leftJoin","innerJoin","as"]) obj[name] = () => obj;
    return obj;
  };
  return { db: { select: chain, selectDistinct: chain, execute: async () => ({ rows: [] }) } };
});
vi.mock("../../server/lib/healAI.mjs", () => ({
  PROMPT_VERSION: "synthetic",
  diagnoseHealthReport: async () => {
    fixture.effects.push("ai");
    return fixture.fail ? { ok: false, error: "synthetic unavailable" } :
      { ok: true, diagnosis: { overall_severity: "low" }, model: "controlled-substitute" };
  },
}));
vi.mock("../../server/lib/healScheduler.mjs", () => ({
  getSchedulerState: () => ({ enabled: false, paused: fixture.paused }),
  pauseScheduler: () => { fixture.effects.push("pause"); fixture.paused = true; },
  resumeScheduler: () => { fixture.effects.push("resume"); fixture.paused = false; },
}));
vi.mock("../../server/lib/platformEvolution.mjs", () => ({
  runPlatformEvolutionAudit: async () => {
    fixture.effects.push("scan");
    if (fixture.fail) throw Error("synthetic outage");
    return { status: "synthetic" };
  },
}));
vi.mock("../../server/lib/rateLimitLogger.mjs", () => ({
  getRateLimitLogs: () => [], getRateLimitStats: () => ({ topBlockedIPs: [] }),
  clearRateLimitLogs: () => fixture.effects.push("clear"),
}));
vi.mock("../../server/lib/csrf.mjs", () => ({ getCSRFStats: () => ({}) }));
vi.mock("../../server/lib/websocket.mjs", () => ({ getWebSocketStats: () => ({ rooms: [] }) }));
vi.mock("node:child_process", async () => {
  const { EventEmitter } = await import("node:events");
  return { execSync: () => { fixture.effects.push("exec"); return Buffer.from("synthetic\n"); }, spawn: (_command, args) => {
    fixture.effects.push(args.join(" "));
    const child = new EventEmitter();
    child.kill = () => {};
    queueMicrotask(() => child.emit("close", fixture.fail ? 3 : 0));
    return child;
  }};
});
vi.mock("node:fs", async importOriginal => {
  const fs = await importOriginal();
  const isReport = p => typeof p === "string" && /^docs\/health-/.test(p);
  const syntheticFile = p => typeof p === "string" && /(?:content\/publishing\/|data\/publishing_|_audit\.log\.jsonl)/.test(p);
  return {
    ...fs,
    existsSync: p => syntheticFile(p) ? false : isReport(p) ? true : fs.existsSync(p),
    readdirSync: (p, ...args) => syntheticFile(p) ? [] : fs.readdirSync(p, ...args),
    readFileSync: (p, ...args) => isReport(p) ?
      JSON.stringify({ timestamp: new Date().toISOString(), totals: {}, checks: [], verdict: "HEALTHY", outcome: "NO_REPAIR_NEEDED" }) :
      syntheticFile(p) ? (p.includes("data/publishing_") ? "{}" : "[]") : fs.readFileSync(p, ...args),
  };
});
vi.mock("node:fs/promises", async importOriginal => {
  const fs = await importOriginal();
  return { ...fs, readFile: (p, ...args) => String(p).includes("content/narrative/social_posts.json")
    ? Promise.resolve("[]") : fs.readFile(p, ...args) };
});
vi.mock("../../server/lib/promptEngine.mjs", () => ({
  getRegistryInfo: () => ({ prompts: [], version: "synthetic" }),
  listPromptIds: () => ["_system"], readPromptSource: () => "Synthetic prompt",
  writePromptSource: () => { fixture.effects.push("prompt-write"); },
  routePrompt: vi.fn(), loadPromptModule: vi.fn(), assertDataBoundary: vi.fn(), assessRisk: vi.fn(),
}));
vi.mock("../../server/services/email.mjs", () => ({
  sendWelcomeEmail: vi.fn(), sendChallengeReminder: vi.fn(),
  sendMilestoneEmail: vi.fn(), testEmailConnection: vi.fn(),
}));
vi.mock("../../server/services/social-posting.mjs", () => ({
  postToPlatform: vi.fn(), postToMultiplePlatforms: vi.fn(),
}));
const { administratorNamespaceGuard } = await import("../../server/middleware/adminAccess.mjs");
const { extendedAdministratorGuard } = await import("../../server/middleware/adminAccess.mjs");
const { isExtendedAdministratorOperation } = await import("../../shared/administratorPaths.mjs");
const { requireAuth, requireAdmin } = await import("../../server/middleware/auth.mjs");
const { default: admin } = await import("../../server/routes/admin.mjs");
const { default: billing } = await import("../../server/routes/adminBilling.mjs");
const { default: audit } = await import("../../server/routes/audit-logs.mjs");
const { default: security } = await import("../../server/routes/admin-security.mjs");
const { default: evolution } = await import("../../server/routes/platform-evolution.mjs");
const { default: health } = await import("../../server/routes/health.mjs");
const app = express();
app.use(express.json());
app.use(extendedAdministratorGuard);
// Evaluate the exact early guard from the application, rather than a lookalike.
const appSource = readFileSync("server/app.mjs", "utf8");
const internalGuardSource = appSource.match(/const phase113jgV2AdminDiagnosticGuard = ([\s\S]*?\n\});/)[1];
const internalGuard = vm.runInNewContext(`(${internalGuardSource})`, { process });
app.use("/api/admin/health", internalGuard);
app.use("/api/admin/diagnostics", internalGuard);
app.use("/api/health", health);
app.use("/api/admin", administratorNamespaceGuard);
app.use("/api/admin/billing", billing);
for (const [prefix, router] of [["audit-logs", audit], ["security", security], ["platform-evolution", evolution]]) {
  app.use(`/api/admin/${prefix}`, requireAuth, requireAdmin, router);
}
app.use("/api/admin", admin);
// Refuse configured services: this suite requires an already initialized disposable
// Unix-socket fixture with the additive session schema.
const socket = process.env.ADMIN_QUAL_SOCKET;
if (!socket?.startsWith("/tmp/mmhb-full-") || process.env.DATABASE_URL) {
  throw Error("Disposable ADMIN_QUAL_SOCKET required; DATABASE_URL forbidden");
}
const { Pool } = await import("pg");
const { drizzle } = await import("drizzle-orm/node-postgres");
fixture.sessionPool = new Pool({ host: socket, port: Number(process.env.ADMIN_QUAL_PORT), user: "isolated_fixture", database: "isolated_fixture" });
fixture.sessionDb = drizzle(fixture.sessionPool);
fixture.adminId = "3c80b742-91c4-4fa6-956a-8c205f7f6271";
const ordinaryId = "3c80b742-91c4-4fa6-956a-8c205f7f6272";
async function resetSyntheticAccounts() {
  for (const [id, role] of [[fixture.adminId, "admin"], [ordinaryId, "user"]]) {
    await fixture.sessionPool.query(
      "INSERT INTO users (id,email,role,name) VALUES ($1,$2,$3,'Synthetic administrator qualification') ON CONFLICT (id) DO UPDATE SET role=EXCLUDED.role",
      [id, `${id}@example.invalid`, role]);
  }
}
await resetSyntheticAccounts();
const { createSession, revokePresentedSessions } = await import("../../server/services/sessionBoundary.mjs");
const account = (await createSession({ userId: fixture.adminId })).token;
const ordinary = (await createSession({ userId: ordinaryId })).token;
const revokedAccount = (await createSession({ userId: fixture.adminId })).token;
const revokedExchangeResponse = await request(app).post("/api/admin/verify-token").send({ token: process.env.ADMIN_TOKEN });
if (revokedExchangeResponse.status !== 200) throw Error("Actual administrator exchange failed during revoked fixture setup");
const revokedExchange = revokedExchangeResponse.body.sessionToken;
if (!revokedExchange) throw Error("Actual exchange did not issue a session");
await revokePresentedSessions({ tokens: [revokedAccount, revokedExchange] });
afterAll(async () => { await fixture.sessionPool.end(); });
const expired = jwt.sign({ role: "admin", exp: 1 }, process.env.JWT_SECRET);
let exchanged;
let cooldownOffset = 0;
const routes = [
  ["get", "/"], ["get", "/dashboard"], ["get", "/verify-session"],
  ["get", "/stats", 307], ["get", "/dashboard-stats"], ["get", "/browser-health"],
  ["get", "/health-deep"], ["get", "/health-deep/metrics"],
  ["get", "/health-deep/alerts"], ["get", "/health-deep/export"],
  ["post", "/health-deep/run"], ["post", "/health-deep/self-heal"],
  ["post", "/health-deep/ai-analyze"],
  ["post", "/health-deep/scheduler/pause"], ["post", "/health-deep/scheduler/resume"],
  ...["/", "/overview", "/subscriptions", "/plan-distribution"].map(p => ["get", "/billing" + p]),
  ...["/", "/actions", "/export", "/export?format=csv", "/stats"].map(p => ["get", "/audit-logs" + p]),
  ...["/", "/rate-limits", "/rate-limits/stats", "/csrf/stats", "/websocket/stats", "/overview"].map(p => ["get", "/security" + p]),
  ["delete", "/security/rate-limits/logs"], ["get", "/platform-evolution/status"],
];
beforeEach(async () => {
  vi.restoreAllMocks();
  fixture.effects.length = 0; fixture.fail = false; fixture.currentAccount = "admin";
  await resetSyntheticAccounts();
});
test("configured administrator exchange uses actual handler", async () => {
  expect((await request(app).post("/api/admin/verify-token").send({ token: "wrong" })).status).toBe(401);
  const result = await request(app).post("/api/admin/verify-token").send({ token: process.env.ADMIN_TOKEN });
  expect(result.status).toBe(200);
  exchanged = result.body.sessionToken;
  expect(jwt.verify(exchanged, process.env.JWT_SECRET).role).toBe("admin");
});
for (const [method, path, status = 200] of routes) {
  test(`${method.toUpperCase()} ${path}: reject both revoked administrator session types`, async () => {
    for (const headers of [{ Authorization: `Bearer ${revokedAccount}` }, { "x-admin-session": revokedExchange }]) {
      expect((await request(app)[method]("/api/admin" + path).set(headers).send({})).status).toBe(401);
    }
    expect(fixture.effects).toEqual([]);
  });
  test(`${method.toUpperCase()} ${path}: deny missing/invalid/expired/ordinary without effects`, async () => {
    for (const [token, expected] of [[null,401], ["invalid",401], [expired,401], [ordinary,403]]) {
      const req = request(app)[method]("/api/admin" + path);
      if (token) req.set("Authorization", `Bearer ${token}`);
      expect((await req.send({})).status).toBe(expected);
    }
    expect(fixture.effects).toEqual([]);
  });
  for (const mode of ["account", "exchange"]) {
    test(`${method.toUpperCase()} ${path}: actual ${mode} handler`, async () => {
      // Advance clock to isolate route cooldowns without running scheduler timers.
      vi.spyOn(Date, "now").mockReturnValue(Date.now() + (cooldownOffset += 120000));
      const req = request(app)[method]("/api/admin" + path);
      req.set(mode === "account" ? "Authorization" : "x-admin-session", mode === "account" ? `Bearer ${account}` : exchanged);
      const response = await req.send({});
      expect(response.status, response.text).toBe(status);
      expect(response.headers["cache-control"]).toBe("no-store");
      if (path === "/dashboard-stats") expect(response.body.data.users).toBe(2);
      if (path === "/health-deep/export" || path.startsWith("/audit-logs/export"))
        expect(response.headers["content-disposition"]).toContain("attachment");
    });
  }
}
test("database outages are explicit for aggregate, billing and audit", async () => {
  fixture.fail = true;
  for (const [path, status] of [["dashboard-stats",503], ["billing/overview",503], ["audit-logs/export",500]]) {
    expect((await request(app).get("/api/admin/" + path).set("Authorization", `Bearer ${account}`)).status).toBe(status);
  }
});
for (const path of ["/health", "/diagnostics"]) {
  test(`internal ${path} conceals handlers from browser sessions; accepts only internal credential`, async () => {
    for (const token of [null, "invalid", expired, ordinary, account, exchanged]) {
      const req = request(app).get("/api/admin" + path);
      if (token) req.set("Authorization", `Bearer ${token}`);
      expect((await req).status).toBe(404);
    }
    expect(fixture.effects).toEqual([]);
    expect((await request(app).get("/api/admin" + path).set("x-admin-token", process.env.ADMIN_TOKEN)).status).toBe(200);
  });
}
const healthSource = readFileSync("server/routes/health.mjs", "utf8");
const repairCommands = [...healthSource.matchAll(/case "([^"]+)":/g)].map(m => m[1]);
for (const command of repairCommands) {
  test(`internal repair ${command}: browser denial and controlled handler execution`, async () => {
    for (const [token, status] of [[null,401], ["invalid",403], [expired,403], [ordinary,403], [account,403], [exchanged,403]]) {
      const req = request(app).post("/api/health/repair").send({ command });
      if (token) req.set("Authorization", `Bearer ${token}`);
      expect((await req).status).toBe(status);
    }
    expect(fixture.effects).toEqual([]);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      fixture.effects.push("controlled-fetch");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    try {
      const result = await request(app).post("/api/health/repair").set("x-admin-token", process.env.ADMIN_TOKEN).send({ command });
      expect(result.status, result.text).toBe(200);
      expect(result.body.command).toBe(command);
    } finally { fetchMock.mockRestore(); }
  });
}
for (const path of ["git-status", "platform-integrity"]) {
  test(`internal health ${path} uses controlled dependencies`, async () => {
    expect((await request(app).get("/api/health/" + path)).status).toBe(401);
    expect((await request(app).get("/api/health/" + path).set("Authorization", `Bearer ${account}`)).status).toBe(403);
    expect((await request(app).get("/api/health/" + path).set("x-admin-token", process.env.ADMIN_TOKEN)).status).toBe(200);
  });
}

const inventory = JSON.parse(readFileSync("docs/administrator-mounted-inventory-2026-10-08.json", "utf8"));
const coveredFiles = new Set(["admin.mjs", "adminBilling.mjs", "audit-logs.mjs", "admin-security.mjs", "platform-evolution.mjs", "health.mjs"]);
const remaining = inventory.routes.filter(r => r.classification === "administrator" && !coveredFiles.has(r.file.split("/").pop()));
test("mixed-router public and ordinary operations retain their original guards", () => {
  for (const [path, method] of [
    ["/api/products/public","GET"], ["/api/products/example","GET"],
    ["/api/products/slug/example","GET"], ["/api/products/example/purchase","POST"],
    ["/api/social-posting/platforms/status","GET"], ["/api/social-posting/channels","GET"],
    ["/api/leads","POST"], ["/api/feedback","POST"], ["/api/kernel/version","GET"],
    ["/api/content/items","GET"], ["/api/blog","GET"],
  ]) expect(isExtendedAdministratorOperation(path, method), path).toBe(false);
});
test("merged guard denies demoted/deleted accounts and fails closed on lookup outages", async () => {
  for (const path of ["/api/admin/dashboard-stats", "/api/analytics/admin/summary", "/api/leads/export"]) {
    for (const [state, status] of [["user",403], ["missing",401], ["error",503]]) {
      await resetSyntheticAccounts();
      fixture.currentAccount = state;
      fixture.effects.length = 0;
      expect((await request(app).get(path).set("Authorization", `Bearer ${account}`)).status).toBe(status);
      expect(fixture.effects).toEqual([]);
    }
  }
});
for (const mount of inventory.mounts.filter(m => remaining.some(r => r.file === m.file))) {
  const router = (await import("../../" + mount.file)).default;
  app.use(mount.prefix, router);
}
for (const row of remaining) {
  const url = row.path.replace(/:platformId/g, "instagram").replace(/:id|:postId/g, "_system");
  test(`mounted inventory revoked account/exchange denial ${row.method} ${row.path}`, async () => {
    for (const headers of [{ Authorization: `Bearer ${revokedAccount}` }, { "x-admin-session": revokedExchange }]) {
      expect((await request(app)[row.method.toLowerCase()](url).set(headers).send({})).status).toBe(401);
    }
    expect(fixture.effects).toEqual([]);
  });
  test(`mounted inventory denial ${row.method} ${row.path}`, async () => {
    if (!row.path.startsWith("/api/admin")) expect(isExtendedAdministratorOperation(url, row.method)).toBe(true);
    for (const [token, status] of [[null,401],["invalid",401],[expired,401],[ordinary,403]]) {
      const req = request(app)[row.method.toLowerCase()](url);
      if (token) req.set("Authorization", `Bearer ${token}`);
      expect((await req.send({})).status).toBe(status);
    }
    expect(fixture.effects).toEqual([]);
  });
  if (row.method === "GET") {
    test(`actual read handler accepts both administrator methods ${row.path}`, async () => {
      for (const headers of [{ Authorization: `Bearer ${account}` }, { "x-admin-session": exchanged }]) {
        const result = await request(app).get(url).set(headers);
        // A missing synthetic draft pack is an actual handler's 404, not an auth success claim.
        const status = row.path === "/api/admin/publishing/draft-packs/:id" ? 404 : 200;
        expect(result.status, `${url}: ${result.text}`).toBe(status);
      }
    });
  }
}
