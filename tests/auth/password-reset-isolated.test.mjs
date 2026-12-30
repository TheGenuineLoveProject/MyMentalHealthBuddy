import { beforeAll, afterAll, beforeEach, test, expect, vi } from "vitest";
import express from "express";
import request from "supertest";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import path from "node:path";
import * as sessionBoundary from "../../server/services/sessionBoundary.mjs";
import { readFile } from "node:fs/promises";
import { createSession } from "../../server/services/sessionBoundary.mjs";
import { registerPrivateHistoryCases } from "../private-history/api-cases.mjs";
import { privateHistoryRequest } from "../../client/src/lib/privateHistoryRequest.js";
import { requireVerifiedAdministrator } from "../../server/middleware/adminAccess.mjs";
import { ordinaryRefreshOnly } from "../../server/middleware/ordinaryRefresh.mjs";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../../shared/schema.mjs";
import { apiRequest, queryClient, getRequestHeaders, clearPrivateQueries } from "../../client/src/lib/queryClient.js";
import { passwordResetErrorMessage } from "../../client/src/lib/passwordResetError.js";
import { csrfProtection } from "../../server/security/csrf.mjs";

// Never import either production connection (one loads dotenv).
const fixture = vi.hoisted(() => ({ emails: [] }));
vi.mock("../../server/db/connection.mjs", async () => {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const path = process.env.RESET_TEST_SOCKET;
  if (!path?.startsWith("/tmp/mmhb-reset-") || process.env.DATABASE_URL) {
    throw new Error("Isolated socket required; DATABASE_URL forbidden");
  }
  const pool = new Pool({ host: path, database: "reset_fixture", user: "reset_fixture", ssl: false });
  return { pool, db: drizzle(pool) };
});
vi.mock("../../server/db/client.mjs", async () => {
  const { pool, db } = await import("../../server/db/connection.mjs");
  return { pool, db, default: db };
});
vi.mock("../../server/utils/email.mjs", () => ({
  sendTransactionalEmail: async (email) => {
    fixture.emails.push(email);
    return { ok: true, result: { data: { id: "synthetic-delivery" } } };
  },
}));

const { pool } = await import("../../server/db/connection.mjs");
const { default: account } = await import("../../server/routes/account.mjs");
const { default: auth } = await import("../../server/routes/auth.mjs");
const { default: journals } = await import("../../server/routes/journal.mjs");
const { default: reflections } = await import("../../server/routes/reflection.mjs");
const { registerBrowserHealth } = await import("../../server/routes/adminBrowserHealth.mjs");
const { default: wellnessTools } = await import("../../server/routes/wellness-tools.mjs");
const { default: privateHistory } = await import("../../server/routes/private-history.mjs");
const { default: ownedHistory } = await import("../../server/routes/owned-history.mjs");
const { default: gratitude } = await import("../../server/routes/gratitude.mjs");
const { default: sessionRoutes } = await import("../../server/routes/session-boundary.mjs");
function application(oidcFixture = null) {
  const app = express();
  app.use(express.json({ limit: "512kb" }));
  app.use(cookieParser());
  if (oidcFixture) app.use((req, _res, next) => {
    // Synthetic server-side session, never read from a client-provided header.
    req.sessionID = oidcFixture.sid;
    req.session = { authFamilyId: oidcFixture.family };
    next();
  });
  app.use((req, _res, next) => { req.requestId = "fixture-request"; next(); });
  app.use(csrfProtection);
  app.use("/api/session-boundary", sessionRoutes);
  app.use("/api/account", account);
  app.use("/api/auth/refresh", ordinaryRefreshOnly);
  app.use("/api/auth", auth);
  app.use("/api/journal", journals);
  app.use("/api/reflection", reflections);
  const actualHealth = express.Router();
  actualHealth.use(requireVerifiedAdministrator);
  registerBrowserHealth(actualHealth);
  app.use("/api/admin", actualHealth);
  app.use("/api/wellness-tools", wellnessTools);
  app.use("/api/private-history", privateHistory);
  app.use("/api/owned-history", ownedHistory);
  app.use("/api/gratitude", gratitude);
  app.get("/api/admin/fixture", requireVerifiedAdministrator, (_req, res) => res.json({ allowed: true }));
  return app;
}
let app = application();
const email = "fixture@example.invalid";
const oldPassword = "Old-fixture-password-1";
const newPassword = "New-fixture-password-2";
let userId;
const confirm = (token, password = newPassword) =>
  request(app).post("/api/account/password-reset/confirm").send({ token, password });
