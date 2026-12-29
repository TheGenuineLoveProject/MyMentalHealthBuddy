// Actual AuthProvider/useAuth, QueryClientProvider and session/query modules in jsdom.
// Tokens and fetch results are synthetic. This is DOM/provider evidence, not
// real-browser, server identity, DB, administrator or cookie acceptance.
// Optional isolated dependencies: react@19.2.5, react-dom@19.2.5, jsdom@26.1.0,
// esbuild@0.28.0 and @tanstack/react-query@5.102.3 via MMHB_TEST_MODULE_ROOT.
// AUTH_RESPONSE_FENCES_SOURCE selects an unchanged baseline AuthContext.jsx.
// Run: node --test scripts/security/test-auth-provider-react.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test, after, afterEach, beforeEach } from "node:test";

const sourceRoot = fileURLToPath(new URL("../../", import.meta.url));
const requireDependency = createRequire(path.join(
  process.env.MMHB_TEST_MODULE_ROOT || sourceRoot, "package.json"));
const { JSDOM } = requireDependency("jsdom");
const esbuild = requireDependency("esbuild");
// TanStack computes its browser/server environment when first imported.
const importDom = new JSDOM('<!doctype html><div id="root"></div>', { url: "http://localhost/fixture" });
function installDom(instance) {
  globalThis.window = instance.window;
  globalThis.document = instance.window.document;
  globalThis.localStorage = instance.window.localStorage;
  globalThis.sessionStorage = instance.window.sessionStorage;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: instance.window.navigator });
}
installDom(importDom);
const React = requireDependency("react");
const { createRoot } = requireDependency("react-dom/client");
const { QueryClientProvider, useQuery } = requireDependency("@tanstack/react-query");
const { act, createElement: h } = React;
const generated = await mkdtemp(path.join(tmpdir(), "mmhb-auth-provider-react-"));
const authPath = path.join(sourceRoot, "client/src/context/AuthContext.jsx");
const sourceOverride = process.env.AUTH_RESPONSE_FENCES_SOURCE;
const bundlePath = path.join(generated, "actual-auth-provider.mjs");
await esbuild.build({
  stdin: {
    contents: [
      `export { AuthProvider, useAuth } from ${JSON.stringify(authPath)};`,
      `export { queryClient, clearPrivateQueries } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/queryClient.js"))};`,
      `export { sessionGeneration, readSessionItem, writeSessionItem, removeSessionItem } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/browserSession.js"))};`,
    ].join("\n"),
    resolveDir: sourceRoot, sourcefile: "mounted-auth-provider-fixture.mjs", loader: "js",
  },
  bundle: true, platform: "node", format: "esm", jsx: "automatic", outfile: bundlePath,
  define: { "import.meta.env.DEV": "false" },
  plugins: [{
    name: "shared-react-and-actual-auth-baseline",
    setup(build) {
      build.onResolve({ filter: /^(?:react(?:\/jsx-runtime)?|@tanstack\/react-query)$/ }, args => ({
        path: requireDependency.resolve(args.path), external: true,
      }));
      build.onLoad({ filter: /AuthContext\.jsx$/ }, async args => {
        if (args.path !== authPath || !sourceOverride) return null;
        return { contents: await readFile(path.resolve(sourceOverride), "utf8"), loader: "jsx", resolveDir: path.dirname(authPath) };
      });
    },
  }],
});
const actual = await import(pathToFileURL(bundlePath).href);
// Dispose detached, cancelled queries promptly so fixture-only GC timers cannot
// retain the Node process. Auth cancellation and response logic remain actual.
actual.queryClient.setDefaultOptions({
  ...actual.queryClient.getDefaultOptions(),
  queries: { ...actual.queryClient.getDefaultOptions().queries, gcTime: 0 },
});
after(async () => {
  importDom.window.close();
  await rm(generated, { recursive: true, force: true });
});

