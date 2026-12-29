// Mounted actual React hooks and DOM guards with a controlled history context.
// This is a synthetic DOM/provider fixture, not full application/browser acceptance.
// Optional isolated dependencies: react@19.2.5, react-dom@19.2.5,
// jsdom@26.1.0 and esbuild@0.28.0. MMHB_TEST_MODULE_ROOT selects their directory.
// MMHB_ACCOUNT_DRAFT_SOURCE selects the unchanged baseline hook for comparison.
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
const React = requireDependency("react");
const { createRoot } = requireDependency("react-dom/client");
const { JSDOM } = requireDependency("jsdom");
const esbuild = requireDependency("esbuild");
const { act, createElement: h } = React;
const generated = await mkdtemp(path.join(tmpdir(), "mmhb-draft-react-"));
after(async () => { await rm(generated, { recursive: true, force: true }); });
const hookPath = path.join(sourceRoot, "client/src/hooks/useAccountDraft.js");
const sourceOverride = process.env.MMHB_ACCOUNT_DRAFT_SOURCE;
const bundlePath = path.join(generated, "actual-hook.mjs");
await esbuild.build({
  stdin: {
    contents: [
      `export { useAccountDraft } from ${JSON.stringify(hookPath)};`,
      `export { useUnsavedPrivateWarning } from ${JSON.stringify(path.join(sourceRoot, "client/src/hooks/usePrivateHistory.js"))};`,
      `export { createPrivateHistoryClient, setPrivateHistoryRuntime } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/privateHistoryClient.js"))};`,
      `export { readOwnerDraft, writeOwnerDraft } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/ownerDraft.js"))};`,
      `export { equalJson } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/equalJson.js"))};`,
      `export { prepare } from ${JSON.stringify(path.join(sourceRoot, "client/src/lib/accountDocument.ts"))};`,
      `export { TestContext } from ${JSON.stringify(path.join(sourceRoot, "client/src/context/PrivateHistoryContext.jsx"))};`,
    ].join("\n"),
    resolveDir: sourceRoot, sourcefile: "mounted-draft-fixture.mjs", loader: "js",
  },
  bundle: true, platform: "node", format: "esm", outfile: bundlePath,
  plugins: [{
    name: "controlled-context-and-shared-react",
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: requireDependency.resolve("react"), external: true }));
      build.onResolve({ filter: /PrivateHistoryContext(?:\.jsx)?$/ }, () => ({ path: "controlled-context", namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
        contents: 'import { createContext, useContext } from "react"; export const TestContext = createContext(null); export const useOptionalPrivateHistoryClient = () => useContext(TestContext);',
        loader: "js",
      }));
      build.onLoad({ filter: /useAccountDraft\.js$/ }, async args => {
        if (args.path !== hookPath || !sourceOverride) return null;
        return { contents: await readFile(path.resolve(sourceOverride), "utf8"), loader: "js", resolveDir: path.dirname(hookPath) };
      });
    },
  }],
});
const actual = await import(pathToFileURL(bundlePath).href);
const key = "field:WeeklyReflectionTool/answers";
const kind = `account:${key}`;
const exact = {
  highlight: "  café 🌿\n你好\t ", challenge: "difficult\n\n",
  learned: "learned\t\t", grateful: " grateful ", intention: "rest\n ",
};
const copy = value => structuredClone(value);
const reordered = value => Array.isArray(value) ? value.map(reordered)
  : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).reverse().map(name => [name, reordered(value[name])]))
    : value;
let dom, root, view, generation;
beforeEach(() => {
  dom = new JSDOM('<!doctype html><div id="root"></div>', { url: "http://localhost/fixture" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.sessionStorage = dom.window.sessionStorage;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: dom.window.navigator });
  root = createRoot(document.getElementById("root"));
  generation = 1;
  view = null;
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  actual.setPrivateHistoryRuntime(null);
  dom.window.close();
});
function storageAdapter() {
  return {
    getItem: name => localStorage.getItem(name),
    setItem: (name, value) => localStorage.setItem(name, value),
    removeItem: name => localStorage.removeItem(name),
    listKeys: prefix => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(name => name?.startsWith(prefix)),
  };
}
async function fixture(options = {}) {
  const { owner = "synthetic-A", documentKey = key } = options;
  const payload = Object.hasOwn(options, "payload") ? options.payload : exact;
  const working = Object.hasOwn(options, "working") ? options.working : payload;
  const initial = Object.hasOwn(options, "initial") ? options.initial : {};
  const documentKind = `account:${documentKey}`;
  let item = payload === undefined ? null : {
    id: "11111111-1111-4111-8111-111111111111", user_id: owner,
    tool_kind: documentKind, payload: reordered(copy(payload)), revision: 1, deleted_at: null,
  };
  let release, hold = false, fail = false;
  const calls = [], prompts = [];
  window.confirm = message => { prompts.push(message); return false; };
  const client = actual.createPrivateHistoryClient({
    owner, generation, currentGeneration: () => generation, storage: storageAdapter(),
    async request(method, url, body) {
      calls.push({ method, url, body: copy(body) });
      if (method === "GET" && url.startsWith("/api/private-history?")) return { ok: true, items: item ? [item] : [], nextOffset: null };
      if (method === "GET") return { ok: true, item };
      if (fail) throw Object.assign(new Error("Controlled history failure"), { code: "DEPENDENCY_UNAVAILABLE" });
      if (hold) {
        hold = false;
        await new Promise(resolve => { release = resolve; });
      }
      item = { ...item, id: item?.id || "11111111-1111-4111-8111-111111111111", user_id: owner,
        tool_kind: documentKind, payload: reordered(copy(body.payload)),
        revision: body.expectedRevision + 1, deleted_at: null };
      return { ok: true, operationId: body.operationId, item };
    },
  });
  await client.initialize();
  if (working !== undefined) actual.writeOwnerDraft(localStorage, owner, documentKind, copy(working), client.revision(documentKind));
  actual.setPrivateHistoryRuntime(client);
  function Editor() {
    const state = actual.useAccountDraft(documentKey, () => copy(initial));
    view = state;
    // Visible form receipt equality is the existing equalJson implementation.
    const pageSaved = client.ready && client.peek(documentKind) !== null &&
      actual.equalJson(documentKey.startsWith("field:") ? state[0] : actual.prepare(state[0]), client.peek(documentKind)) && client.pending.length === 0;
    actual.useUnsavedPrivateWarning(!pageSaved && state[0] !== undefined && Object.keys(state[0] || {}).length > 0);
    return h("section", {}, h("output", { id: "saved" }, pageSaved ? "Saved" : "Unconfirmed"),
      h("a", { id: "navigate", href: "#next" }, "Next page"));
  }
  await act(async () => { root.render(h(actual.TestContext.Provider, { value: client }, h(Editor, { key: owner }))); });
  return {
    client, calls, prompts, owner, documentKind,
    holdNext() { hold = true; }, fail(value = true) { fail = value; },
    async release() { assert.equal(typeof release, "function"); await act(async () => { release(); }); },
    click() { return document.getElementById("navigate").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true })); },
    unload() { const event = new dom.window.Event("beforeunload", { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; },
    draft() { return actual.readOwnerDraft(localStorage, owner, documentKind, true); },
  };
}