async function issue() {
  const response = await request(app).post("/api/account/password-reset/request").send({ email });
  expect(response.status).toBe(200);
  const html = fixture.emails.at(-1).html;
  const url = new URL(html.match(/href="([^"]+)"/)[1]);
  expect(url.origin).toBe("https://reset.example.invalid");
  expect(url.pathname).toBe("/reset-password");
  return { url, token: new URLSearchParams(url.search).get("token") };
}
async function state() {
  return (await pool.query("SELECT password_hash FROM users WHERE id=$1", [userId])).rows[0].password_hash;
}
beforeAll(async () => {
  await pool.query(await readFile("migrations/manual/20261008_revocable_sessions.sql", "utf8"));
  await pool.query("CREATE TABLE refresh_tokens (id uuid DEFAULT gen_random_uuid(), user_id uuid, token_hash text, expires_at timestamp, created_at timestamp DEFAULT now())");
  // Only this fresh disposable database is initialized. No application migrations.
  for (const table of [schema.users, schema.passwordResetTokens, schema.auditLog, schema.journals, schema.reflections, schema.boundaryScripts, schema.gratitudeEntries]) {
    const config = getTableConfig(table);
    const columns = config.columns.map(c => {
      let defaults = "";
      if (c.name === "id") defaults = " DEFAULT gen_random_uuid() PRIMARY KEY";
      if (c.name === "created_at" || c.name === "updated_at") defaults = " DEFAULT now()";
      if (c.name === "timezone") defaults = " DEFAULT 'UTC'";
      return `"${c.name}" ${c.getSQLType()}${defaults}${c.notNull ? " NOT NULL" : ""}`;
    });
    await pool.query(`CREATE TABLE "${config.name}" (${columns.join(",")})`);
  }
  await pool.query(await readFile(new URL("../../server/db/migrations/private-history-additive.sql", import.meta.url), "utf8"));
});
const fixtureCredentials = new Map();
async function fixtureToken(id = userId) {
  if (fixtureCredentials.has(id)) return fixtureCredentials.get(id);
  if (id !== userId) await pool.query("INSERT INTO users(id,email,name) VALUES($1,$2,'Other')", [id, `${id}@example.invalid`]);
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS health_data_consent_at timestamp");
  await pool.query("UPDATE users SET health_data_consent_at = NOW() WHERE id = $1", [id]);
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_at timestamp");
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_version text");
  await pool.query("UPDATE users SET educational_ack_at = NOW(), educational_ack_version = '2026-12-30.1' WHERE id = $1", [id]);
  const credential = (await createSession({ userId: id })).token;
  fixtureCredentials.set(id, credential);
  return credential;
}
beforeEach(async () => {
  fixtureCredentials.clear();
  await pool.query("DROP TRIGGER IF EXISTS reset_failure ON password_reset_tokens");
  await pool.query("DROP TRIGGER IF EXISTS reset_failure ON users");
  await pool.query("TRUNCATE users, password_reset_tokens, audit_log, journals, reflections, boundary_scripts");
  await pool.query("TRUNCATE private_history_items, private_history_operations");
  await pool.query("TRUNCATE gratitude_entries");
  userId = crypto.randomUUID();
  await pool.query("INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,'Fixture',$3)",
    [userId, email, await bcrypt.hash(oldPassword, 10)]);
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS health_data_consent_at timestamp");
  await pool.query("UPDATE users SET health_data_consent_at = NOW() WHERE id = $1", [userId]);
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_at timestamp");
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS educational_ack_version text");
  await pool.query("UPDATE users SET educational_ack_at = NOW(), educational_ack_version = '2026-12-30.1' WHERE id = $1", [userId]);
  fixture.emails.length = 0;
});
afterAll(async () => { await pool.end(); });
registerPrivateHistoryCases({ test, expect, request, pool, jwt, crypto, app, application, getUserId: () => userId, fixtureToken });