const USER_A = { id: "synthetic-A", email: "synthetic-a@example.invalid", role: "user" };
const USER_B = { id: "synthetic-B", email: "synthetic-b@example.invalid", role: "user" };
function token(owner) {
  return `fixture.${Buffer.from(JSON.stringify({ id: owner, exp: 4_102_444_800, role: "user" })).toString("base64url")}.unsigned`;
}
const TOKEN_A = token(USER_A.id), TOKEN_B = token(USER_B.id);
const privateKey = ["/synthetic-private-owner-data"];
const originalFetch = globalThis.fetch;
let dom, root, view;
beforeEach(() => {
  dom = new JSDOM('<!doctype html><div id="root"></div>', { url: "http://localhost/fixture" });
  installDom(dom);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  actual.clearPrivateQueries();
  actual.removeSessionItem("mmhb_token");
  actual.removeSessionItem("mmhb_user");
  root = createRoot(document.getElementById("root"));
  view = null;
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  actual.clearPrivateQueries();
  actual.removeSessionItem("mmhb_token");
  actual.removeSessionItem("mmhb_user");
  globalThis.fetch = originalFetch;
  dom.window.close();
});
const observe = promise => promise.then(value => ({ value }), error => ({ error }));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Synthetic auth provider probe did not settle within 1500ms")), 1500); }),
    ]);
  } finally { clearTimeout(timer); }
}
async function settle() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}
async function waitFor(predicate) {
  const deadline = Date.now() + 1500;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, "Synthetic auth provider state did not settle.");
    await settle();
  }
}
function response(status, data = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
function step(url, status, data) {
  return { url, response: response(status, data), called: deferred() };
}
function heldResponse(url) {
  const delivery = deferred();
  const instruction = { url, response: delivery.promise, called: deferred(), delivered: false };
  return {
    instruction,
    async deliver(status, data) {
      await act(async () => {
        instruction.delivered = true;
        delivery.resolve(response(status, data));
        await new Promise(resolve => setTimeout(resolve, 0));
      });
    },
  };
}
async function fixture(steps) {
  const requests = [], unexpected = [];
  const queue = [step("/api/auth/me", 200, { user: USER_A }), ...steps];
  const fetcher = (url, init = {}) => {
    const instruction = queue.shift();
    const request = { url, method: init.method || "GET", headers: { ...init.headers }, credentials: init.credentials, signal: init.signal };
    requests.push(request);
    if (!instruction || instruction.url !== url) {
      unexpected.push({ expected: instruction?.url, actual: url });
      return Promise.resolve(response(500, { message: "Unexpected synthetic auth request" }));
    }
    instruction.called.resolve(request);
    // Delivery is controlled, but no cancellation/abort is simulated as a pass.
    return Promise.resolve(instruction.response);
  };
  globalThis.fetch = fetcher;
  window.fetch = fetcher;
  actual.writeSessionItem("mmhb_token", TOKEN_A);
  actual.writeSessionItem("mmhb_user", JSON.stringify(USER_A));
  function Probe() {
    view = actual.useAuth();
    // Keep the synthetic current-page private cache observed, as a mounted
    // private surface would, rather than allowing fixture GC to remove it.
    useQuery({ queryKey: privateKey, enabled: false });
    return h("output", { id: "identity" }, view.user?.id || "signed-out");
  }
  await act(async () => {
    root.render(h(QueryClientProvider, { client: actual.queryClient }, h(actual.AuthProvider, {}, h(Probe))));
  });
  await waitFor(() => view?.user?.id === USER_A.id && !view.isLoading);
  assert.equal(document.getElementById("identity").textContent, USER_A.id);
  assert.equal(requests[0].headers.Authorization, `Bearer ${TOKEN_A}`);
  return { requests, unexpected };
}
function credentials() {
  return {
    persistedToken: localStorage.getItem("mmhb_token"), persistedUser: localStorage.getItem("mmhb_user"),
    documentToken: actual.readSessionItem("mmhb_token"), documentUser: actual.readSessionItem("mmhb_user"),
  };
}
function ownerSnapshot() {
  return {
    ...credentials(), user: view.user?.id, token: view.token,
    identity: document.getElementById("identity").textContent,
    queryUser: actual.queryClient.getQueryData(["/api/auth/user"])?.id,
    privateData: actual.queryClient.getQueryData(privateKey),
    generation: actual.sessionGeneration(), pathname: window.location.pathname,
  };
}
async function loginB() {
  const previousGeneration = actual.sessionGeneration();
  await act(async () => { view.login(TOKEN_B, USER_B); });
  await waitFor(() => view?.user?.id === USER_B.id && view.token === TOKEN_B);
  assert.equal(actual.sessionGeneration(), previousGeneration + 1, "Actual login must advance the actual session generation.");
  actual.queryClient.setQueryData(privateKey, { owner: USER_B.id, text: "B exact working state\t\n\n" });
  return ownerSnapshot();
}

for (const status of [404, 401]) {
  test(`mounted delayed A /me ${status} cannot clear B credentials or start B recovery`, async () => {
    const late = heldResponse("/api/auth/me");
    const f = await fixture([late.instruction, step("/api/auth/refresh", 401)]);
    let refetch;
    await act(async () => { refetch = observe(actual.queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] })); });
    const request = await bounded(late.instruction.called.promise);
    assert.equal(request.headers.Authorization, `Bearer ${TOKEN_A}`);
    const before = await loginB();
    await late.deliver(status);
    await bounded(refetch);
    await settle();
    assert.equal(late.instruction.delivered, true);
    assert.equal(request.signal?.aborted || false, false, "An aborted request is not delivered-response evidence.");
    assert.deepEqual(f.requests.map(item => item.url), ["/api/auth/me", "/api/auth/me"], "An obsolete /me response must not start recovery with the new session.");
    assert.deepEqual(ownerSnapshot(), before, "The old /me response must not remove or replace B's current state.");
    assert.deepEqual(f.unexpected, []);
  });
}

