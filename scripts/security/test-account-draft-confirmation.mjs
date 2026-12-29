// Hook-level controlled-provider evidence, not React or browser acceptance.
// Execute the actual hook and equality module without installing dependencies.
// Baseline comparison: MMHB_ACCOUNT_DRAFT_SOURCE=/absolute/path/to/old-hook.js
// node --experimental-vm-modules --test scripts/security/test-account-draft-confirmation.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

const root = fileURLToPath(new URL("../../", import.meta.url));
const sourcePath = process.env.MMHB_ACCOUNT_DRAFT_SOURCE
  ? path.resolve(process.env.MMHB_ACCOUNT_DRAFT_SOURCE)
  : path.join(root, "client/src/hooks/useAccountDraft.js");
const source = await readFile(sourcePath, "utf8");
const equalJsonSource = await readFile(path.join(root, "client/src/lib/equalJson.js"), "utf8");
const key = "field:WeeklyReflectionTool/answers";
const kind = `account:${key}`;
const copy = value => structuredClone(value);
const answers = {
  highlight: "  café 🌿\n你好\t ",
  challenge: "difficult\n\n",
  learned: "learned\t\t",
  grateful: " grateful ",
  intention: "rest\n ",
};
function reordered(value) {
  if (Array.isArray(value)) return value.map(reordered);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).reverse().map(name => [name, reordered(value[name])]));
}
function sessionChanged() {
  return Object.assign(new Error("The account session changed."), { code: "SESSION_CHANGED" });
}

