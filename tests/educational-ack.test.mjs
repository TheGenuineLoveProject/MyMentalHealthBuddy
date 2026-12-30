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

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/educational-ack", educationalAckRoutes);
    app.use("/api/wellness-tools", gateToolWrites, wellnessToolsRoutes);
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
  } finally {
    await pool?.end();
    if (started) run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
    rmSync(dir, { recursive: true, force: true });
  }
});