test("mounted A logout200 after B login rejects before caller success or navigation", async () => {
  const late = heldResponse("/api/auth/logout");
  const f = await fixture([late.instruction]);
  let successReached = false, completion;
  const beforeStart = actual.sessionGeneration();
  await act(async () => {
    completion = observe((async () => {
      await view.logout();
      successReached = true;
      window.history.pushState({}, "", "/synthetic-caller-success");
    })());
  });
  const request = await bounded(late.instruction.called.promise);
  assert.equal(actual.sessionGeneration(), beforeStart + 1, "Logout's initial actual private-query clear must advance generation.");
  assert.equal(request.headers.Authorization, `Bearer ${TOKEN_A}`);
  const before = await loginB();
  await late.deliver(200);
  const result = await bounded(completion);
  await settle();
  assert.equal(result.error?.code, "SESSION_CHANGED",
    `Obsolete logout must reject: caller success=${successReached}, path=${window.location.pathname}, B credentials retained=${actual.readSessionItem("mmhb_token") === TOKEN_B}.`);
  assert.equal(successReached, false);
  assert.deepEqual(ownerSnapshot(), before);
  assert.deepEqual(f.requests.map(item => item.url), ["/api/auth/me", "/api/auth/logout"]);
  assert.deepEqual(f.unexpected, []);
});

test("mounted delayed A refresh401 after B login cannot send B logout", async () => {
  const late = heldResponse("/api/auth/refresh");
  const f = await fixture([late.instruction, step("/api/auth/logout", 200)]);
  let completion;
  await act(async () => { completion = observe(view.refreshToken()); });
  const request = await bounded(late.instruction.called.promise);
  assert.equal(request.headers.Authorization, `Bearer ${TOKEN_A}`);
  const before = await loginB();
  await late.deliver(401);
  const result = await bounded(completion);
  await settle();
  assert.equal(result.error, undefined);
  assert.deepEqual(f.requests.filter(item => item.url === "/api/auth/logout"), [], "Obsolete A refresh must not revoke the newly established B credentials.");
  assert.deepEqual(ownerSnapshot(), before);
  assert.deepEqual(f.unexpected, []);
});

for (const denial of ["404", "401-recovery-401", "invalid-200"]) {
  test(`mounted current B /me ${denial} retires live identity and private caches`, async () => {
    const steps = denial === "404"
      ? [step("/api/auth/me", 404)]
      : denial === "401-recovery-401"
        ? [step("/api/auth/me", 401), step("/api/auth/refresh", 401)]
        : [step("/api/auth/me", 200, { user: null })];
    const f = await fixture(steps);
    await loginB();
    const beforeGeneration = actual.sessionGeneration();
    let refetch;
    await act(async () => {
      refetch = observe(actual.queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }));
    });
    await bounded(refetch);
    await waitFor(() => view?.user == null && view?.token == null);
    assert.equal(document.getElementById("identity").textContent, "signed-out");
    assert.equal(actual.readSessionItem("mmhb_token"), null);
    assert.equal(actual.readSessionItem("mmhb_user"), null);
    assert.equal(actual.queryClient.getQueryData(privateKey), undefined);
    assert.ok(actual.sessionGeneration() > beforeGeneration, "Current rejection must invalidate the private-session generation.");
    assert.deepEqual(f.unexpected, []);
  });
}

test("mounted current failed logout retains credentials for explicit retry and success clears them", async () => {
  const f = await fixture([step("/api/auth/logout", 503), step("/api/auth/logout", 200)]);
  actual.queryClient.setQueryData(privateKey, { owner: USER_A.id, text: "A private view" });
  const before = credentials(), previousGeneration = actual.sessionGeneration();
  let failed;
  await act(async () => { failed = await observe(view.logout()); });
  assert.match(failed.error?.message || "", /sign-out could not be confirmed.*try again/i);
  assert.deepEqual(credentials(), before);
  assert.equal(actual.sessionGeneration(), previousGeneration + 1);
  assert.equal(actual.queryClient.getQueryData(privateKey), undefined);
  assert.equal(f.requests.filter(item => item.url === "/api/auth/logout").length, 1, "Failed logout must not retry automatically.");
  await act(async () => { await view.logout(); });
  await settle();
  const attempts = f.requests.filter(item => item.url === "/api/auth/logout");
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts.map(item => item.headers.Authorization), [`Bearer ${TOKEN_A}`, `Bearer ${TOKEN_A}`]);
  assert.deepEqual(credentials(), { persistedToken: null, persistedUser: null, documentToken: null, documentUser: null });
  assert.equal(view.token, null);
  assert.equal(view.user, null);
  assert.equal(view.isAuthenticated(), false);
  assert.equal(actual.sessionGeneration(), previousGeneration + 3);
  assert.deepEqual(f.unexpected, []);
});

test("mounted current refresh409 preserves credentials, provider identity and private queries", async () => {
  const f = await fixture([step("/api/auth/refresh", 409)]);
  actual.queryClient.setQueryData(privateKey, { owner: USER_A.id, text: "A private view\n " });
  const before = ownerSnapshot();
  await act(async () => { await view.refreshToken(); });
  await settle();
  assert.deepEqual(ownerSnapshot(), before);
  assert.deepEqual(f.requests.map(item => item.url), ["/api/auth/me", "/api/auth/refresh"]);
  assert.deepEqual(f.unexpected, []);
});