async function mount({ owner = "fixture-A", initial = {}, working, account = working, pending = null } = {}) {
  const slots = [];
  let cursor = 0;
  let changed = false;
  let output;
  let warning = null;
  let nextTimer = 1;
  const effects = [];
  const timers = new Map();
  const calls = [];
  const draftWrites = [];
  const prompts = [];
  const held = [];
  const holdMethods = new Set();
  const provider = {
    owner, active: true, ready: true, payload: copy(account ?? null),
    version: account == null ? 0 : 1, pending: copy(pending), saving: false,
    warnings: new Map(), draft: working === undefined ? null : {
      value: copy(working), revision: account == null ? 0 : 1,
    },
    assertActive() { if (!provider.active) throw sessionChanged(); },
    revision() { provider.assertActive(); return provider.version; },
    peek() { provider.assertActive(); return provider.payload; },
    draftWarning(documentKind, message) {
      provider.assertActive();
      if (message) provider.warnings.set(documentKind, message);
      else provider.warnings.delete(documentKind);
    },
  };
  const react = {
    useRef(value) {
      const index = cursor++;
      slots[index] ??= { current: value };
      return slots[index];
    },
    useState(initialValue) {
      const index = cursor++;
      if (!slots[index]) {
        const slot = { value: typeof initialValue === "function" ? initialValue() : initialValue };
        slot.set = value => {
          const next = typeof value === "function" ? value(slot.value) : value;
          if (!Object.is(next, slot.value)) { slot.value = next; changed = true; }
        };
        slots[index] = slot;
      }
      return [slots[index].value, slots[index].set];
    },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = slots[index];
      const differs = !previous || dependencies === undefined ||
        dependencies.length !== previous.dependencies.length ||
        dependencies.some((value, offset) => !Object.is(value, previous.dependencies[offset]));
      if (differs) {
        const slot = { dependencies, cleanup: previous?.cleanup };
        slots[index] = slot;
        effects.push(() => { slot.cleanup?.(); slot.cleanup = effect(); });
      }
    },
  };
  function historyOperation(method, value, expectedRevision) {
    provider.assertActive();
    calls.push({ method, owner, kind, ...(method === "PUT" ? { value: copy(value), expectedRevision } : {}) });
    if (method === "PUT") {
      provider.pending = { body: { payload: copy(value) } };
      provider.saving = true;
    }
    const complete = () => {
      // The injected history provider models its documented session fence.
      // These tests exercise useAccountDraft; they do not validate transport fencing.
      provider.assertActive();
      if (method === "PUT") {
        provider.payload = reordered(copy(value));
        provider.version++;
        provider.pending = null;
      }
      provider.saving = false;
      return { revision: provider.version, payload: copy(provider.payload) };
    };
    if (holdMethods.delete(method)) {
      return new Promise((resolve, reject) => {
        held.push({ method, release() {
          try { resolve(complete()); } catch (error) { provider.saving = false; reject(error); }
        } });
      });
    }
    return Promise.resolve().then(complete);
  }
  const history = {
    usePrivateHistory(documentKind, fallback) {
      assert.equal(documentKind, kind);
      return {
        value: provider.payload ?? fallback, pending: provider.pending,
        error: null, saving: provider.saving,
        save: (value, revision) => historyOperation("PUT", value, revision),
        reload: () => historyOperation("GET"),
      };
    },
    useUnsavedPrivateWarning(dirty) { warning = dirty; },
  };
  const context = createContext({
    window: { localStorage: {}, confirm(message) { prompts.push(message); return true; } },
    setTimeout(callback, delay) { const id = nextTimer++; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    queueMicrotask,
  });
  const equality = new SourceTextModule(equalJsonSource, { context, identifier: "actual:equalJson.js" });
  await equality.link(() => { throw new Error("Unexpected equality-module dependency."); });
  await equality.evaluate();
  const injected = {
    react,
    "../context/PrivateHistoryContext": { useOptionalPrivateHistoryClient: () => provider },
    "../lib/accountDocument": {
      accountKind: documentKey => `account:${documentKey}`,
      prepare: () => { throw new Error("This field-draft test must not normalize private strings."); },
      acknowledgeAccountEntry: () => { throw new Error("Field drafts do not receive entry metadata."); },
    },
    "./usePrivateHistory": history,
    "../lib/ownerDraft": {
      readOwnerDraft: (_storage, documentOwner, documentKind) => {
        assert.equal(documentOwner, owner); assert.equal(documentKind, kind);
        return copy(provider.draft);
      },
      writeOwnerDraft: (_storage, documentOwner, documentKind, value, revision) => {
        assert.equal(documentOwner, owner); assert.equal(documentKind, kind);
        provider.draft = { value: copy(value), revision };
        draftWrites.push(copy(provider.draft));
      },
    },
  };
  const module = new SourceTextModule(source, { context, identifier: sourcePath });
  const synthetic = new Map();
  await module.link(specifier => {
    const normalized = specifier.replace(/\.(?:js|jsx|ts)$/, "");
    if (normalized === "../lib/equalJson") return equality;
    if (!Object.hasOwn(injected, normalized)) throw new Error(`Unexpected hook dependency: ${specifier}`);
    if (!synthetic.has(normalized)) {
      const exports = injected[normalized];
      synthetic.set(normalized, new SyntheticModule(Object.keys(exports), function () {
        for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
      }, { context, identifier: `controlled:${normalized}` }));
    }
    return synthetic.get(normalized);
  });
  await module.evaluate();
  const harness = {
    provider, calls, draftWrites, prompts,
    get output() { return output; },
    get dirty() { return warning; },
    get timerCount() { return timers.size; },
    render() {
      for (let pass = 0; pass < 20; pass++) {
        cursor = 0; changed = false; warning = null;
        output = module.namespace.useAccountDraft(key, () => copy(initial));
        while (effects.length) effects.shift()();
        if (!changed) return output;
      }
      throw new Error("Controlled hook did not settle.");
    },
    runTimers() {
      for (const [id, timer] of [...timers]) {
        timers.delete(id); timer.callback();
      }
    },
    holdNext(method) { holdMethods.add(method); },
    release(method) {
      const index = held.findIndex(operation => operation.method === method);
      assert.notEqual(index, -1, `No held ${method} operation.`);
      held.splice(index, 1)[0].release();
    },
    unmount() {
      for (const slot of slots) slot?.cleanup?.();
      provider.active = false;
    },
  };
  harness.render();
  return harness;
}

test("JSONB-reordered nested receipt clears the hidden answers guard without autosave", async () => {
  const value = { ...answers, nested: { second: ["one", "two"], first: { z: 2, a: 1 } } };
  const harness = await mount({ working: value, account: reordered(value) });
  assert.equal(harness.dirty, false, "The acknowledged answers field must release its warning.");
  assert.equal(harness.output[2].confirmed, true);
  assert.equal(harness.timerCount, 0, "An equivalent receipt must not enqueue a redundant autosave.");
  harness.runTimers();
  await Promise.resolve();
  assert.deepEqual(harness.calls, []);
  assert.deepEqual(harness.output[0], value);
  assert.deepEqual(harness.draftWrites, []);
});