test("verified OIDC history CRUD, >100KB full content, ownership and revocation", async () => {
  const sid = "synthetic-oidc-history-session";
  const session = await createSession({userId, kind: "oidc", oidcSessionId: sid});
  const oidcApp = application({sid, family: session.family.id});
  const browser = request.agent(oidcApp);
  const csrf = "synthetic-history-csrf-secret-32-characters";
  browser.set("Cookie", `csrf_secret=${csrf}`).set("x-csrf-token", csrf);
  const payload = {text: " full-content\n".repeat(15000)};
  const put = await browser.put("/api/private-history/oidc:large")
    .send({operationId:crypto.randomUUID(), expectedRevision:0, payload});
  expect(put.status).toBe(200);
  expect((await request(oidcApp).get("/api/private-history/oidc:large")).body.item.payload).toEqual(payload);
  expect((await request(application({sid:"wrong-session", family:session.family.id})).get("/api/private-history")).status).toBe(401);
  const edit = await browser.put("/api/private-history/oidc:large")
    .send({operationId:crypto.randomUUID(), expectedRevision:1, payload:{text:"edited"}});
  expect(edit.body.item.revision).toBe(2);
  const id = crypto.randomUUID();
  await pool.query("INSERT INTO gratitude_entries(id,user_id,prompt,response) VALUES($1,$2,'synthetic','full response')", [id,userId]);
  const path = `/api/owned-history/gratitude/${id}`;
  const row = (await request(oidcApp).get(path)).body.item;
  expect(row.response).toBe("full response");
  const changed = await browser.patch(path).send({expectedVersion:row.version,changes:{response:"updated"}});
  expect(changed.status).toBe(200);
  expect((await browser.delete(path).send({expectedVersion:changed.body.item.version})).status).toBe(200);
  expect((await browser.delete("/api/private-history/oidc:large")
    .send({operationId:crypto.randomUUID(),expectedRevision:2})).status).toBe(200);
  expect((await browser.put("/api/private-history/oidc:oversize")
    .send({operationId:crypto.randomUUID(),expectedRevision:0,payload:"x".repeat(530000)})).status).toBe(413);
  await sessionBoundary.revokePresentedSessions({oidcSessionId:sid});
  expect((await request(oidcApp).get("/api/private-history")).status).toBe(401);
  expect((await request(oidcApp).get(path)).status).toBe(401);
});

