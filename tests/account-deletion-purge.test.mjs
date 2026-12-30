// Live deletion purge against a throwaway local PostgreSQL cluster.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

test("account deletion removes journal, mood, reflection, check-in, chat, newsletter, and consent rows", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mmhb-del-"));
  const socket = path.join(dir, "socket");
  execFileSync("mkdir", ["-p", socket]);
  execFileSync("initdb", ["-D", path.join(dir, "db"), "-U", "fixture_admin", "--auth-local=trust", "--auth-host=reject"]);
  execFileSync("pg_ctl", ["-D", path.join(dir, "db"), "-l", path.join(dir, "postgres.log"), "-o", `-c listen_addresses= -k ${socket}`, "-w", "-t", "20", "start"]);
  const url = `postgresql://fixture_admin@localhost/postgres?host=${encodeURIComponent(socket)}`;
  process.env.DATABASE_URL = url;
  process.env.DATABASE_SSL = "false";
  process.env.NODE_ENV = "test";
  const pool = new pg.Pool({ connectionString: url });
  const userId = randomUUID();
  const email = `gone-${userId.slice(0, 8)}@example.invalid`;
  try {
    await pool.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY,
        email varchar(255) NOT NULL,
        name varchar(255) NOT NULL,
        health_data_consent_at timestamp,
        educational_ack_at timestamp,
        stripe_customer_id text
      );
      CREATE TABLE journals (id uuid PRIMARY KEY, user_id uuid NOT NULL, title varchar(255) NOT NULL, text text NOT NULL);
      CREATE TABLE moods (id uuid PRIMARY KEY, user_id uuid NOT NULL, rating varchar(50) NOT NULL, content text);
      CREATE TABLE reflections (id uuid PRIMARY KEY, user_id uuid NOT NULL, text text NOT NULL);
      CREATE TABLE states (id uuid PRIMARY KEY, user_id uuid NOT NULL, note text);
      CREATE TABLE ai_messages (id text PRIMARY KEY, user_id uuid NOT NULL, role text NOT NULL, content text NOT NULL);
      CREATE TABLE account_conversation_state (user_id uuid PRIMARY KEY, context jsonb);
      CREATE TABLE newsletter_subscribers (id uuid PRIMARY KEY, email varchar(255) NOT NULL);
    `);
    await pool.query(
      `INSERT INTO users (id, email, name, health_data_consent_at, educational_ack_at)
       VALUES ($1, $2, 'Pat', NOW(), NOW())`,
      [userId, email],
    );
    await pool.query(`INSERT INTO journals (id, user_id, title, text) VALUES ($1, $2, 'Day', 'journal secret')`, [randomUUID(), userId]);
    await pool.query(`INSERT INTO moods (id, user_id, rating, content) VALUES ($1, $2, '3', 'mood secret')`, [randomUUID(), userId]);
    await pool.query(`INSERT INTO reflections (id, user_id, text) VALUES ($1, $2, 'reflection secret')`, [randomUUID(), userId]);
    await pool.query(`INSERT INTO states (id, user_id, note) VALUES ($1, $2, 'check-in secret')`, [randomUUID(), userId]);
    await pool.query(`INSERT INTO ai_messages (id, user_id, role, content) VALUES ('m1', $1, 'user', 'chat secret text')`, [userId]);
    await pool.query(`INSERT INTO account_conversation_state (user_id, context) VALUES ($1, $2::jsonb)`, [userId, JSON.stringify({ messages: ["chat secret text"] })]);
    await pool.query(`INSERT INTO newsletter_subscribers (id, email) VALUES ($1, $2)`, [randomUUID(), email]);

    const { deleteUserAccount, remainingUserContent } = await import("../server/account/deleteUserAccount.mjs");
    const result = await deleteUserAccount(userId);
    assert.equal(result.deleted, true);
    assert.deepEqual(await remainingUserContent(userId, email), []);
    for (const table of ["users", "journals", "moods", "reflections", "states", "ai_messages", "account_conversation_state", "newsletter_subscribers"]) {
      const count = await pool.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
      assert.equal(count.rows[0].n, 0, table);
    }
  } finally {
    await pool.end().catch(() => {});
    try { execFileSync("pg_ctl", ["-D", path.join(dir, "db"), "-m", "fast", "-w", "-t", "15", "stop"]); } catch {}
    rmSync(dir, { recursive: true, force: true });
  }
});