test("confirmation preserves exact Unicode, whitespace, tabs and trailing blank lines", async () => {
  const harness = await mount({ working: answers, account: reordered(answers) });
  await harness.output[2].confirm();
  harness.render();
  assert.deepEqual(harness.calls.map(call => call.value), [answers]);
  assert.deepEqual(harness.output[0], answers);
  assert.deepEqual(harness.provider.draft.value, answers);
  assert.equal(harness.provider.draft.revision, harness.provider.version);
  assert.equal(harness.dirty, false);
  assert.equal(harness.output[2].confirmed, true);
});

test("newer edits survive a held older confirmation and retain the warning", async () => {
  const harness = await mount({ working: answers });
  const submitted = { ...answers, intention: "submitted\n " };
  harness.output[1](submitted); harness.render();
  harness.holdNext("PUT");
  const confirmation = harness.output[2].confirm();
  const newer = { ...submitted, intention: "NEWER\n\n " };
  harness.output[1](newer); harness.render();
  harness.release("PUT");
  await confirmation;
  harness.render();
  assert.deepEqual(harness.calls.map(call => call.value), [submitted]);
  assert.deepEqual(harness.output[0], newer);
  assert.deepEqual(harness.provider.draft.value, newer);
  assert.equal(harness.output[2].confirmed, false);
  assert.equal(harness.dirty, true);
});

test("whitespace, array order and JSON type edits retain dirty protection", async t => {
  const value = { ...answers, sequence: ["first", "second"], count: 2 };
  for (const [name, change] of [
    ["whitespace-only edit", current => ({ ...current, highlight: current.highlight.trimEnd() })],
    ["array order edit", current => ({ ...current, sequence: [...current.sequence].reverse() })],
    ["JSON type edit", current => ({ ...current, count: "2" })],
  ]) await t.test(name, async () => {
    const harness = await mount({ working: value });
    const next = change(copy(value));
    harness.output[1](next); harness.render();
    assert.deepEqual(harness.output[0], next);
    assert.equal(harness.output[2].confirmed, false);
    assert.equal(harness.dirty, true);
    assert.deepEqual(harness.calls, [], "Editing must not bypass the autosave delay.");
  });
});

test("a pending operation keeps an otherwise identical field unconfirmed", async () => {
  const harness = await mount({ working: answers, pending: { body: { payload: answers } } });
  assert.equal(harness.output[2].confirmed, false);
  assert.equal(harness.dirty, true);
  assert.deepEqual(harness.output[0], answers);
});

test("unchanged serialized field values do not enqueue autosave or provider operations", async () => {
  const harness = await mount({ working: answers });
  for (let index = 0; index < 3; index++) {
    harness.output[1](copy(answers)); harness.render();
  }
  assert.equal(harness.timerCount, 0);
  harness.runTimers();
  await Promise.resolve();
  assert.deepEqual(harness.calls, []);
  assert.deepEqual(harness.draftWrites, []);
  assert.equal(harness.dirty, false);
});

test("retired confirmation and reopen callbacks cannot start new-owner operations", async t => {
  for (const [actionName, method] of [["confirm", "PUT"], ["reopen", "GET"]]) {
    await t.test(actionName, async () => {
      const previous = await mount({ working: answers });
      previous.holdNext(method);
      const action = actionName === "confirm"
        ? () => previous.output[2].confirm()
        : () => previous.output[2].reopen(true);
      const inFlight = action();
      const rejected = assert.rejects(inFlight, error => error.code === "SESSION_CHANGED");
      previous.unmount();
      const nextValue = { highlight: "B full draft\n " };
      const next = await mount({ owner: "fixture-B", working: nextValue });
      previous.release(method);
      await rejected;
      await assert.rejects(action(), error => error.code === "SESSION_CHANGED");
      next.render();
      assert.deepEqual(previous.calls.map(call => ({ method: call.method, owner: call.owner })), [{ method, owner: "fixture-A" }]);
      assert.deepEqual(next.calls, []);
      assert.deepEqual(next.draftWrites, []);
      assert.deepEqual(next.output[0], nextValue);
      assert.equal(next.output[2].error, undefined);
      assert.equal(next.output[2].confirmed, true);
      assert.equal(next.dirty, false);
      assert.deepEqual(previous.prompts, []);
    });
  }
});