test("mounted reordered receipt is Saved without a hidden click or unload warning", async () => {
  const f = await fixture();
  assert.equal(document.getElementById("saved").textContent, "Saved");
  assert.equal(view[2].confirmed, true);
  assert.equal(f.click(), true);
  assert.deepEqual(f.prompts, []);
  assert.equal(f.unload(), false);
  assert.deepEqual(view[0], exact);
});
test("equivalent reordered mounted draft sends no redundant delayed autosave", async () => {
  const f = await fixture();
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 850)); });
  assert.equal(f.calls.filter(call => call.method === "PUT").length, 0);
  assert.deepEqual(f.draft().value, exact);
});
test("held older confirmation cannot clear a newer edit's navigation guard", async () => {
  const f = await fixture();
  const submitted = { ...exact, intention: "submitted\n " };
  await act(async () => { view[1](submitted); });
  f.holdNext();
  let confirming;
  await act(async () => { confirming = view[2].confirm(); await Promise.resolve(); });
  const newer = { ...submitted, intention: "NEWER\n\n " };
  await act(async () => { view[1](newer); });
  await f.release();
  await act(async () => { await confirming; });
  assert.deepEqual(view[0], newer);
  assert.deepEqual(f.draft().value, newer);
  assert.equal(view[2].confirmed, false);
  assert.equal(f.click(), false);
  assert.ok(f.prompts.length >= 1);
  assert.equal(f.unload(), true);
});
test("exact confirmation and reopen preserve Unicode, whitespace and blank lines", async () => {
  const f = await fixture();
  const submitted = { ...exact, intention: "  reopen 🌿\n\t\n\n" };
  await act(async () => { view[1](submitted); });
  await act(async () => { await view[2].confirm(); });
  assert.equal(view[2].confirmed, true);
  assert.equal(f.click(), true);
  assert.deepEqual(f.prompts, []);
  await act(async () => { await view[2].reopen(true); });
  assert.deepEqual(view[0], submitted);
  assert.deepEqual(f.draft().value, submitted);
});
test("whitespace, array order and value type edits still prevent navigation", async () => {
  const f = await fixture({ payload: { ...exact, order: ["first", "second"], count: 2 } });
  for (const change of [
    current => ({ ...current, highlight: current.highlight.trimEnd() }),
    current => ({ ...current, order: [...current.order].reverse() }),
    current => ({ ...current, count: "2" }),
  ]) {
    await act(async () => { view[1](change(copy(f.client.peek(f.documentKind)))); });
    assert.equal(view[2].confirmed, false);
    assert.equal(f.click(), false);
    assert.equal(f.unload(), true);
  }
  assert.equal(f.calls.filter(call => call.method === "PUT").length, 0);
});
test("an otherwise identical pending write remains unconfirmed and protected", async () => {
  const f = await fixture();
  f.fail();
  await act(async () => { await assert.rejects(f.client.write(f.documentKind, copy(exact)), /Controlled history failure/); });
  assert.equal(f.client.pending.length, 1);
  assert.equal(view[2].confirmed, false);
  assert.equal(f.click(), false);
  assert.equal(f.unload(), true);
  assert.deepEqual(view[0], exact);
});
test("empty null initial field without a receipt is not a phantom dirty edit", async () => {
  const f = await fixture({ payload: undefined, working: undefined, initial: null });
  assert.equal(view[2].confirmed, false);
  assert.equal(f.click(), true);
  assert.deepEqual(f.prompts, []);
  assert.equal(f.unload(), false);
});
test("nonfield acknowledgement metadata does not create a false dirty warning", async () => {
  const value = { note: "  full\n\t ", __accountHistoryRevision: 7 };
  const f = await fixture({ documentKey: "custom-document", payload: { note: value.note }, working: value });
  assert.equal(view[2].confirmed, true);
  assert.equal(f.click(), true);
  assert.equal(f.unload(), false);
  assert.deepEqual(view[0], value);
});
