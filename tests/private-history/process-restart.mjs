import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

if (!process.env.RESET_TEST_SOCKET?.startsWith("/tmp/mmhb-reset-") ||
    process.env.DATABASE_URL || process.env.RESEND_API_KEY) {
  throw new Error("Only the disposable private-history fixture may run this test");
}

if (!process.argv[2]) {
  const owner = randomUUID(), operationId = randomUUID();
  async function child(phase) {
    return new Promise((resolve, reject) => {
      const processChild = fork(fileURLToPath(import.meta.url), [phase], {
        env: process.env, execArgv: ["--experimental-test-module-mocks", "--no-warnings"],
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      });
      const timeout = setTimeout(() => processChild.kill(), 30000);
      let result;
      processChild.on("message", message => { result = message; });
      processChild.on("error", reject);
      processChild.on("exit", code => {
        clearTimeout(timeout);
        if (code || !result?.ok) reject(new Error(`Private-history ${phase} failed`));
        else resolve({ ...result, pid: processChild.pid });
      });
      processChild.send({ owner, operationId });
    });
  }
  const created = await child("create");
  const reopened = await child("reopen");
  assert.notEqual(created.pid, reopened.pid);
  assert.equal(created.id, reopened.id);
  console.log("PASS private history across exited/restarted OS processes: full reopen, exact retry, rollback read-only, retained operation and preexisting data");
} else {
  const { owner, operationId } = await new Promise(resolve => process.once("message", resolve));
  const { mock } = await import("node:test");
  const { readFile } = await import("node:fs/promises");
  const { Pool } = await import("pg");
  const pool = new Pool({ host: process.env.RESET_TEST_SOCKET, database: "reset_fixture", user: "reset_fixture", ssl: false });
  try {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const db = drizzle(pool);
    mock.module(new URL("../../server/db/connection.mjs", import.meta.url).href, { namedExports: { pool, db } });
    mock.module(new URL("../../server/db/client.mjs", import.meta.url).href, { namedExports: { pool, db }, defaultExport: db });
    if (process.argv[2] === "create") {
      await pool.query("CREATE TABLE users(id uuid PRIMARY KEY,email text,role text)");
      await pool.query("INSERT INTO users VALUES($1,'restart@example.invalid','user')", [owner]);
      await pool.query(await readFile("migrations/manual/20261008_revocable_sessions.sql", "utf8"));
    }
    const express = (await import("express")).default;
    const request = (await import("supertest")).default;
    const jwt = (await import("jsonwebtoken")).default;
    const route = (await import("../../server/routes/private-history.mjs")).default;
    const app = express();
    app.use(express.json({ limit: "600kb" }));
    app.use("/api/private-history", route);
    const { createSession } = await import("../../server/services/sessionBoundary.mjs");
    const token = (await createSession({userId:owner})).token;
    const call = (method, body) => request(app)[method]("/api/private-history/draft:restart")
      .set("Authorization", `Bearer ${token}`).send(body);
    const payload = { text: "  Full synthetic draft\n".repeat(400), progress: { reflection: "confirmed", journal: "pending" } };
    const operation = { operationId, expectedRevision: 0, payload };
    if (process.argv[2] === "create") {
      await pool.query("CREATE TABLE private_history_legacy_sentinel(id integer PRIMARY KEY, text text NOT NULL)");
      await pool.query("INSERT INTO private_history_legacy_sentinel VALUES(1,'preexisting synthetic content')");
      await pool.query(await readFile(new URL("../../server/db/migrations/private-history-additive.sql", import.meta.url), "utf8"));
      const saved = await call("put", operation);
      assert.equal(saved.status, 200);
      process.send({ ok: true, id: saved.body.item.id });
    } else {
      const read = await call("get");
      assert.equal(read.status, 200);
      assert.deepEqual(read.body.item.payload, payload);
      assert.equal(read.body.item.revision, 1);
      const retry = await call("put", operation);
      assert.equal(retry.status, 200);
      assert.deepEqual(retry.body.item, read.body.item);
      app.set("privateHistoryReadOnly", true);
      assert.equal((await call("put", operation)).status, 503);
      assert.deepEqual((await call("get")).body.item, read.body.item);
      app.set("privateHistoryReadOnly", false);
      assert.equal((await call("put", operation)).body.item.revision, 1);
      assert.equal((await pool.query("SELECT count(*) FROM private_history_operations")).rows[0].count, "1");
      assert.equal((await pool.query("SELECT text FROM private_history_legacy_sentinel WHERE id=1")).rows[0].text, "preexisting synthetic content");
      process.send({ ok: true, id: read.body.item.id });
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally { await pool.end(); }
}
