import { mock } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fork } from "node:child_process";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import express from "express";
import request from "supertest";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

if (!process.env.RESET_TEST_SOCKET?.startsWith("/tmp/mmhb-reset-") || process.env.DATABASE_URL)
  throw new Error("Disposable socket required");
const pool = new pg.Pool({ host: process.env.RESET_TEST_SOCKET, user: "reset_fixture", database: "reset_fixture", ssl: false });
const db = drizzle(pool);
mock.module(new URL("../../server/db/client.mjs", import.meta.url).href, { namedExports: { pool, db }, defaultExport: db });
mock.module(new URL("../../server/db/connection.mjs", import.meta.url).href, { namedExports: { pool, db } });
const boundary = await import("../../server/services/sessionBoundary.mjs");
const { createSession, verifySessionToken, rotateSession, revokePresentedSessions, verifyOidcSession } = boundary;
if (process.argv[2] === "restart") {
  process.on("message", async ({ token, active }) => {
    try {
      await assert.rejects(verifySessionToken(token), boundary.SessionDenied);
      assert.ok((await verifySessionToken(active)).id);
      process.send({ ok: true });
    } finally { await pool.end(); process.exit(); }
  });
} else {
  try {
    await pool.query("CREATE TABLE users (id uuid PRIMARY KEY, email text, role text, name text, created_at timestamptz DEFAULT now(), subscription_status text, profile_image_url text, timezone text)");
    await pool.query(await readFile("migrations/manual/20261008_revocable_sessions.sql", "utf8"));
    const userId = "11111111-1111-4111-8111-111111111111";
    await pool.query("INSERT INTO users(id,email,role) VALUES ($1,'fixture@example.invalid','user')", [userId]);
    const first = await createSession({ userId });
    const otherDevice = await createSession({ userId });
    assert.equal((await verifySessionToken(first.token)).id, userId);
    process.env.AUTH_SESSION_MAINTENANCE = "true";
    try {
      await assert.rejects(createSession({ userId }), /maintenance/);
      await assert.rejects(createSession({ kind: "exchanged_admin" }), /maintenance/);
      await assert.rejects(createSession({ userId, kind: "oidc", oidcSessionId: "fixture" }), /maintenance/);
      await assert.rejects(verifySessionToken(first.token), /maintenance/);
      await assert.rejects(rotateSession(first.refreshToken), /maintenance/);
      await assert.rejects(verifyOidcSession({}), /maintenance/);
      await revokePresentedSessions({ tokens: [otherDevice.token] });
      const publicApp = express();
      const { optionalAuth } = await import("../../server/middleware/auth.mjs");
      publicApp.get("/crisis", optionalAuth, (req, res) => res.sendStatus(200));
      assert.equal((await request(publicApp).get("/crisis")).status, 200);
      assert.equal((await request(publicApp).get("/crisis").set("Authorization", `Bearer ${first.token}`)).status, 503);
    } finally {
      delete process.env.AUTH_SESSION_MAINTENANCE;
    }
    await assert.rejects(verifySessionToken(otherDevice.token));
    assert.ok(await verifySessionToken(first.token));
    // Continue the device-isolation scenario with a fresh second device.
    Object.assign(otherDevice, await createSession({ userId }));
    console.log("PASS maintenance denies issuance/access/refresh/OIDC, allows anonymous crisis access and logout, retains revocation on recovery");
    const raced = await Promise.allSettled([rotateSession(first.refreshToken), rotateSession(first.refreshToken)]);
    assert.equal(raced.filter(r => r.status === "fulfilled").length, 1);
    const successor = raced.find(r => r.status === "fulfilled").value;
    await revokePresentedSessions({ refreshToken: first.refreshToken });
    for (const token of [first.token, successor.token]) await assert.rejects(verifySessionToken(token));
    await assert.rejects(rotateSession(successor.refreshToken));
    assert.ok(await verifySessionToken(otherDevice.token));
    const logoutFirst = await createSession({ userId });
    await revokePresentedSessions({ tokens: [logoutFirst.token] });
    await assert.rejects(rotateSession(logoutFirst.refreshToken));
    console.log("PASS rotation single winner, refresh-first and logout-first, replay, device isolation");

    const { requireAuth, optionalAuth, requireAuthStrict } = await import("../../server/middleware/auth.mjs");
    const { requireVerifiedAdministrator } = await import("../../server/middleware/adminAccess.mjs");
    const auth = (await import("../../server/routes/auth.mjs")).default;
    const app = express();
    app.use(express.json(), cookieParser());
    app.use("/api/auth", auth);
    const cookieOnly = await createSession({ userId });
    const refreshed = await request(app).post("/api/auth/refresh").set("Cookie", `refresh_token=${cookieOnly.refreshToken}`);
    assert.equal(refreshed.status, 200);
    assert.equal((await request(app).post("/api/auth/refresh").set("Cookie", `refresh_token=${cookieOnly.refreshToken}`)).status, 409);
    assert.equal((await request(app).post("/api/auth/logout").set("Cookie", `refresh_token=${cookieOnly.refreshToken}`)).status, 200);
    await assert.rejects(verifySessionToken(refreshed.body.token));
    // Actual simultaneous requests: any returned successor is unusable after
    // logout resolves, regardless of which transaction acquires the row first.
    for (let i = 0; i < 6; i++) {
      const racing = await createSession({ userId });
      const [rotation, logout] = await Promise.all([
        request(app).post("/api/auth/refresh").set("Cookie", `refresh_token=${racing.refreshToken}`),
        request(app).post("/api/auth/logout").set("Cookie", `refresh_token=${racing.refreshToken}`),
      ]);
      assert.equal(logout.status, 200);
      assert.ok([200, 401].includes(rotation.status));
      if (rotation.status === 200) await assert.rejects(verifySessionToken(rotation.body.token));
      await assert.rejects(verifySessionToken(racing.token));
    }
    console.log("PASS real refresh/logout routes, stale-cookie logout and simultaneous races");
    for (const [name, guard] of Object.entries({ requireAuth, optionalAuth, requireAuthStrict, requireVerifiedAdministrator }))
      app.get(`/${name}`, guard, (req, res) => res.json({ user: req.user }));
    const legacy = jwt.sign({ id: userId, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1h" });
    for (const name of ["requireAuth", "optionalAuth", "requireAuthStrict", "requireVerifiedAdministrator"])
      assert.equal((await request(app).get(`/${name}`).set("Authorization", `Bearer ${legacy}`)).status, 401);
    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [userId]);
    assert.equal((await request(app).get("/requireVerifiedAdministrator").set("Authorization", `Bearer ${otherDevice.token}`)).status, 200);
    await assert.rejects(rotateSession(otherDevice.refreshToken));
    await pool.query("UPDATE users SET role='user' WHERE id=$1", [userId]);
    assert.equal((await request(app).get("/requireVerifiedAdministrator").set("Authorization", `Bearer ${otherDevice.token}`)).status, 403);
    const admin = await createSession({ kind: "exchanged_admin" });
    assert.equal((await request(app).get("/requireVerifiedAdministrator").set("x-admin-session", admin.token)).status, 200);
    assert.equal((await request(app).get("/requireAuth").set("Authorization", `Bearer ${admin.token}`)).status, 401);
    assert.equal((await request(app).post("/api/auth/logout").set("x-admin-session", admin.token)).status, 200);
    assert.equal((await request(app).get("/requireVerifiedAdministrator").set("x-admin-session", admin.token)).status, 401);
    console.log("PASS actual guards/logout route, legacy denial, current roles, both admin kinds");
    process.env.ADMIN_TOKEN = "synthetic-admin-exchange-only";
    const adminRouter = (await import("../../server/routes/admin.mjs")).default;
    app.use("/api/admin", adminRouter);
    const exchange = await request(app).post("/api/admin/verify-token").send({ token: process.env.ADMIN_TOKEN });
    assert.equal(exchange.status, 200);
    const schema = await import("../../shared/schema.mjs");
    const { getTableConfig } = await import("drizzle-orm/pg-core");
    for (const table of [schema.socialPosts, schema.publishingEvents]) {
      const config = getTableConfig(table);
      const columns = config.columns.map(c => `"${c.name}" ${c.getSQLType()}${c.name === "id" ? " DEFAULT gen_random_uuid() PRIMARY KEY" : ""}`);
      await pool.query(`CREATE TABLE "${config.name}" (${columns.join(",")})`);
    }
    const social = (await import("../../server/routes/social-enterprise.mjs")).default;
    app.use("/api/admin/social", requireVerifiedAdministrator, social);
    const created = await request(app).post("/api/admin/social/post").set("x-admin-session", exchange.body.sessionToken)
      .send({ title: "Synthetic draft", content: "Educational content", safetyNote: "Educational only" });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const postId = (await pool.query("SELECT id FROM social_posts LIMIT 1")).rows[0].id;
    const updated = await request(app).put(`/api/admin/social/post/${postId}`).set("x-admin-session", exchange.body.sessionToken)
      .send({ title: "Updated synthetic draft" });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal((await pool.query("SELECT title FROM social_posts WHERE id=$1", [postId])).rows[0].title, "Updated synthetic draft");
    console.log("PASS exchanged-admin actual social create/update");
    assert.equal((await request(app).get("/api/admin/verify-session").set("Authorization", `Bearer ${exchange.body.sessionToken}`)).status, 200);
    await request(app).post("/api/auth/logout").set("x-admin-session", exchange.body.sessionToken);
    assert.equal((await request(app).get("/api/admin/verify-session").set("Authorization", `Bearer ${exchange.body.sessionToken}`)).status, 401);
    console.log("PASS actual administrator exchange/sign-out/replay");

    const expiring = await createSession({ userId });
    const decoded = jwt.decode(expiring.token);
    const expired = jwt.sign({ ...decoded, exp: 1 }, process.env.JWT_SECRET);
    await assert.rejects(verifySessionToken(expired));
    await revokePresentedSessions({ tokens: [expired] });
    await assert.rejects(verifySessionToken(expiring.token));
    for (const override of [{ aud: "wrong" }, { purpose: "mfa" }, { iss: "wrong" }, { sid: "22222222-2222-4222-8222-222222222222" }])
      await assert.rejects(verifySessionToken(jwt.sign({ ...jwt.decode(otherDevice.token), ...override }, process.env.JWT_SECRET)));
    const oidc = await createSession({ kind: "oidc", userId, oidcSessionId: "synthetic-oidc-session" });
    const staleSave = { sessionID: "synthetic-oidc-session", session: { authFamilyId: oidc.family.id } };
    assert.equal((await verifyOidcSession(staleSave)).id, userId);
    await revokePresentedSessions({ oidcSessionId: staleSave.sessionID });
    await assert.rejects(verifyOidcSession(structuredClone(staleSave)));
    console.log("PASS expiry, token domain, OIDC stale-save denial");

    await new Promise((resolve, reject) => {
      const child = fork(new URL(import.meta.url), ["restart"], { execArgv: ["--experimental-test-module-mocks"], stdio: ["ignore", "inherit", "inherit", "ipc"] });
      const timeout = setTimeout(() => { child.kill(); reject(new Error("Restart timed out")); }, 20000);
      let ok;
      child.on("message", message => { ok = message.ok; });
      child.on("exit", code => { clearTimeout(timeout); code === 0 && ok ? resolve() : reject(new Error("Restart failed")); });
      child.send({ token: successor.token, active: otherDevice.token });
    });
    console.log("PASS separate-process durable revocation and active session");
    await pool.query("ALTER TABLE auth_session_families RENAME TO unavailable_families");
    assert.equal((await request(app).get("/requireAuth").set("Authorization", `Bearer ${otherDevice.token}`)).status, 503);
    assert.equal((await request(app).post("/api/auth/logout").set("Authorization", `Bearer ${otherDevice.token}`)).status, 503);
    await pool.query("ALTER TABLE unavailable_families RENAME TO auth_session_families");
    console.log("PASS database unavailable fails closed");
    const expiredFamily = await createSession({ userId });
    await pool.query("UPDATE auth_session_families SET created_at=now()-interval '2 days', expires_at=now()-interval '1 day' WHERE id=$1", [expiredFamily.family.id]);
    await assert.rejects(verifySessionToken(expiredFamily.token));
    await assert.rejects(rotateSession(expiredFamily.refreshToken));
    const expiredRefresh = await createSession({ userId });
    await pool.query("UPDATE auth_session_refresh_credentials SET created_at=now()-interval '2 days', expires_at=now()-interval '1 day' WHERE session_id=$1", [expiredRefresh.family.id]);
    await assert.rejects(rotateSession(expiredRefresh.refreshToken));
    await boundary.revokeAccountSessions(userId);
    await assert.rejects(verifySessionToken(otherDevice.token));
    const deleted = await createSession({ userId });
    await pool.query("DELETE FROM users WHERE id=$1", [userId]);
    await assert.rejects(verifySessionToken(deleted.token));
    console.log("PASS family/refresh expiry, account-wide revocation, deleted account");
  } finally { await pool.end(); }
}
