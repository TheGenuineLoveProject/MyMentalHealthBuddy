// Disposable PostgreSQL only. Parent strips configured credentials; child uses
// a private Unix socket. No full-server bootstrap, provider, or migration runner.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
const self = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(self), "../..");
if (!process.argv.includes("--fixture")) {
  // Each run retains its own evidence; never overwrite the original F01 receipt.
  const evidenceRoot = path.join(root, ".local/qualification");
  fs.mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 });
  const evidence = fs.mkdtempSync(path.join(evidenceRoot, "f01-registration-"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mmhb-registration-"));
  fs.chmodSync(dir, 0o700);
  fs.mkdirSync(dir + "/socket", { mode: 0o700 });
  const env = { PATH: process.env.PATH, HOME: dir, LC_ALL: "C" };
  const run = (cmd, args) => execFileSync(cmd, args, { env, timeout: 60000, stdio: "pipe" });
  let started = false;
  const receipt = { status: "FAILED", checks: [], environment: "disposable PostgreSQL, private Unix socket, real Express router on 127.0.0.1", node: process.version };
  try {
    run("initdb", ["-D", dir + "/db", "-U", "fixture", "--auth-local=trust", "--auth-host=reject"]);
    run("pg_ctl", ["-D", dir + "/db", "-l", dir + "/pg.log", "-o", `-c listen_addresses= -k ${dir}/socket`, "-w", "start"]);
    started = true;
    const child = spawnSync(process.execPath, [self, "--fixture", dir], {
      cwd: dir, timeout: 90000, encoding: "utf8",
      env: { ...env, DOTENV_CONFIG_PATH: "/dev/null", NODE_ENV: "test", DATABASE_SSL: "false",
        DATABASE_URL: `postgresql://fixture@localhost/postgres?host=${encodeURIComponent(dir + "/socket")}`,
        JWT_SECRET: "synthetic-registration-only-" + "x".repeat(40) },
    });
    if (fs.existsSync(dir + "/result.json")) Object.assign(receipt, JSON.parse(fs.readFileSync(dir + "/result.json")));
    receipt.childExit = child.status;
    assert.equal(child.status, 0, "Disposable worker failed; see sanitized receipt");
    receipt.status = "PASS";
  } catch (e) {
    receipt.blocker = e.code || "FIXTURE_OR_ASSERTION_FAILED";
  } finally {
    try {
      if (started) run("pg_ctl", ["-D", dir + "/db", "-m", "fast", "-w", "stop"]);
      const status = spawnSync("pg_ctl", ["-D", dir + "/db", "status"], { env });
      receipt.databaseStopped = status.status === 3;
      fs.rmSync(dir, { recursive: true, force: true });
      receipt.temporaryFilesRemoved = !fs.existsSync(dir);
    } catch { receipt.cleanupFailed = true; receipt.status = "FAILED"; }
    fs.writeFileSync(evidence + "/result.json", JSON.stringify(receipt, null, 2), { mode: 0o600 });
    console.log(JSON.stringify(receipt, null, 2));
    console.log("Receipt: " + path.relative(root, evidence + "/result.json"));
  }
  process.exitCode = receipt.status === "PASS" ? 0 : 1;
} else {
  const dir = process.argv.at(-1);
  assert.ok(process.env.DATABASE_URL.includes(encodeURIComponent(dir + "/socket")));
  const { default: express } = await import("express");
  const { pool } = await import("../../server/db/client.mjs");
  const { default: router } = await import("../../server/routes/auth.mjs");
  const observer = await pool.connect();
  const injector = await pool.connect();
  const result = { checks: [], database: (await observer.query("SHOW server_version")).rows[0].server_version };
  const ok = name => result.checks.push({ name, status: "PASS" });
  let server;
  let drop = false;
  const count = async email => (await observer.query(`SELECT
    (SELECT count(*)::int FROM users WHERE email=$1) accounts,
    (SELECT count(*)::int FROM auth_session_families WHERE user_id IN (SELECT id FROM users WHERE email=$1)) families,
    (SELECT count(*)::int FROM auth_session_refresh_credentials WHERE session_id IN
      (SELECT id FROM auth_session_families WHERE user_id IN (SELECT id FROM users WHERE email=$1))) refresh`, [email])).rows[0];
  try {
    await injector.query(`CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email varchar(255) UNIQUE NOT NULL,
      password_hash varchar(255),name varchar(255) NOT NULL,role text DEFAULT 'user',created_at timestamp DEFAULT now(),
      subscription_status text DEFAULT 'free',profile_image_url text,timezone varchar(100) DEFAULT 'UTC',mfa_enabled boolean DEFAULT false)`);
    await injector.query(fs.readFileSync(root + "/migrations/manual/20261008_revocable_sessions.sql", "utf8"));
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const json = res.json.bind(res);
      res.json = body => {
        // This runs only after the real registration transaction resolves.
        // Drop the entire HTTP response before headers/cookies leave the socket.
        if (drop && req.originalUrl === "/api/auth/register" && body.ok) {
          drop = false; res.destroy(); return res;
        }
        return json(body);
      };
      next();
    });
    app.use("/api/auth", router);
    server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const register = email => fetch(base + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "Synthetic-Only-123!" }) });
    assert.notEqual((await observer.query("SELECT pg_backend_pid() p")).rows[0].p, (await injector.query("SELECT pg_backend_pid() p")).rows[0].p);
    ok("Independent injector and observer database connections");
    for (const table of ["auth_session_families", "auth_session_refresh_credentials"]) {
      await injector.query(`CREATE FUNCTION fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture' USING ERRCODE='P0001'; END $$;
        CREATE TRIGGER fixture_failure BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION fixture_fail()`);
      const email = table + "@example.invalid";
      const response = await register(email);
      assert.equal(response.status, 500); assert.equal(response.headers.get("set-cookie"), null);
      assert.equal((await response.json()).token, undefined);
      assert.deepEqual(await count(email), { accounts: 0, families: 0, refresh: 0 });
      await injector.query(`DROP TRIGGER fixture_failure ON ${table}; DROP FUNCTION fixture_fail()`);
      ok(`Pre-commit ${table} failure rolls back account/family/refresh; no credentials`);
    }
    const key = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    assert.equal((await register("signing@example.invalid")).status, 500);
    assert.deepEqual(await count("signing@example.invalid"), { accounts: 0, families: 0, refresh: 0 });
    process.env.JWT_SECRET = key;
    ok("Signing failure rolls back all records");
    drop = true;
    await assert.rejects(register("ack@example.invalid"));
    assert.equal(drop, false);
    assert.deepEqual(await count("ack@example.invalid"), { accounts: 1, families: 1, refresh: 1 });
    const retry = await register("ack@example.invalid");
    assert.equal(retry.status, 409); assert.equal(retry.headers.get("set-cookie"), null);
    assert.deepEqual(await count("ack@example.invalid"), { accounts: 1, families: 1, refresh: 1 });
    ok("Lost HTTP acknowledgment after commit retains one outcome; retry conflicts without duplication");
    const responses = await Promise.all([register("race@example.invalid"), register("race@example.invalid")]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    assert.deepEqual(await count("race@example.invalid"), { accounts: 1, families: 1, refresh: 1 });
    ok("Concurrent registration creates one account and one session");
    const login = await fetch(base + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ack@example.invalid", password: "Synthetic-Only-123!" }) });
    assert.equal(login.status, 200); assert.ok((await login.json()).token);
    ok("Normal login recovers access after lost registration acknowledgment");
  } catch (e) {
    result.failure = { category: e.code || e.name, assertion: e.operator || null };
    process.exitCode = 1;
  } finally {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    observer.release(); injector.release(); await pool.end();
    result.httpStopped = true; result.connectionsClosed = true;
    fs.writeFileSync(dir + "/result.json", JSON.stringify(result));
  }
}
