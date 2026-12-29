import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { createServer, request as httpRequest } from "node:http";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// This script belongs outside the source checkout. Root supplies a disposable
// PostgreSQL 16 TLS database and selects the source bodies before each run.
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
}
const mode = option("--mode", "candidate");
assert(["baseline", "candidate"].includes(mode), "Unsupported qualification mode");
const label = option("--label", mode);
assert(/^[a-z0-9_-]{1,48}$/i.test(label), "Use a short qualification label");
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(option("--repo", resolve(here, "../repo")));
const receiptPath = option("--receipt", null);
const sha256 = value => createHash("sha256").update(value).digest("hex");
const sourcePaths = ["server/routes/auth.mjs", "server/services/refreshTokens.service.mjs"];
const identities = Object.fromEntries(sourcePaths.map(path => {
  const bytes = readFileSync(resolve(repo, path));
  return [path, { size_bytes: bytes.length, sha256: sha256(bytes) }];
}));
assert.equal(process.env.NODE_ENV, "test", "Qualification requires NODE_ENV=test");
const databaseUrl = new URL(process.env.DATABASE_URL);
assert(["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname), "Use only a loopback database");
assert(process.env.JWT_SECRET?.length >= 32, "Supply a synthetic JWT_SECRET");
assert(process.env.DATABASE_SSL_CA_PEM || process.env.PGSSLROOTCERT, "Supply the disposable database CA");
assert.notEqual(String(process.env.DATABASE_SSL).toLowerCase(), "false", "TLS must stay enabled");

const originalConsole = { log: console.log, warn: console.warn, error: console.error };
const requestContext = new AsyncLocalStorage();
const diagnosticErrors = [];
// The actual route logs driver objects, which can contain bound values. Retain
// error classes/codes without printing SQL, account strings, hashes, or tokens.
function retainSafeDiagnostic(...values) {
  const error = values.find(value => value instanceof Error);
  diagnosticErrors.push({ name: error?.name || "RouteDiagnostic", code: error?.code || error?.cause?.code || null });
}
console.log = retainSafeDiagnostic;
console.warn = retainSafeDiagnostic;
console.error = retainSafeDiagnostic;

const requireRepo = createRequire(resolve(repo, "package.json"));
const express = requireRepo("express");
const cookieParser = requireRepo("cookie-parser");
const pg = requireRepo("pg");
const jwt = requireRepo("jsonwebtoken");
const importRepo = path => import(pathToFileURL(resolve(repo, path)).href);
const { pool } = await importRepo("server/db/client.mjs");
const { getPostgresConnectionString, getPostgresSslConfig } = await importRepo("server/db/sslConfig.mjs");
const { csrfProtection } = await importRepo("server/security/csrf.mjs");
const originalSign = jwt.sign;
const contexts = new Map();
const results = [];
const runId = randomUUID().replaceAll("-", "").slice(0, 12);
const emailFor = tag => `mmhb-atomic-${runId}-${tag}@example.invalid`;
const syntheticPassword = `Fixture-only-${randomUUID()}`;
const lockKey = 614773201;
let origin;
let server;
let observer;
let observerPid;
let triggerSetup = false;
let sequence = 0;

function deferred() {
  let resolvePromise;
  const promise = new Promise(resolveValue => { resolvePromise = resolveValue; });
  return { promise, resolve: resolvePromise };
}

async function within(promise, milliseconds = 12000) {
  let timeout;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("QualificationTimeout")), milliseconds); }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function sqlKind(input) {
  const text = typeof input === "string" ? input : input?.text || "";
  if (/^\s*begin\b/i.test(text)) return "BEGIN";
  if (/^\s*commit\b/i.test(text)) return "COMMIT";
  if (/^\s*rollback\b/i.test(text)) return "ROLLBACK";
  if (/insert\s+into\s+(?:"?public"?\.)?"?users"?\b/i.test(text)) return "USER_INSERT";
  if (/insert\s+into\s+(?:"?public"?\.)?"?refresh_tokens"?\b/i.test(text)) return "REFRESH_INSERT";
  return "OTHER";
}

