// Actual-source regression tests in a controlled VM. The unchanged helper and
// provider callback bodies are extracted from AuthContext.jsx; React rendering,
// storage events, QueryClient cancellation, a browser cookie jar, server-side
// authentication/revocation, administrator provenance, and a DB are NOT tested.
// B establishment is modeled explicitly with synthetic credentials/generation.
// Late Set-Cookie ordering and stale UI error/toast behavior remain browser gates.
// Run: node --test scripts/security/test-auth-response-fences.mjs
// Optional negative control: AUTH_RESPONSE_FENCES_SOURCE=/absolute/baseline.jsx
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const sourcePath = process.env.AUTH_RESPONSE_FENCES_SOURCE || new URL("../../client/src/context/AuthContext.jsx", import.meta.url);
const source = await readFile(sourcePath, "utf8");
function extract(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `AuthContext extraction markers missing: ${start}`);
  return source.slice(first, last);
}
const helperSource = extract("const TOKEN_KEY", "export function AuthProvider");
const callbackSource = extract("  const logout = useCallback", "  useEffect(() => {\n    setIsLoading(false)");
const USER_A = { id: "synthetic-A", email: "synthetic-a@example.invalid", role: "user" };
const USER_B = { id: "synthetic-B", email: "synthetic-b@example.invalid", role: "user" };
function token(id, extra = {}) {
  return `fixture.${Buffer.from(JSON.stringify({ id, exp: 4_102_444_800, role: "user", ...extra })).toString("base64url")}.unsigned`;
}
const TOKEN_A = token(USER_A.id);
const EXPIRED_A = token(USER_A.id, { exp: 1 });
const ROTATED_A = token(USER_A.id, { fixtureRotation: 1 });
const TOKEN_B = token(USER_B.id);
const recoveredA = { token: ROTATED_A, user: USER_A };

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
function jsonResponse(status, data = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function step(url, response) { return { url, response, called: deferred() }; }
function heldHeaders(url) {
  const delivery = deferred();
  const instruction = step(url, delivery.promise);
  return { instruction, deliver: (status, data) => delivery.resolve(jsonResponse(status, data)), reject: delivery.reject };
}
function heldBody(url, data, { malformed = false } = {}) {
  const delivery = deferred();
  const started = deferred();
  const bodyEvents = [];
  const response = malformed
    ? new Response("synthetic invalid JSON", { status: 200 })
    : jsonResponse(200, data);
  const originalJson = response.json.bind(response);
  response.json = async () => {
    bodyEvents.push("started");
    started.resolve();
    await delivery.promise;
    try {
      const parsed = await originalJson();
      bodyEvents.push("completed");
      return parsed;
    } catch (error) { bodyEvents.push("rejected"); throw error; }
  };
  return { instruction: step(url, response), started: started.promise, release: delivery.resolve, bodyEvents };
}
async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Controlled auth probe did not settle within 1000ms")), 1_000); }),
    ]);
  } finally { clearTimeout(timer); }
}
const observe = promise => promise.then(value => ({ value }), error => ({ error }));