test("shipped cookie-only history transport obtains CSRF and completes both history CRUD paths", async () => {
  const sid = "synthetic-cookie-browser-session";
  const session = await createSession({userId, kind:"oidc", oidcSessionId:sid});
  const target = application({sid, family:session.family.id});
  const server = target.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let cookie = "";
  const paths = [];
  const fetcher = async (url, options = {}) => {
    const headers = {...options.headers};
    expect(new Headers(headers).has("authorization")).toBe(false);
    expect(new Headers(headers).has("x-guest-id")).toBe(false);
    if (cookie) headers.Cookie = cookie;
    paths.push(url);
    const response = await fetch(origin + url, {...options,headers});
    const issued = response.headers.getSetCookie();
    if (issued.length) cookie = issued.map(value => value.split(";")[0]).join("; ");
    return response;
  };
  const call = (method, url, body) => privateHistoryRequest(method,url,body,{fetcher, headers:{}});
  try {
    // Global middleware rejects a cookie mutation that omits the token.
    expect((await fetcher("/api/private-history/browser:oidc", {
      method:"PUT",headers:{"Content-Type":"application/json"},body:"{}",
    })).status).toBe(403);
    const path = "/api/private-history/browser:oidc";
    await call("PUT",path,{operationId:crypto.randomUUID(),expectedRevision:0,payload:{text:"complete cookie-only content"}});
    expect((await call("GET",path)).item.payload.text).toBe("complete cookie-only content");
    await call("PUT",path,{operationId:crypto.randomUUID(),expectedRevision:1,payload:{text:"edited"}});
    await call("DELETE",path,{operationId:crypto.randomUUID(),expectedRevision:2});
    expect((await call("GET",path)).item.deleted_at).toBeTruthy();
    const id = crypto.randomUUID();
    await pool.query("INSERT INTO gratitude_entries(id,user_id,prompt,response) VALUES($1,$2,'synthetic','existing')",[id,userId]);
    const owned = `/api/owned-history/gratitude/${id}`;
    const row = (await call("GET",owned)).item;
    const updated = await call("PATCH",owned,{expectedVersion:row.version,changes:{response:"cookie edit"}});
    await call("DELETE",owned,{expectedVersion:updated.item.version});
    expect(paths.filter(path => path === "/api/session-boundary/csrf-token")).toHaveLength(5);
    await sessionBoundary.revokePresentedSessions({oidcSessionId:sid});
    await expect(call("GET",path)).rejects.toMatchObject({code:"HTTP_401"});
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("reserved session-cutover acceptance: an issued access credential must not work after logout", async () => {
  const signedIn = await request(app).post("/api/auth/login")
    .set("Sec-Fetch-Site", "same-origin").send({email,password:oldPassword});
  expect(signedIn.status).toBe(200);
  const token = signedIn.body.token;
  const cookie = (signedIn.headers["set-cookie"] || []).map(value => value.split(";")[0]).join("; ");
  expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(200);
  const ended = await request(app).post("/api/auth/logout").set("Sec-Fetch-Site","same-origin").set("Authorization", `Bearer ${token}`).set("Cookie",cookie);
  expect(ended.status).toBe(200);
  const replay = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
  // Intentionally remains a failing acceptance gate until the owner approves
  // a persistent session/legacy-credential transition. Do not weaken to 200.
  expect(replay.status).toBe(401);
});

if (process.env.MMHB_BROWSER_REVIEW === "1") {
  test("isolated full frontend review (synthetic database only)", async () => {
    await pool.query("INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,'Second synthetic owner',$3)",
      [crypto.randomUUID(), "second-fixture@example.invalid", await bcrypt.hash(oldPassword, 10)]);
    app.use("/api", (_req, res) => res.status(404).json({error:"This endpoint is outside the isolated review."}));
    app.use(express.static(path.resolve("client/dist")));
    app.use((_req, res) => res.sendFile(path.resolve("client/dist/index.html")));
    const port = Number(process.env.MMHB_REVIEW_PORT || 6002);
    const server = app.listen(port, "0.0.0.0");
    console.log(`ISOLATED_REPAIR_PREVIEW_READY port=${port} synthetic account fixture@example.invalid`);
    await new Promise(resolve => setTimeout(resolve, 900000));
    await new Promise(resolve => server.close(resolve));
  }, 910000);
}

test("real journal routes enforce ownership and persist exact content once across retries", async () => {
  expect(queryClient.getDefaultOptions().mutations.networkMode).toBe("always");
  const token = await fixtureToken();
  const other = await fixtureToken(crypto.randomUUID());
  const entry = { id: crypto.randomUUID(), title: "Synthetic fixture", content: "  Synthetic only\n" + "exact full content ".repeat(700), mood: "neutral" };
  const save = () => request(app).post("/api/journal").set("Authorization", `Bearer ${token}`).send(entry);
  const responses = await Promise.all([save(), save()]);
  expect(responses.map(r => r.status)).toEqual([200, 200]);
  expect((await pool.query("SELECT count(*) FROM journals WHERE id=$1", [entry.id])).rows[0].count).toBe("1");
  // New Express instance uses the same durable database, not component memory.
  const reopened = await request(application()).get(`/api/journal/${entry.id}`).set("Authorization", `Bearer ${token}`);
  expect(reopened.body.data.content).toBe(entry.content);
  expect(reopened.body.data.userId).toBe(userId);
  for (const method of ["get", "put", "delete"]) {
    expect((await request(app)[method](`/api/journal/${entry.id}`).set("Authorization", `Bearer ${other}`).send({content:"forbidden"})).status).toBe(400);
    // Unauthenticated writes may be rejected by CSRF before route auth.
    expect([401, 403]).toContain((await request(app)[method](`/api/journal/${entry.id}`).send({content:"forbidden"})).status);
  }
  expect((await pool.query("SELECT text FROM journals WHERE id=$1", [entry.id])).rows[0].text).toBe(entry.content);
});

test("reflection persistence preserves exact whitespace and deduplicates retries per owner", async () => {
  const token = await fixtureToken();
  const entry = {id:crypto.randomUUID(),text:"  Synthetic reflection\nFull exact content\n "};
  const save = () => request(app).post("/api/reflection/entries").set("Authorization",`Bearer ${token}`).send(entry);
  expect((await save()).body.entry.text).toBe(entry.text);
  expect((await save()).body.entry.id).toBe(entry.id);
  const list = await request(application()).get("/api/reflection/entries").set("Authorization",`Bearer ${token}`);
  expect(list.body.entries.filter(row => row.id === entry.id)).toHaveLength(1);
  const other = await fixtureToken(crypto.randomUUID());
  expect((await request(app).get("/api/reflection/entries").set("Authorization",`Bearer ${other}`)).body.entries).toEqual([]);
});

test("saved boundaries cannot transfer ownership or mutate identifiers; owners can edit and delete", async () => {
  const owner = await fixtureToken();
  const otherId = crypto.randomUUID();
  const other = await fixtureToken(otherId);
  const call = (method, path, data, token = owner) =>
    request(app)[method](`/api/wellness-tools${path}`).set("Authorization", `Bearer ${token}`).send(data);
  const created = await call("post", "/boundaries", { situation: "Synthetic only", script: "My boundary" });
  expect(created.status).toBe(201);
  const id = created.body.data.id;
  for (const body of [{ userId: otherId }, { id: crypto.randomUUID() }, { createdAt: "2020-01-01" }, { script: {} }]) {
    expect((await call("patch", `/boundaries/${id}`, body)).status).toBe(400);
  }
  expect((await call("get", "/boundaries", undefined, other)).body.data).toEqual([]);
  expect((await call("patch", `/boundaries/${id}`, { script: "forbidden" }, other)).status).toBe(404);
  expect((await call("delete", `/boundaries/${id}`, undefined, other)).status).toBe(404);
  for (const method of ["patch", "delete"]) {
    expect([401, 403]).toContain((await request(app)[method](`/api/wellness-tools/boundaries/${id}`).send({ script: "guest" })).status);
  }
  const edited = await call("patch", `/boundaries/${id}`, { script: "  Full revised boundary\n " });
  expect(edited.body.data.script).toBe("  Full revised boundary\n ");
  expect(edited.body.data.userId).toBe(userId);
  expect((await call("delete", `/boundaries/${id}`)).status).toBe(200);
  expect((await call("get", "/boundaries")).body.data).toEqual([]);
});

test("grief-letter reopen preserves full content and delete is owner- and tool-specific", async () => {
  const owner = await fixtureToken();
  const other = await fixtureToken(crypto.randomUUID());
  const content = "  Synthetic unsent letter\n" + "Full content retained. ".repeat(300) + "\n ";
  const created = await request(app).post("/api/wellness-tools/grief-letter")
    .set("Authorization", `Bearer ${owner}`).send({ recipient: "Synthetic", content });
  expect(created.status).toBe(201);
  const id = created.body.data.id;
  const reopened = await request(application()).get("/api/wellness-tools/grief-letter").set("Authorization", `Bearer ${owner}`);
  expect(reopened.body.data[0].text).toBe(content);
  expect((await request(app).get("/api/wellness-tools/grief-letter").set("Authorization", `Bearer ${other}`)).body.data).toEqual([]);
  expect((await request(app).delete(`/api/wellness-tools/grief-letter/${id}`).set("Authorization", `Bearer ${other}`)).status).toBe(404);
  expect([401, 403]).toContain((await request(app).delete(`/api/wellness-tools/grief-letter/${id}`)).status);
  const weeklyId = crypto.randomUUID();
  await pool.query("INSERT INTO reflections(id,user_id,text,mode) VALUES($1,$2,$3,$4)",
    [weeklyId, userId, '{"highlight":"Synthetic"}', "weekly-reflection"]);
  expect((await request(app).delete(`/api/wellness-tools/grief-letter/${weeklyId}`).set("Authorization", `Bearer ${owner}`)).status).toBe(404);
  expect((await pool.query("SELECT id FROM reflections WHERE id=$1", [weeklyId])).rowCount).toBe(1);
  expect((await request(app).delete(`/api/wellness-tools/grief-letter/${id}`).set("Authorization", `Bearer ${owner}`)).status).toBe(200);
});

test("challenge progress survives a fresh HTTP app; malformed progress fails without replacing data", async () => {
  const owner = await fixtureToken();
  const other = await fixtureToken(crypto.randomUUID());
  const progress = { day: 3, answers: { reflection: "  Synthetic full answer\n " } };
  const saved = await request(app).post("/api/wellness-tools/challenge-progress").set("Authorization", `Bearer ${owner}`).send({ progress });
  expect(saved.status).toBe(201);
  expect((await request(application()).get("/api/wellness-tools/challenge-progress").set("Authorization", `Bearer ${owner}`)).body.data.progress).toEqual(progress);
  expect((await request(app).get("/api/wellness-tools/challenge-progress").set("Authorization", `Bearer ${other}`)).body.data.progress).toEqual({});
  await pool.query("UPDATE reflections SET text='not-json' WHERE id=$1", [saved.body.data.id]);
  expect((await request(app).get("/api/wellness-tools/challenge-progress").set("Authorization", `Bearer ${owner}`)).status).toBe(500);
  expect((await pool.query("SELECT text FROM reflections WHERE id=$1", [saved.body.data.id])).rows[0].text).toBe("not-json");
});

test("denied browser storage cannot crash request headers; session boundaries clear private cache", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const session = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  vi.stubGlobal("window", {location:{origin:"https://fixture.invalid"}});
  Object.defineProperty(globalThis, "localStorage", {configurable:true,get(){throw new Error("Storage denied");}});
  Object.defineProperty(globalThis, "sessionStorage", {configurable:true,get(){throw new Error("Storage denied");}});
  try {
    expect(() => getRequestHeaders("/api/admin/billing")).not.toThrow();
    queryClient.setQueryData(["/api/journal","synthetic-owner"], [{content:"synthetic private text"}]);
    clearPrivateQueries();
    expect(queryClient.getQueryData(["/api/journal","synthetic-owner"])).toBeUndefined();
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous); else delete globalThis.localStorage;
    if (session) Object.defineProperty(globalThis, "sessionStorage", session); else delete globalThis.sessionStorage;
    vi.unstubAllGlobals();
  }
});

test("administrator guard permits both expiring session forms and denies other credentials", async () => {
  await pool.query("UPDATE users SET role='admin' WHERE id=$1", [userId]);
  const sign = (claims, expiresIn = "15m") => jwt.sign(claims, process.env.JWT_SECRET, { expiresIn });
  for (const token of [null, "invalid", sign({id:userId,role:"user"}), sign({role:"admin"}, "-1s")]) {
    let req = request(app).get("/api/admin/browser-health");
    if (token) req = req.set("Authorization", `Bearer ${token}`);
    expect([401, 403]).toContain((await req).status);
  }
  const login = await request(app).post("/api/auth/login").set("Sec-Fetch-Site","same-origin").send({email,password:oldPassword});
  expect(login.status).toBe(200);
  const accountToken = login.body.token;
  expect((await request(app).get("/api/admin/browser-health").set("Authorization",`Bearer ${accountToken}`)).status).toBe(200);
  const exchanged = (await createSession({kind:"exchanged_admin"})).token;
  expect((await request(app).get("/api/admin/browser-health").set("x-admin-session",exchanged)).status).toBe(200);
  await pool.query("UPDATE users SET role='user' WHERE id=$1", [userId]);
  expect((await request(app).get("/api/admin/browser-health").set("Authorization",`Bearer ${accountToken}`)).status).toBe(403);
  const failedLookup = vi.spyOn(sessionBoundary,"verifySessionToken").mockRejectedValueOnce(new Error("Synthetic authorization outage"));
  try {
    expect((await request(app).get("/api/admin/browser-health").set("Authorization",`Bearer ${accountToken}`)).status).toBe(503);
  } finally { failedLookup.mockRestore(); }
  expect((await request(app).post("/api/auth/refresh").set("Authorization", `Bearer ${exchanged}`)).status).toBe(403);
});

test("issuance, URL parsing, hash/expiry, fresh reset and actual login compatibility", async () => {
  const { token } = await issue();
  const row = (await pool.query("SELECT * FROM password_reset_tokens")).rows[0];
  expect(row.token_hash === crypto.createHash("sha256").update(token).digest("hex")).toBe(true);
  expect(Math.abs(row.expires_at.getTime() - Date.now() - 3600000)).toBeLessThan(5000);
  expect((await confirm(token)).status).toBe(200);
  expect((await request(app).post("/api/auth/login").set("Sec-Fetch-Site", "same-origin")
    .send({ email, password: newPassword })).status).toBe(200);
  expect((await request(app).post("/api/auth/login").set("Sec-Fetch-Site", "same-origin")
    .send({ email, password: oldPassword })).status).toBe(401);
});

test("missing/malformed/expired/reused tokens and weak passwords reject without mutation", async () => {
  const original = await state();
  for (const token of [undefined, "", "not-a-token", "a".repeat(64)]) {
    const response = await confirm(token);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("RESET_TOKEN_INVALID");
    expect(response.body.requestId).toBe("fixture-request");
    expect((await state()) === original).toBe(true);
  }
  const { token } = await issue();
  expect((await confirm(token, "short")).status).toBe(400);
  await pool.query("UPDATE password_reset_tokens SET expires_at=now()-interval '1 second'");
  expect((await confirm(token)).status).toBe(400);
  expect((await state()) === original).toBe(true);
  await pool.query("UPDATE password_reset_tokens SET expires_at=now()+interval '1 hour'");
  expect((await confirm(token)).status).toBe(200);
  const updated = await state();
  expect((await confirm(token, "Another-fixture-password")).status).toBe(400);
  expect((await state()) === updated).toBe(true);
});

test("concurrent HTTP confirmations have exactly one winner", async () => {
  const { token } = await issue();
  const responses = await Promise.all(Array.from({ length: 4 }, () => confirm(token)));
  expect(responses.map(r => r.status).sort()).toEqual([200, 400, 400, 400]);
});

test("database failure consuming token rolls back password replacement", async () => {
  const { token } = await issue();
  const original = await state();
  await pool.query(`CREATE OR REPLACE FUNCTION fail_reset_fixture() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'synthetic reset failure'; END $$`);
  await pool.query(`CREATE TRIGGER reset_failure BEFORE UPDATE ON password_reset_tokens
    FOR EACH ROW EXECUTE FUNCTION fail_reset_fixture()`);
  expect((await confirm(token)).status).toBe(500);
  expect((await state()) === original).toBe(true);
  expect((await pool.query("SELECT used_at FROM password_reset_tokens")).rows[0].used_at).toBeNull();
});

test("failure replacing password rolls back token claim and permits retry", async () => {
  const { token } = await issue();
  const original = await state();
  await pool.query(`CREATE OR REPLACE FUNCTION fail_reset_fixture() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'synthetic reset failure'; END $$`);
  await pool.query(`CREATE TRIGGER reset_failure BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION fail_reset_fixture()`);
  const response = await confirm(token);
  expect(response.status).toBe(500);
  expect(response.body.code).toBe("RESET_CONFIRM_FAILED");
  expect((await state()) === original).toBe(true);
  expect((await pool.query("SELECT used_at FROM password_reset_tokens")).rows[0].used_at).toBeNull();
  await pool.query("DROP TRIGGER reset_failure ON users");
  expect((await confirm(token)).status).toBe(200);
});

test("GET does not consume; recreated HTTP application retains stored token", async () => {
  const { url, token } = await issue();
  await request(app).get(`${url.pathname}${url.search}`);
  expect((await request(app).get(`/api/account/password-reset/confirm${url.search}`)).status).toBe(404);
  expect((await pool.query("SELECT used_at FROM password_reset_tokens")).rows[0].used_at).toBeNull();
  app = application();
  expect((await confirm(token)).status).toBe(200);
});

test("forgot-password response is generic for nonexistent account", async () => {
  const missing = await request(app).post("/api/account/password-reset/request")
    .send({ email: "missing@example.invalid" });
  const existing = await request(app).post("/api/account/password-reset/request").send({ email });
  expect(missing.status).toBe(200);
  expect(missing.body).toEqual(existing.body);
  expect(fixture.emails.length).toBe(1);
});

test("invalid email returns validation response rather than Zod v4 TypeError", async () => {
  const response = await request(app).post("/api/account/password-reset/request").send({ email: "bad" });
  expect(response.status).toBe(400);
  expect(response.body.code).toBe("RESET_INPUT_INVALID");
  expect(fixture.emails.length).toBe(0);
});

test("global CSRF and same-origin login protection remain enforced", async () => {
  expect((await request(app).post("/api/account/onboarding").send({ goal: "test" })).status).toBe(403);
  const response = await request(app).post("/api/auth/login").set("Sec-Fetch-Site", "cross-site")
    .send({ email, password: oldPassword });
  expect(response.status).toBe(403);
  expect(response.body.code).toBe("AUTH_ORIGIN_REQUIRED");
});

test("client uses structured codes, not unrelated invalid/expired text", async () => {
  expect(passwordResetErrorMessage({ message: "invalid password" })).not.toContain("reset link");
  expect(passwordResetErrorMessage({ message: "expired session", status: 500 })).not.toContain("reset link");
  expect(passwordResetErrorMessage({ code: "RESET_TOKEN_INVALID" })).toContain("reset link");
  expect(passwordResetErrorMessage({ code: "RESET_PASSWORD_INVALID" })).toContain("8 characters");
  expect(passwordResetErrorMessage({ status: 429 })).toContain("wait");
  // Exercise the real API helper and real mounted handler over HTTP.
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try {
    await expect(apiRequest("POST",
      `http://127.0.0.1:${server.address().port}/api/account/password-reset/confirm`,
      { token: "malformed", password: newPassword }
    )).rejects.toMatchObject({
      status: 400, code: "RESET_TOKEN_INVALID", requestId: "fixture-request",
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});