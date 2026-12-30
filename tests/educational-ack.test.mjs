import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import {
  EDUCATIONAL_ACK_REQUIRED,
  EDUCATIONAL_NOTICE,
  EDUCATIONAL_NOTICE_VERSION,
} from "../shared/educationalNotice.mjs";

test("tool writes require a current educational acknowledgement", async () => {
  const dir = mkdtempSync("/tmp/mmhb-edu-ack-");
  const pgBin = "/usr/lib/postgresql/16/bin";
  const env = { HOME: dir, PATH: `${pgBin}:${process.env.PATH}`, LC_ALL: "C" };
  process.env.PATH = env.PATH;
  const run = (command, args) => execFileSync(command, args, { env, cwd: dir, stdio: "pipe" });
  let started = false;
  let pool;
  const data = `${dir}/db`;
  try {
    run("initdb", ["-D", data, "-U", "fixture", "-A", "trust", "--encoding=UTF8"]);
    run("pg_ctl", ["-D", data, "-l", `${dir}/postgres.log`, "-o", `-h '' -k ${dir}`, "-w", "start"]);
    started = true;
    Object.assign(process.env, {
      DOTENV_CONFIG_PATH: "/dev/null",
      NODE_ENV: "test",
      DATABASE_SSL: "false",
      DATABASE_URL: `postgresql://fixture@localhost/postgres?host=${encodeURIComponent(dir)}`,
      JWT_SECRET: randomUUID() + randomUUID(),
      SESSION_SECRET: randomUUID() + randomUUID(),
      AUTH_SESSION_MAINTENANCE: "false",
    });
    ({ pool } = await import("../server/db/client.mjs"));
    const schema = readFileSync(new URL("../server/db/schema.canonical.sql", import.meta.url), "utf8");
    for (const statement of schema.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean)) {
      await pool.query(statement).catch(() => {});
    }
    await pool.query(readFileSync(new URL("../migrations/manual/20261008_revocable_sessions.sql", import.meta.url), "utf8"));
    const { createSession } = await import("../server/services/sessionBoundary.mjs");
    const { default: educationalAckRoutes } = await import("../server/routes/educationalAck.mjs");
    const { gateToolWrites } = await import("../server/educationalAck.mjs");
    const { default: wellnessToolsRoutes } = await import("../server/routes/wellness-tools.mjs");
    const { default: journalRoutes } = await import("../server/routes/journal.mjs");
    const { default: moodRoutes } = await import("../server/routes/mood.mjs");
    const { default: reflectionRoutes } = await import("../server/routes/reflection.mjs");
    const { default: statesRoutes } = await import("../server/routes/states.mjs");
    const { default: streaksRoutes } = await import("../server/routes/streaks.mjs");
    const { default: userRoutes } = await import("../server/routes/user.mjs");
    const { chatHistoryMayPersist } = await import("../server/healthConsent.mjs");

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/educational-ack", educationalAckRoutes);
    app.use("/api/wellness-tools", gateToolWrites, wellnessToolsRoutes);
    app.use("/api/journal", gateToolWrites, journalRoutes);
    app.use("/api/mood", gateToolWrites, moodRoutes);
    app.use("/api/moods", gateToolWrites, moodRoutes);
    app.use("/api/reflection", gateToolWrites, reflectionRoutes);
    app.use("/api/states", gateToolWrites, statesRoutes);
    app.use("/api/streaks", gateToolWrites, streaksRoutes);
    app.use("/api/user", userRoutes);
    app.post("/api/crisis/probe", (_req, res) => res.json({ ok: true }));
    app.post("/api/ai/chat", (_req, res) => res.json({ ok: true, crisis: false }));

    const guest = request.agent(app);
    const blockedGuest = await guest.post("/api/wellness-tools/values").send({ coreValues: ["care"] });
    assert.equal(blockedGuest.status, 403);
    assert.equal(blockedGuest.body.code, EDUCATIONAL_ACK_REQUIRED);

    const guestAck = await guest.post("/api/educational-ack").send({
      acknowledged: true,
      noticeVersion: EDUCATIONAL_NOTICE_VERSION,
    });
    assert.equal(guestAck.status, 200);
    assert.equal(guestAck.body.acknowledged, true);
    assert.equal(guestAck.body.scope, "session");
    const guestStatus = await guest.get("/api/educational-ack");
    assert.equal(guestStatus.body.acknowledged, true);
    assert.equal(guestStatus.body.notice, EDUCATIONAL_NOTICE);
    const guestWrite = await guest.post("/api/wellness-tools/values").send({ coreValues: ["care"] });
    assert.notEqual(guestWrite.status, 403);

    const userId = randomUUID();
    await pool.query("INSERT INTO users (id, email, name, role) VALUES ($1, $2, 'Ack', 'user')", [userId, `${userId}@example.invalid`]);
    const token = `Bearer ${(await createSession({ userId })).token}`;
    const blockedAccount = await request(app).post("/api/wellness-tools/values").set("Authorization", token).send({ coreValues: ["care"] });
    assert.equal(blockedAccount.status, 403);
    assert.equal(blockedAccount.body.code, EDUCATIONAL_ACK_REQUIRED);

    const accountAck = await request(app).post("/api/educational-ack").set("Authorization", token).send({
      acknowledged: true,
      noticeVersion: EDUCATIONAL_NOTICE_VERSION,
    });
    assert.equal(accountAck.status, 200);
    assert.equal(accountAck.body.scope, "account");
    const row = await pool.query("SELECT educational_ack_at, educational_ack_version FROM users WHERE id = $1", [userId]);
    assert.ok(row.rows[0].educational_ack_at);
    assert.equal(row.rows[0].educational_ack_version, EDUCATIONAL_NOTICE_VERSION);
    const allowed = await request(app).post("/api/wellness-tools/values").set("Authorization", token).send({ coreValues: ["care"] });
    assert.notEqual(allowed.status, 403);

    await pool.query("UPDATE users SET educational_ack_version = 'old-notice' WHERE id = $1", [userId]);
    const stale = await request(app).post("/api/wellness-tools/values").set("Authorization", token).send({ coreValues: ["care"] });
    assert.equal(stale.status, 403);
    assert.equal(stale.body.code, EDUCATIONAL_ACK_REQUIRED);

    const crisis = await request(app).post("/api/crisis/probe").send({ text: "help" });
    assert.equal(crisis.status, 200);
    const chat = await request(app).post("/api/ai/chat").send({ message: "I want to die" });
    assert.equal(chat.status, 200);

    const ungatedUser = randomUUID();
    await pool.query("INSERT INTO users (id, email, name, role) VALUES ($1, $2, 'NoAck', 'user')", [ungatedUser, `${ungatedUser}@example.invalid`]);
    const ungatedToken = `Bearer ${(await createSession({ userId: ungatedUser })).token}`;
    const writes = [
      ["post", "/api/journal", { title: "Note", content: "A private journal line." }],
      ["put", `/api/journal/${randomUUID()}`, { title: "Note", content: "Updated journal line." }],
      ["post", "/api/mood", { rating: 3, emotion: "calm" }],
      ["put", `/api/mood/${randomUUID()}`, { rating: 4, emotion: "steady" }],
      ["post", "/api/moods", { rating: 3, emotion: "calm" }],
      ["post", "/api/reflection/entries", { text: "A reflection long enough to save." }],
      ["post", "/api/reflection/prompt", {}],
      ["post", "/api/states", { energy: "steady", clarity: "clear", openness: "receptive", regulation: "stable", presence: "engaged", pace: "moderate" }],
      ["post", "/api/streaks/checkin", {}],
      ["post", "/api/user/reflection", { content: "A daily reflection long enough." }],
      ["post", "/api/wellness-tools/values", { coreValues: ["care"] }],
      ["post", "/api/wellness-tools/boundaries", { title: "Rest" }],
      ["patch", `/api/wellness-tools/boundaries/${randomUUID()}`, { title: "Rest" }],
      ["post", "/api/wellness-tools/movement", { activity: "walk" }],
      ["post", "/api/wellness-tools/coherence", { minutes: 3 }],
      ["post", "/api/wellness-tools/meaning-map", { title: "Map" }],
      ["post", "/api/wellness-tools/grief-letter", { body: "Letter" }],
      ["post", "/api/wellness-tools/weekly-reflection", { notes: "Week" }],
      ["post", "/api/wellness-tools/challenge-progress", { progress: {} }],
    ];
    for (const [method, path, body] of writes) {
      const blocked = await request(app)[method](path).set("Authorization", ungatedToken).send(body);
      assert.equal(blocked.status, 403, `${method.toUpperCase()} ${path}`);
      assert.equal(blocked.body.code, EDUCATIONAL_ACK_REQUIRED, `${method.toUpperCase()} ${path}`);
    }

    assert.equal(await chatHistoryMayPersist(ungatedUser), false);
    await pool.query("UPDATE users SET health_data_consent_at = NOW() WHERE id = $1", [ungatedUser]);
    assert.equal(await chatHistoryMayPersist(ungatedUser), true);
    await pool.query("UPDATE users SET health_data_consent_at = NULL WHERE id = $1", [ungatedUser]);
    assert.equal(await chatHistoryMayPersist(ungatedUser), false);
    assert.equal(await chatHistoryMayPersist(null), true);
    const orchestrator = readFileSync(new URL("../server/ai/orchestrator.mjs", import.meta.url), "utf8");
    assert.match(orchestrator, /chatHistoryMayPersist\(conversationUserId\)/);
    assert.ok(orchestrator.indexOf("chatHistoryMayPersist") < orchestrator.indexOf("saveMemory(conversationUserId"));
  } finally {
    await pool?.end();
    if (started) run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
    rmSync(dir, { recursive: true, force: true });
  }
});