function harness(steps, { initialToken = TOKEN_A, initialUser = USER_A } = {}) {
  let generation = 1;
  const storage = new Map();
  if (initialToken) storage.set("mmhb_token", initialToken);
  if (initialUser) storage.set("mmhb_user", JSON.stringify(initialUser));
  const tabStorage = new Map([["adminSessionToken", "synthetic-original-admin-field"], ["adminVerified", "synthetic-marker"]]);
  const state = { token: initialToken, localUser: initialUser, authQuery: initialUser, privateQueries: { marker: "synthetic A cached query" } };
  const refreshTimerRef = { current: "synthetic-A-timer" };
  const window = { location: { href: "unchanged" } };
  const requests = [];
  const effects = [];
  const queue = [...steps];
  const queryClient = { setQueryData(key, value) { effects.push({ type: "query-data", key, value }); state.authQuery = value; } };
  const sandbox = {
    atob, Date, window, sessionStorage: {
      getItem: key => tabStorage.get(key) ?? null,
      removeItem(key) { effects.push({ type: "session-remove", key }); tabStorage.delete(key); },
    },
    useCallback: fn => fn, queryClient, replitUser: initialUser, refreshTimerRef,
    sessionGeneration: () => generation,
    readSessionItem: key => storage.get(key) ?? null,
    writeSessionItem(key, value) { effects.push({ type: "write", key, value }); storage.set(key, value); },
    removeSessionItem(key) { effects.push({ type: "remove", key }); storage.delete(key); },
    setToken(value) { effects.push({ type: "token", value }); state.token = value; },
    setLocalUser(value) { effects.push({ type: "user", value }); state.localUser = value; },
    // This advancement is essential: logout must bind AFTER its initial clear.
    clearPrivateQueries() { generation++; effects.push({ type: "private-clear" }); state.privateQueries = {}; state.authQuery = null; },
    clearInterval: id => effects.push({ type: "interval-clear", id }),
    fetch(url, init) {
      const instruction = queue.shift();
      const request = { url, ...init, headers: { ...init?.headers } };
      requests.push(request);
      if (!instruction) return Promise.reject(new Error(`Unexpected synthetic auth request: ${url}`));
      assert.equal(url, instruction.url);
      instruction.called.resolve(request);
      return Promise.resolve(instruction.response);
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(`${helperSource}\n${callbackSource}\nglobalThis.actions = { fetchReplitUser, recoverLocalSession, logout, refreshToken };`, sandbox, { filename: "AuthContext-extracted-source.js" });
  const credentials = () => structuredClone({ storage: [...storage], tabStorage: [...tabStorage], token: state.token, user: state.localUser, timer: refreshTimerRef.current });
  const snapshot = () => structuredClone({ credentials: credentials(), state, generation, effects, href: window.location.href });
  function establishB() {
    generation++;
    storage.set("mmhb_token", TOKEN_B);
    storage.set("mmhb_user", JSON.stringify(USER_B));
    // Include unrelated B working text to detect accidental credential clearing.
    storage.set("synthetic-B-owner-draft", "B exact working text\t\n\n");
    state.token = TOKEN_B;
    state.localUser = USER_B;
    state.authQuery = USER_B;
    state.privateQueries = { marker: "synthetic B cached query" };
    refreshTimerRef.current = "synthetic-B-timer";
  }
  return { ...sandbox.actions, storage, tabStorage, state, requests, effects, refreshTimerRef, window, establishB, snapshot, credentials, generation: () => generation };
}

for (const status of [404, 401, 503]) {
  test(`obsolete A /me ${status} preserves B and cannot start recovery`, async () => {
    const late = heldHeaders("/api/auth/me");
    const h = harness([late.instruction, step("/api/auth/refresh", jsonResponse(401))]);
    const pending = observe(h.fetchReplitUser());
    await bounded(late.instruction.called.promise);
    h.establishB(); const before = h.snapshot();
    late.deliver(status);
    const result = await bounded(pending);
    assert.equal(result.error, undefined);
    assert.equal(result.value, null);
    assert.equal(h.requests.length, 1);
    assert.deepEqual(h.snapshot(), before);
  });
}

for (const entry of ["expired", "me-denied"]) {
  for (const status of [401, 200, 503]) {
    test(`obsolete A ${entry} recovery ${status} cannot remove or replace B`, async () => {
      const late = heldHeaders("/api/auth/refresh");
      const steps = entry === "expired" ? [late.instruction] : [step("/api/auth/me", jsonResponse(401)), late.instruction];
      const h = harness(steps, { initialToken: entry === "expired" ? EXPIRED_A : TOKEN_A });
      const pending = observe(h.fetchReplitUser());
      await bounded(late.instruction.called.promise);
      h.establishB(); const before = h.snapshot();
      late.deliver(status, recoveredA);
      const result = await bounded(pending);
      assert.equal(result.error, undefined);
      assert.equal(result.value, null);
      assert.deepEqual(h.snapshot(), before);
      assert.equal(h.requests.length, entry === "expired" ? 1 : 2);
    });
  }
  for (const malformed of [false, true]) {
    test(`A ${entry} recovery body ${malformed ? "parse failure" : "success"} delivered after B is ignored`, async () => {
      const late = heldBody("/api/auth/refresh", recoveredA, { malformed });
      const steps = entry === "expired" ? [late.instruction] : [step("/api/auth/me", jsonResponse(401)), late.instruction];
      const h = harness(steps, { initialToken: entry === "expired" ? EXPIRED_A : TOKEN_A });
      const pending = observe(h.fetchReplitUser());
      await bounded(late.started);
      h.establishB(); const before = h.snapshot();
      late.release();
      const result = await bounded(pending);
      assert.deepEqual(late.bodyEvents, ["started", malformed ? "rejected" : "completed"]);
      assert.equal(result.error, undefined);
      assert.equal(result.value, null);
      assert.deepEqual(h.snapshot(), before);
    });
  }
  for (const status of [401, 200]) {
    test(`current ${entry} recovery ${status} keeps its normal credential behavior`, async () => {
      const steps = entry === "expired"
        ? [step("/api/auth/refresh", jsonResponse(status, recoveredA))]
        : [step("/api/auth/me", jsonResponse(401)), step("/api/auth/refresh", jsonResponse(status, recoveredA))];
      const h = harness(steps, { initialToken: entry === "expired" ? EXPIRED_A : TOKEN_A });
      const result = await h.fetchReplitUser();
      assert.equal(h.generation(), 1);
      if (status === 401) {
        assert.equal(result, null);
        assert.equal(h.storage.has("mmhb_token"), false);
        assert.equal(h.storage.has("mmhb_user"), false);
      } else {
        assert.deepEqual(structuredClone(result), USER_A);
        assert.equal(h.storage.get("mmhb_token"), ROTATED_A);
        assert.equal(h.storage.get("mmhb_user"), JSON.stringify(USER_A));
      }
      assert.equal(h.effects.some(effect => effect.type === "private-clear"), false);
    });
  }
}

test("current recovery still rejects an incomplete or mismatched session receipt", async () => {
  const h = harness([step("/api/auth/refresh", jsonResponse(200, { token: ROTATED_A, user: USER_B }))], { initialToken: EXPIRED_A });
  const before = h.credentials();
  await assert.rejects(h.fetchReplitUser(), /Invalid session recovery response/);
  assert.deepEqual(h.credentials(), before);
});

test("current /me404 still clears the current credentials", async () => {
  const h = harness([step("/api/auth/me", jsonResponse(404))]);
  assert.equal(await h.fetchReplitUser(), null);
  assert.equal(h.storage.has("mmhb_token"), false);
  assert.equal(h.storage.has("mmhb_user"), false);
});

test("obsolete federated /user error is ignored before it can become the new query error", async () => {
  const late = heldHeaders("/api/auth/user");
  const h = harness([late.instruction], { initialToken: null, initialUser: null });
  const pending = observe(h.fetchReplitUser());
  await bounded(late.instruction.called.promise);
  h.establishB(); const before = h.snapshot();
  late.deliver(503);
  assert.deepEqual(await bounded(pending), { value: null });
  assert.deepEqual(h.snapshot(), before);
});

for (const action of ["fetchReplitUser", "recoverLocalSession"]) {
  test(`obsolete ${action} transport failure is ignored, without changing B`, async () => {
    const late = heldHeaders(action === "fetchReplitUser" ? "/api/auth/me" : "/api/auth/refresh");
    const h = harness([late.instruction]);
    const pending = observe(h[action]());
    await bounded(late.instruction.called.promise);
    h.establishB(); const before = h.snapshot();
    late.reject(new Error("Synthetic obsolete A network error"));
    assert.deepEqual(await bounded(pending), { value: null });
    assert.deepEqual(h.snapshot(), before);
  });
}

for (const outcome of [200, 503, "network-error"]) {
  test(`obsolete A logout ${outcome} cannot clear B or reach a success caller`, async () => {
    const late = heldHeaders("/api/auth/logout");
    const h = harness([late.instruction]);
    let successCallerReached = false;
    const pending = observe((async () => {
      await h.logout();
      successCallerReached = true;
      h.window.location.href = "/synthetic-success-redirect";
    })());
    await bounded(late.instruction.called.promise);
    assert.equal(h.generation(), 2, "initial private clear must advance generation before binding logout");
    assert.equal(h.requests[0].headers.Authorization, `Bearer ${TOKEN_A}`);
    assert.equal(h.requests[0].headers["x-admin-session"], "synthetic-original-admin-field");
    h.establishB(); const before = h.snapshot();
    if (outcome === "network-error") late.reject(new Error("Synthetic obsolete A network error"));
    else late.deliver(outcome);
    const result = await bounded(pending);
    assert.equal(result.error?.code, "SESSION_CHANGED");
    assert.match(result.error.message, /account session changed/i);
    assert.equal(successCallerReached, false);
    assert.deepEqual(h.snapshot(), before);
    assert.equal(h.requests.length, 1);
  });
}

for (const outcome of [503, "network-error"]) {
  test(`failed current logout ${outcome} retains credentials and permits explicit retry`, async () => {
    const late = heldHeaders("/api/auth/logout");
    const h = harness([late.instruction, step("/api/auth/logout", jsonResponse(200))]);
    const before = h.credentials();
    const pending = observe(h.logout());
    await bounded(late.instruction.called.promise);
    if (outcome === "network-error") late.reject(new Error("Synthetic current network error"));
    else late.deliver(outcome);
    const result = await bounded(pending);
    assert.ok(result.error);
    assert.match(result.error.message, /sign-out could not be confirmed.*try again/i);
    assert.deepEqual(h.credentials(), before);
    assert.equal(h.generation(), 2);
    assert.equal(h.requests.length, 1, "failed logout cannot retry automatically");
    await h.logout();
    assert.equal(h.requests.length, 2);
    for (const request of h.requests) {
      assert.equal(request.headers.Authorization, `Bearer ${TOKEN_A}`);
      assert.equal(request.headers["x-admin-session"], "synthetic-original-admin-field");
      assert.equal(request.method, "POST");
      assert.equal(request.credentials, "include");
      assert.equal(request.keepalive, true);
    }
    assert.equal(h.storage.has("mmhb_token"), false);
    assert.equal(h.storage.has("mmhb_user"), false);
    assert.equal(h.tabStorage.has("adminSessionToken"), false);
    assert.equal(h.tabStorage.has("adminVerified"), false);
    assert.equal(h.state.token, null);
    assert.equal(h.state.localUser, null);
    assert.equal(h.state.authQuery, null);
    assert.equal(h.refreshTimerRef.current, null);
    assert.equal(h.window.location.href, "unchanged");
    assert.equal(h.generation(), 4);
  });
}

for (const status of [401, 200]) {
  test(`obsolete A refresh ${status} cannot revoke or replace B`, async () => {
    const late = heldHeaders("/api/auth/refresh");
    const h = harness([late.instruction, step("/api/auth/logout", jsonResponse(200))]);
    const pending = observe(h.refreshToken());
    await bounded(late.instruction.called.promise);
    h.establishB(); const before = h.snapshot();
    late.deliver(status, recoveredA);
    const result = await bounded(pending);
    assert.equal(result.error, undefined);
    assert.equal(h.requests.length, 1, "obsolete refresh401 must not logout B");
    assert.deepEqual(h.snapshot(), before);
  });
}

test("A refresh body delivered after B is consumed but cannot replace B", async () => {
  const late = heldBody("/api/auth/refresh", recoveredA);
  const h = harness([late.instruction]);
  const pending = observe(h.refreshToken());
  await bounded(late.started);
  h.establishB(); const before = h.snapshot();
  late.release();
  assert.equal((await bounded(pending)).error, undefined);
  assert.deepEqual(late.bodyEvents, ["started", "completed"]);
  assert.deepEqual(h.snapshot(), before);
});

test("current refresh401 logs out with original credentials and completes current cleanup", async () => {
  const h = harness([step("/api/auth/refresh", jsonResponse(401)), step("/api/auth/logout", jsonResponse(200))]);
  await h.refreshToken();
  assert.deepEqual(h.requests.map(request => request.url), ["/api/auth/refresh", "/api/auth/logout"]);
  assert.equal(h.requests[1].headers.Authorization, `Bearer ${TOKEN_A}`);
  assert.equal(h.storage.has("mmhb_token"), false);
  assert.equal(h.storage.has("mmhb_user"), false);
  assert.equal(h.state.token, null);
  assert.equal(h.state.localUser, null);
  assert.equal(h.generation(), 3);
});

test("current refresh200 rotates valid credentials without clearing the account generation", async () => {
  const h = harness([step("/api/auth/refresh", jsonResponse(200, recoveredA))]);
  await h.refreshToken();
  assert.equal(h.storage.get("mmhb_token"), ROTATED_A);
  assert.equal(h.storage.get("mmhb_user"), JSON.stringify(USER_A));
  assert.equal(h.state.token, ROTATED_A);
  assert.deepEqual(structuredClone(h.state.localUser), USER_A);
  assert.equal(h.generation(), 1);
  assert.equal(h.effects.some(effect => effect.type === "private-clear"), false);
});

test("current refresh409 preserves credentials and account state", async () => {
  const h = harness([step("/api/auth/refresh", jsonResponse(409))]);
  const before = h.snapshot();
  await h.refreshToken();
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.snapshot(), before);
});

test("administrator-shaped access credentials still skip ordinary refresh/recovery", async () => {
  const h = harness([], { initialToken: token(USER_A.id, { role: "admin" }) });
  const before = h.snapshot();
  await h.refreshToken();
  assert.equal(await h.recoverLocalSession(), null);
  assert.equal(h.requests.length, 0);
  assert.deepEqual(h.snapshot(), before);
});