pool.on("connect", client => {
  const originalQuery = client.query;
  client.query = function tracedQuery(...queryArgs) {
    const context = requestContext.getStore();
    const kind = sqlKind(queryArgs[0]);
    if (!context) return originalQuery.apply(this, queryArgs);
    context.events.push({ kind, phase: "submitted", backend_pid: client.processID });
    if (kind === "USER_INSERT") context.userInsertSubmitted.resolve();
    if (kind === "REFRESH_INSERT") context.refreshInsertSubmitted.resolve();

    const completed = (error, result) => {
      context.events.push({ kind, phase: error ? "rejected" : "acknowledged", code: error?.code || null });
      if (error) context.driverErrorCodes.push(error.code || "DRIVER_ERROR");
      if (kind === "COMMIT" && !error) {
        context.actualCommitAcknowledged = true;
        if (context.injectCommitAckRejection) {
          const injected = new Error("InjectedCommitAcknowledgmentLoss");
          injected.code = "MMHB_COMMIT_ACK_UNKNOWN";
          context.commitAcknowledgmentRejected = true;
          throw injected;
        }
        context.commitDeliveredToCaller = true;
      }
      if (error) throw error;
      return result;
    };
    const callbackIndex = queryArgs.length - 1;
    if (typeof queryArgs[callbackIndex] === "function") {
      const callback = queryArgs[callbackIndex];
      queryArgs[callbackIndex] = (error, result) => {
        let completedResult;
        try { completedResult = completed(error, result); }
        catch (caught) { callback(caught); return; }
        callback(null, completedResult);
      };
      return originalQuery.apply(this, queryArgs);
    }
    const pending = originalQuery.apply(this, queryArgs);
    return pending.then(result => completed(null, result), error => completed(error));
  };
});

jwt.sign = function qualificationSigningFault(...signArgs) {
  if (requestContext.getStore()?.injectSigningFailure) {
    const injected = new Error("InjectedSigningFailure");
    injected.name = "InjectedSigningError";
    throw injected;
  }
  return originalSign.apply(this, signArgs);
};

function newContext(name, options = {}) {
  const id = `q${++sequence}`;
  const context = {
    id, name, events: [], cookieEvents: [], driverErrorCodes: [],
    actualCommitAcknowledged: false, commitDeliveredToCaller: false,
    userInsertSubmitted: deferred(), refreshInsertSubmitted: deferred(), ...options,
  };
  contexts.set(id, context);
  return context;
}

