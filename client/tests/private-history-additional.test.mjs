import { test } from "node:test";
import assert from "node:assert/strict";
import { createPrivateHistoryClient } from "../src/lib/privateHistoryClient.js";

const owner = "a02915fe-d966-47bb-83c2-ae9b64701dca";
const prefix = `private-history:pending:v1:${owner}:`;
function options(data, request) {
  return {
    owner, generation: 1, currentGeneration: () => 1, request,
    storage: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: key => data.delete(key),
      listKeys: p => [...data.keys()].filter(key => key.startsWith(p)),
    },
  };
}
const empty = () => ({ ok: true, items: [], nextOffset: null });

test("independent same-kind operations survive tabs, and discarding one leaves the other bytes intact", async () => {
  const data = new Map();
  const first = { kind: "draft:test", method: "PUT", body: { operationId: crypto.randomUUID(), expectedRevision: 0, payload: { text: "tab one" } } };
  const second = { kind: "draft:test", method: "PUT", body: { operationId: crypto.randomUUID(), expectedRevision: 0, payload: { text: "tab two" } } };
  const secondBytes = JSON.stringify(second);
  data.set(prefix + first.body.operationId, JSON.stringify(first));
  data.set(prefix + second.body.operationId, secondBytes);
  const one = createPrivateHistoryClient(options(data, async () => empty()));
  const two = createPrivateHistoryClient(options(data, async () => empty()));
  await one.initialize(); await two.initialize();
  assert.equal(one.pending.length, 2); assert.equal(two.pending.length, 2);
  await assert.rejects(one.retry("draft:test"), { code: "PENDING_OPERATION" });
  one.discardPending("draft:test", first.body.operationId);
  assert.equal(data.get(prefix + second.body.operationId), secondBytes);
  await two.refresh();
  assert.equal(two.pending.length, 1);
  assert.equal(two.pending[0][1].body.payload.text, "tab two");
});

test("corrupt owned pending bytes and warning survive successful refresh without replacing the bytes", async () => {
  const key = prefix + crypto.randomUUID();
  const data = new Map([[key, "{corrupt private draft"]]);
  const client = createPrivateHistoryClient(options(data, async () => empty()));
  await client.initialize();
  assert.equal(client.error.code, "PENDING_STORAGE_CORRUPT");
  await client.refresh();
  assert.equal(client.error.code, "PENDING_STORAGE_CORRUPT");
  await assert.rejects(client.write("draft:other", { text: "editable" }), { code: "INVALID_RECEIPT" });
  assert.equal(data.get(key), "{corrupt private draft");
  assert.equal(client.unreadablePending[0].raw, "{corrupt private draft");
  const other = createPrivateHistoryClient(options(data, async () => empty()));
  await other.initialize();
  assert.equal(other.pending[0][1].body.payload.text, "editable");
});

for (const mutation of ["wrong payload", "wrong revision", "wrong deletion status", "missing receipt item"]) {
  test(`rejects ${mutation} rather than confirming save`, async () => {
    const data = new Map();
    const client = createPrivateHistoryClient(options(data, async (method, url, body) => {
      if (method === "GET") return empty();
      const item = {
        id: crypto.randomUUID(), user_id: owner, tool_kind: "tool:test",
        payload: body.payload, revision: body.expectedRevision + 1, deleted_at: null,
      };
      if (mutation === "wrong payload") item.payload = { text: "truncated" };
      if (mutation === "wrong revision") item.revision = 17;
      if (mutation === "wrong deletion status") item.deleted_at = "2026-10-08";
      return { ok: true, operationId: body.operationId, item: mutation === "missing receipt item" ? null : item };
    }));
    await client.initialize();
    await assert.rejects(client.write("tool:test", { text: "full exact content" }), { code: "INVALID_RECEIPT" });
    assert.equal(client.pending[0][1].body.payload.text, "full exact content");
    assert.equal(client.peek("tool:test"), null);
  });
}

test("a write started before logout cannot expose its late acknowledged payload", async () => {
  const data = new Map();
  let generation = 1;
  let resolve;
  let savedBody;
  const client = createPrivateHistoryClient({
    ...options(data, async (method, url, body) => {
      if (method === "GET") return empty();
      savedBody = body;
      return new Promise(done => { resolve = done; });
    }),
    currentGeneration: () => generation,
  });
  await client.initialize();
  const write = client.write("tool:test", { text: "private old account text" });
  generation++;
  resolve({
    ok: true, operationId: savedBody.operationId,
    item: { id: crypto.randomUUID(), user_id: owner, tool_kind: "tool:test", payload: savedBody.payload, revision: 1, deleted_at: null },
  });
  await assert.rejects(write, { code: "SESSION_CHANGED" });
  assert.throws(() => client.peek("tool:test"), { code: "SESSION_CHANGED" });
});

test("503 rollout preserves successive edited drafts as distinct unconfirmed operations", async () => {
  const data = new Map();
  let writes = 0;
  const client = createPrivateHistoryClient(options(data, async method => {
    if (method !== "GET") writes++;
    throw new Error("503 rollout not approved");
  }));
  await assert.rejects(client.initialize());
  await assert.rejects(client.write("draft:journal", { text: "first draft" }), { code: "ACCOUNT_UNAVAILABLE" });
  await assert.rejects(client.write("draft:journal", { text: "full revised draft" }), { code: "PENDING_OPERATION" });
  assert.equal(client.ready, false);
  assert.equal(writes, 0);
  assert.equal(data.size, 2);
  assert.deepEqual(client.pending.map(([, op]) => op.body.payload.text), ["first draft", "full revised draft"]);
  const reopened = createPrivateHistoryClient(options(data, async () => empty()));
  await reopened.initialize();
  assert.equal(reopened.pending.length, 2);
  assert.equal(reopened.pending.at(-1)[1].body.payload.text, "full revised draft");
});