async function call(path, { body, cookie, token, context = newContext(path), originHeader = origin, target = origin } = {}) {
  const headers = { Origin: originHeader, "Sec-Fetch-Site": "same-origin", "X-Qualification-Case": context.id };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${target}/api/auth${path}`, {
    method: path === "/me" ? "GET" : "POST", headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  const setCookies = response.headers.getSetCookie();
  const refresh = setCookies.find(value => /^refresh_token=/.test(value));
  return { status: response.status, data, refresh, cookie: refresh?.split(";", 1)[0], context };
}

function register(tag, context = newContext(`register-${tag}`), email = emailFor(tag)) {
  return call("/register", { body: { email, password: syntheticPassword }, context });
}

function credentialAbsent(response) {
  assert(!response.data.token && !response.data.refreshToken, "Failure response exposed a credential");
  assert(!response.refresh, "Failure response set a refresh cookie");
}

function sessionValid(response) {
  assert.equal(response.status, 200, "Expected a successful session response");
  assert.equal(response.data.ok, true, "Expected explicit session success");
  assert(response.data.token && response.data.user?.id, "Missing session identity");
  assert(/^refresh_token=[^;]+;/.test(response.refresh || ""), "Missing refresh credential cookie");
  assert(response.refresh.includes("HttpOnly") && response.refresh.includes("SameSite=Lax"), "Test-mode cookie attributes changed");
  const decoded = jwt.verify(response.data.token, process.env.JWT_SECRET);
  assert.equal(decoded.id, response.data.user.id, "Signed access identity changed");
  if (mode === "candidate") {
    assert(response.context.cookieEvents.length > 0, "Missing recorded cookie event");
    assert(response.context.cookieEvents.every(event => event.afterCommitAcknowledgment), "Cookie preceded the transaction acknowledgment");
    assert(!response.context.successBeforeCommit, "Success response preceded the transaction acknowledgment");
    const backends = new Set(response.context.events.filter(event => ["BEGIN", "USER_INSERT", "REFRESH_INSERT", "COMMIT"].includes(event.kind) && event.backend_pid).map(event => event.backend_pid));
    assert.equal(backends.size, 1, "Transaction used multiple application connections");
    assert(!backends.has(observerPid), "Observer reused the application connection");
  }
}

async function counts(tag) {
  const response = await observer.query(`
    SELECT
      (SELECT count(*)::int FROM users WHERE email = $1) AS users,
      (SELECT count(*)::int FROM refresh_tokens r JOIN users u ON u.id = r.user_id WHERE u.email = $1) AS refresh,
      (SELECT count(*)::int FROM refresh_tokens) AS total_refresh
  `, [emailFor(tag)]);
  return response.rows[0];
}

async function setFault(tag, kind, forcedId = null) {
  await observer.query("INSERT INTO mmhb_qualification.faults(email, kind, forced_id) VALUES ($1,$2,$3) ON CONFLICT(email) DO UPDATE SET kind=EXCLUDED.kind, forced_id=EXCLUDED.forced_id", [emailFor(tag), kind, forcedId]);
}

async function runCase(name, operation) {
  const result = { name, status: "RUNNING", observations: {} };
  results.push(result);
  try {
    await operation(result.observations);
    result.status = result.observations.not_applicable ? "NOT_APPLICABLE" : "PASS";
  } catch (error) {
    result.status = "FAIL";
    result.error_name = error.name || "Error";
    result.assertion = error instanceof assert.AssertionError ? error.message.split("\n")[0] : "Qualification operation failed";
  }
}

async function createFaultTriggers() {
  await observer.query(`
    CREATE SCHEMA mmhb_qualification;
    CREATE TABLE mmhb_qualification.faults(email text PRIMARY KEY, kind text NOT NULL, forced_id uuid);
    CREATE FUNCTION mmhb_qualification.before_refresh() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE fault_kind text; fixed_id uuid;
    BEGIN
      SELECT f.kind, f.forced_id INTO fault_kind, fixed_id
      FROM mmhb_qualification.faults f JOIN public.users u ON u.email=f.email
      WHERE u.id=NEW.user_id;
      IF fault_kind='precommit_fail' THEN
        PERFORM pg_advisory_xact_lock(${lockKey});
        RAISE EXCEPTION 'MMHB controlled refresh failure' USING ERRCODE='P0001';
      END IF;
      IF fault_kind='non_email_unique' THEN NEW.id := fixed_id; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER mmhb_qualification_refresh BEFORE INSERT ON public.refresh_tokens
      FOR EACH ROW EXECUTE FUNCTION mmhb_qualification.before_refresh();
    CREATE FUNCTION mmhb_qualification.deferred_refresh() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS(SELECT 1 FROM mmhb_qualification.faults f JOIN public.users u ON u.email=f.email WHERE u.id=NEW.user_id AND f.kind='deferred_fail') THEN
        RAISE EXCEPTION 'MMHB controlled deferred commit failure' USING ERRCODE='P0001';
      END IF;
      RETURN NEW;
    END $$;
    CREATE CONSTRAINT TRIGGER mmhb_qualification_deferred AFTER INSERT ON public.refresh_tokens
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION mmhb_qualification.deferred_refresh();
    CREATE FUNCTION mmhb_qualification.before_user() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS(SELECT 1 FROM mmhb_qualification.faults WHERE email=NEW.email AND kind='concurrent') THEN
        PERFORM pg_advisory_xact_lock(${lockKey + 1});
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER mmhb_qualification_user BEFORE INSERT ON public.users
      FOR EACH ROW EXECUTE FUNCTION mmhb_qualification.before_user();
  `);
  triggerSetup = true;
}

async function droppedAcknowledgment(tag) {
  const receivedUpstream = deferred();
  let upstreamObservations;
  const proxy = createServer((incoming, outgoing) => {
    const upstream = httpRequest(`${origin}${incoming.url}`, {
      method: incoming.method, headers: { ...incoming.headers, host: new URL(origin).host },
    }, response => {
      response.resume();
      response.once("end", async () => {
        try {
          const durable = await counts(tag);
          upstreamObservations = { upstream_status: response.statusCode, upstream_cookie_present: Boolean(response.headers["set-cookie"]?.some(value => value.startsWith("refresh_token="))), durable };
          outgoing.socket.destroy();
          receivedUpstream.resolve();
        } catch (error) { outgoing.destroy(error); receivedUpstream.resolve(); }
      });
    });
    upstream.once("error", error => { outgoing.destroy(error); receivedUpstream.resolve(); });
    incoming.pipe(upstream);
  });
  await new Promise(resolveListen => proxy.listen(0, "127.0.0.1", resolveListen));
  const target = `http://127.0.0.1:${proxy.address().port}`;
  let clientErrorName = null;
  try {
    await call("/register", { body: { email: emailFor(tag), password: syntheticPassword }, target });
  } catch (error) { clientErrorName = error.name; }
  await within(receivedUpstream.promise);
  await new Promise(resolveClose => proxy.close(resolveClose));
  assert(clientErrorName, "Client unexpectedly received the dropped acknowledgment");
  assert(upstreamObservations, "Proxy did not observe the upstream response");
  return { ...upstreamObservations, client_error_name: clientErrorName };
}

let fatalError = null;
try {
  observer = new pg.Client({ connectionString: getPostgresConnectionString(process.env.DATABASE_URL), ssl: getPostgresSslConfig() });
  await observer.connect();
  const serverState = (await observer.query("SELECT pg_backend_pid() AS pid, current_setting('server_version_num')::int AS version, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls")).rows[0];
  assert(serverState.version >= 160000 && serverState.version < 170000, "Use PostgreSQL 16 for this receipt");
  assert.equal(serverState.tls, true, "Independent observer must use verified TLS");
  observerPid = serverState.pid;
  const { default: authRouter } = await importRepo("server/routes/auth.mjs");
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    const context = contexts.get(req.headers["x-qualification-case"]);
    assert(context, "Every qualification request needs a fixture context");
    const originalCookie = res.cookie;
    const originalJson = res.json;
    res.cookie = function observedCookie(name, value, options) {
      if (name === "refresh_token" && value) context.cookieEvents.push({ afterCommitAcknowledgment: context.commitDeliveredToCaller });
      return originalCookie.call(this, name, value, options);
    };
    res.json = function observedJson(body) {
      if (body?.ok && body.token && !context.commitDeliveredToCaller) context.successBeforeCommit = true;
      return originalJson.call(this, body);
    };
    requestContext.run(context, next);
  });
  app.use(csrfProtection);
  app.use("/api/auth", authRouter);
  server = await new Promise(resolveListen => {
    const listening = app.listen(0, "127.0.0.1", () => resolveListen(listening));
  });
  origin = `http://127.0.0.1:${server.address().port}`;

  let initialSession;
  await runCase("registration_success_and_commit_before_cookie", async observations => {
    initialSession = await register("success");
    observations.status = initialSession.status;
    sessionValid(initialSession);
    const durable = await counts("success");
    observations.durable = durable;
    observations.commit_before_cookie = initialSession.context.cookieEvents.every(event => event.afterCommitAcknowledgment);
    assert.equal(durable.users, 1, "Success must persist one user");
    assert.equal(durable.refresh, 1, "Success must persist one initial refresh row");
  });
  assert(initialSession?.data?.user?.id, "Bootstrap registration must succeed before fault setup");
  await createFaultTriggers();

  await runCase("validation_origin_and_protected_route_negatives", async observations => {
    const missing = await call("/register", { body: { email: emailFor("negative") } });
    const crossOrigin = await call("/register", { body: { email: emailFor("negative"), password: syntheticPassword }, originHeader: "https://wrong-origin.example.invalid" });
    const anonymous = await call("/me");
    const forged = await call("/me", { token: "fixture-invalid-bearer" });
    const noRefresh = await call("/refresh");
    observations.statuses = [missing.status, crossOrigin.status, anonymous.status, forged.status, noRefresh.status];
    assert.deepEqual(observations.statuses, [400, 403, 401, 401, 401]);
    for (const response of [missing, crossOrigin, anonymous, forged, noRefresh]) credentialAbsent(response);
    assert.equal((await counts("negative")).users, 0, "Negative request created an account");
  });

  await runCase("refresh_insert_failure_and_independent_precommit_visibility", async observations => {
    await setFault("refreshfail", "precommit_fail");
    await observer.query("SELECT pg_advisory_lock($1)", [lockKey]);
    const context = newContext("refresh-failure");
    let pending;
    try {
      pending = register("refreshfail", context);
      await within(context.refreshInsertSubmitted.promise);
      observations.before_release = await counts("refreshfail");
      assert.equal(observations.before_release.users, mode === "baseline" ? 1 : 0, "Independent visibility does not match transaction boundary");
    } finally { await observer.query("SELECT pg_advisory_unlock($1)", [lockKey]); }
    const response = await pending;
    observations.status = response.status;
    observations.after_failure = await counts("refreshfail");
    observations.driver_error_codes = context.driverErrorCodes;
    assert.equal(response.status, 500, "Controlled refresh failure should fail the request");
    credentialAbsent(response);
    assert.equal(observations.after_failure.users, mode === "baseline" ? 1 : 0, "Wrong durable user count after refresh failure");
    assert.equal(observations.after_failure.refresh, 0, "Failed refresh insert persisted a credential");
    assert(context.driverErrorCodes.includes("P0001"), "Native trigger failure was not reached");
    observations.baseline_orphan_reproduced = mode === "baseline";
  });

  await runCase("token_signing_failure_rolls_back_registration", async observations => {
    const response = await register("signfail", newContext("sign-failure", { injectSigningFailure: true }));
    observations.status = response.status;
    observations.durable = await counts("signfail");
    assert.equal(response.status, 500);
    credentialAbsent(response);
    assert.equal(observations.durable.users, mode === "baseline" ? 1 : 0, "Wrong durable user count after signing failure");
    assert.equal(observations.durable.refresh, 0);
    observations.baseline_orphan_reproduced = mode === "baseline";
  });

  await runCase("deferred_native_constraint_failure_at_commit", async observations => {
    await setFault("deferred", "deferred_fail");
    const context = newContext("deferred-failure");
    const response = await register("deferred", context);
    observations.status = response.status;
    observations.durable = await counts("deferred");
    observations.refresh_insert_acknowledged = context.events.some(event => event.kind === "REFRESH_INSERT" && event.phase === "acknowledged");
    observations.commit_submitted = context.events.some(event => event.kind === "COMMIT" && event.phase === "submitted");
    assert.equal(response.status, 500);
    credentialAbsent(response);
    assert.equal(observations.durable.users, mode === "baseline" ? 1 : 0);
    assert.equal(observations.durable.refresh, 0);
    assert(context.driverErrorCodes.includes("P0001"));
    if (mode === "candidate") assert(observations.refresh_insert_acknowledged && observations.commit_submitted, "Deferred failure occurred before the COMMIT boundary");
  });

  await runCase("non_email_unique_violation_keeps_server_error_meaning", async observations => {
    const forcedId = randomUUID();
    await observer.query("INSERT INTO refresh_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,now()+interval '1 day')", [forcedId, initialSession.data.user.id, sha256(randomUUID())]);
    try {
      await setFault("unique", "non_email_unique", forcedId);
      const context = newContext("non-email-unique");
      const response = await register("unique", context);
      observations.status = response.status;
      observations.durable = await counts("unique");
      observations.driver_error_codes = context.driverErrorCodes;
      credentialAbsent(response);
      assert.equal(observations.durable.users, mode === "baseline" ? 1 : 0);
      assert.equal(observations.durable.refresh, 0);
      assert(context.driverErrorCodes.includes("23505"), "Actual refresh primary-key violation was not reached");
      assert.equal(response.status, 500, "A refresh-table uniqueness failure must not be reported as an email conflict");
    } finally { await observer.query("DELETE FROM refresh_tokens WHERE id=$1", [forcedId]); }
  });

  await runCase("concurrent_same_normalized_email_one_complete_winner", async observations => {
    await setFault("concurrent", "concurrent");
    await observer.query("SELECT pg_advisory_lock($1)", [lockKey + 1]);
    const firstContext = newContext("concurrent-first");
    const secondContext = newContext("concurrent-second");
    let pending;
    try {
      pending = Promise.all([register("concurrent", firstContext), register("concurrent", secondContext, `  ${emailFor("concurrent").toUpperCase()}  `)]);
      await within(Promise.all([firstContext.userInsertSubmitted.promise, secondContext.userInsertSubmitted.promise]));
      observations.both_reached_insert_before_release = true;
      observations.before_release = await counts("concurrent");
    } finally { await observer.query("SELECT pg_advisory_unlock($1)", [lockKey + 1]); }
    const responses = await pending;
    observations.statuses = responses.map(response => response.status).sort((a, b) => a - b);
    observations.durable = await counts("concurrent");
    assert.deepEqual(observations.statuses, mode === "baseline" ? [200, 500] : [200, 409], "Concurrent conflict response changed");
    assert.equal(observations.durable.users, 1);
    assert.equal(observations.durable.refresh, 1);
    sessionValid(responses.find(response => response.status === 200));
    credentialAbsent(responses.find(response => response.status !== 200));
  });

  await runCase("lost_http_acknowledgment_keeps_complete_registration_and_safe_retry", async observations => {
    Object.assign(observations, await droppedAcknowledgment("httpdrop"));
    assert.equal(observations.upstream_status, 200);
    assert(observations.upstream_cookie_present);
    assert.equal(observations.durable.users, 1);
    assert.equal(observations.durable.refresh, 1);
    const retry = await register("httpdrop");
    assert.equal(retry.status, 409);
    credentialAbsent(retry);
    const login = await call("/login", { body: { email: emailFor("httpdrop"), password: syntheticPassword } });
    sessionValid(login);
    observations.retry_status = retry.status;
    observations.login_status = login.status;
    observations.after_login = await counts("httpdrop");
    assert.equal(observations.after_login.users, 1);
    assert.equal(observations.after_login.refresh, 2);
  });

  await runCase("commit_api_acknowledgment_rejection_has_explicit_unknown_outcome", async observations => {
    if (mode === "baseline") {
      observations.not_applicable = true;
      observations.reason = "Baseline registration has no explicit COMMIT API boundary";
      return;
    }
    const context = newContext("commit-ack-loss", { injectCommitAckRejection: true });
    const response = await register("commitunknown", context);
    observations.status = response.status;
    observations.actual_commit_acknowledged = context.actualCommitAcknowledged;
    observations.acknowledgment_delivered_to_route = context.commitDeliveredToCaller;
    observations.route_outcome = "UNKNOWN";
    observations.observer_outcome = "COMMITTED";
    observations.durable = await counts("commitunknown");
    assert.equal(response.status, 500);
    credentialAbsent(response);
    assert(context.actualCommitAcknowledged && context.commitAcknowledgmentRejected && !context.commitDeliveredToCaller);
    assert.equal(observations.durable.users, 1);
    assert.equal(observations.durable.refresh, 1);
    const retry = await register("commitunknown");
    assert.equal(retry.status, 409);
    credentialAbsent(retry);
    const login = await call("/login", { body: { email: emailFor("commitunknown"), password: syntheticPassword } });
    sessionValid(login);
    observations.retry_status = retry.status;
    observations.login_status = login.status;
    observations.after_login = await counts("commitunknown");
    assert.equal(observations.after_login.users, 1);
    assert.equal(observations.after_login.refresh, 2);
  });

  await runCase("login_default_helper_rotation_logout_and_unrelated_session", async observations => {
    const first = await call("/login", { body: { email: emailFor("success"), password: syntheticPassword } });
    const unrelated = await call("/login", { body: { email: emailFor("success"), password: syntheticPassword } });
    sessionValid(first);
    sessionValid(unrelated);
    const profile = await call("/me", { token: first.data.token });
    assert.equal(profile.status, 200);
    assert.equal(profile.data.user.id, first.data.user.id);
    const rotated = await call("/refresh", { cookie: first.cookie });
    sessionValid(rotated);
    assert.notEqual(rotated.cookie, first.cookie, "Rotation reused the predecessor");
    const predecessorReplay = await call("/refresh", { cookie: first.cookie });
    assert.equal(predecessorReplay.status, 409);
    credentialAbsent(predecessorReplay);
    const wrongOrigin = await call("/logout", { cookie: rotated.cookie, originHeader: "https://wrong-origin.example.invalid" });
    assert.equal(wrongOrigin.status, 403);
    credentialAbsent(wrongOrigin);
    const logout = await call("/logout", { cookie: rotated.cookie });
    assert.equal(logout.status, 200);
    assert.equal(logout.data.ok, true);
    const revoked = await call("/refresh", { cookie: rotated.cookie });
    assert.equal(revoked.status, 409);
    credentialAbsent(revoked);
    const independent = await call("/refresh", { cookie: unrelated.cookie });
    sessionValid(independent);
    observations.statuses = { profile: profile.status, predecessor_replay: predecessorReplay.status, wrong_origin_logout: wrongOrigin.status, logout: logout.status, revoked_successor_refresh: revoked.status, unrelated_refresh: independent.status };
    observations.durable = await counts("success");
    observations.race_scope = "Sequential rotation, logout of the successor, and a distinct session; family race qualification remains separate";
    assert.equal(observations.durable.users, 1);
    assert.equal(observations.durable.refresh, 2);
  });
} catch (error) {
  fatalError = { name: error.name || "Error", assertion: error instanceof assert.AssertionError ? error.message.split("\n")[0] : "Qualification setup or cleanup failed" };
} finally {
  jwt.sign = originalSign;
  if (observer && triggerSetup) {
    try {
      await observer.query("SELECT pg_advisory_unlock_all()");
      await observer.query("DROP TRIGGER IF EXISTS mmhb_qualification_refresh ON public.refresh_tokens; DROP TRIGGER IF EXISTS mmhb_qualification_deferred ON public.refresh_tokens; DROP TRIGGER IF EXISTS mmhb_qualification_user ON public.users; DROP SCHEMA mmhb_qualification CASCADE");
    } catch (error) { fatalError ||= { name: error.name || "CleanupError", assertion: "Disposable fault cleanup failed" }; }
  }
  if (server) await new Promise(resolveClose => server.close(resolveClose));
  await pool.end();
  if (observer) await observer.end();
  Object.assign(console, originalConsole);
}

const receipt = {
  schema: "MMHB_ATOMIC_REGISTRATION_NATIVE_PG_V1", mode, label, run_id: runId,
  node: process.version, source: identities, script_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
  scope: "Actual Express auth route, CSRF and rate middleware, actual Drizzle/pg client, verified TLS PostgreSQL 16 and independent native observer. Synthetic accounts only. Trigger and jwt.sign/COMMIT-ack injection are labeled fixtures. Browser cookie enforcement, OIDC, MFA consumption, database restart and production acceptance are separate.",
  tests: results, passed: results.filter(result => result.status === "PASS").length,
  failed: results.filter(result => result.status === "FAIL").length,
  not_applicable: results.filter(result => result.status === "NOT_APPLICABLE").length,
  safe_diagnostics: diagnosticErrors, fatal_error: fatalError,
  durability_lookup: { email_pattern: "mmhb-atomic-RUN_ID-TAG@example.invalid", tags: ["success", "refreshfail", "signfail", "deferred", "unique", "concurrent", "httpdrop", ...(mode === "candidate" ? ["commitunknown"] : [])], note: "Use run_id and tags to query expected counts after a root-controlled database restart. Restart has not been performed by this script." },
};
if (receiptPath) writeFileSync(resolve(receiptPath), `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
console.log(JSON.stringify(receipt, null, 2));
if (receipt.failed || fatalError) process.exitCode = 1;
