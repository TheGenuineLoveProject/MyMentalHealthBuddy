import { test } from "node:test";
import assert from "node:assert/strict";
import { createPrivateHistoryClient, PrivateHistoryError } from "../src/lib/privateHistoryClient.js";

const ownerA = "a02915fe-d966-47bb-83c2-ae9b64701dca";
const ownerB = "b02915fe-d966-47bb-83c2-ae9b64701dca";
function fixture(owner = ownerA, shared = new Map()) {
  let generation = 7;
  const documents = new Map();
  const ledger = new Map();
  const calls = [];
  let failAfterCommit = false;
  let rejectRead;
  const request = async (method, url, body) => {
    calls.push({ method, url, body: structuredClone(body) });
    if (rejectRead && method === "GET") return rejectRead();
    if (url.includes("?offset=")) {
      const offset = Number(url.split("=")[1]);
      const all = [...documents.values()].sort((a, b) => a.tool_kind.localeCompare(b.tool_kind));
      const items = all.slice(offset, offset + 100);
      return { ok: true, items, nextOffset: items.length === 100 ? offset + 100 : null };
    }
    const kind = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
    if (method === "GET") return { ok: true, item: documents.get(kind) || null };
    const prior = ledger.get(body.operationId);
    if (prior) return prior;
    const current = documents.get(kind);
    if ((current?.revision || 0) !== body.expectedRevision) throw new PrivateHistoryError("Conflict", "REVISION_CONFLICT", current);
    const item = {
      id: current?.id || crypto.randomUUID(), user_id: owner, tool_kind: kind,
      payload: method === "DELETE" ? null : structuredClone(body.payload),
      deleted_at: method === "DELETE" ? new Date().toISOString() : null,
      revision: (current?.revision || 0) + 1, updated_at: new Date().toISOString(),
    };
    documents.set(kind, item);
    const result = { ok: true, operationId: body.operationId, item };
    ledger.set(body.operationId, result);
    if (failAfterCommit) { failAfterCommit = false; throw new Error("Disconnected after commit"); }
    return result;
  };
  const options = {
    owner, generation, currentGeneration: () => generation, request,
    storage: {
      getItem: key => shared.get(key) ?? null, setItem: (key, value) => shared.set(key, value),
      removeItem: key => shared.delete(key),
      listKeys: prefix => [...shared.keys()].filter(key => key.startsWith(prefix)),
    },
  };
  return {
    options, shared, calls, documents, ledger,
    client: createPrivateHistoryClient(options),
    advance: () => generation++,
    uncertain: () => { failAfterCommit = true; },
    deferReads: fn => { rejectRead = fn; },
  };
}

test("unowned legacy bytes are untouched and never read; owner pending work is isolated", async () => {
  const legacy = '\n [{"text":"legacy private contents"}] \n';
  const shared = new Map([["glp_reflections", legacy]]);
  const a = fixture(ownerA, shared);
  await a.client.initialize();
  a.uncertain();
  await assert.rejects(a.client.write("draft:reflection", { text: "owner A\n  " }));
  const b = fixture(ownerB, shared);
  await b.client.initialize();
  assert.equal(b.client.pending.length, 0);
  assert.equal(b.client.items.length, 0);
  assert.equal(shared.get("glp_reflections"), legacy);
});

test("restart retries exact operation after lost acknowledgement, preserving full content", async () => {
  const f = fixture();
  await f.client.initialize();
  const payload = { text: ` \n${"long full text ".repeat(5000)}\n `, steps: { reflection: true, journal: false } };
  f.uncertain();
  await assert.rejects(f.client.write("draft:reflection", payload));
  const first = f.client.pending[0][1].body;
  f.client.dispose();
  const restarted = createPrivateHistoryClient(f.options);
  await restarted.initialize();
  const receipt = await restarted.retry("draft:reflection");
  assert.deepEqual(receipt.payload, payload);
  assert.equal(f.calls.at(-1).body.operationId, first.operationId);
  assert.deepEqual(f.calls.at(-1).body, first);
  assert.equal(f.ledger.size, 1);
  assert.equal(restarted.pending.length, 0);
});

test("revision conflict is retained and never automatically overwritten", async () => {
  const f = fixture();
  await f.client.initialize();
  const original = await f.client.write("tool:test", { text: "original" });
  f.documents.set("tool:test", { ...original, revision: 2, payload: { text: "other tab" } });
  await assert.rejects(f.client.write("tool:test", { text: "mine" }), { code: "REVISION_CONFLICT" });
  const count = f.calls.length;
  await assert.rejects(f.client.retry("tool:test"), { code: "REVISION_CONFLICT" });
  assert.equal(f.calls.length, count);
  assert.equal(f.documents.get("tool:test").payload.text, "other tab");
  assert.equal(f.client.pending[0][1].body.payload.text, "mine");
});

test("all pagination is consumed and tombstone recreation retains stable ID/revision", async () => {
  const f = fixture();
  for (let i = 0; i < 207; i++) f.documents.set(`item:${i}`, {
    id: crypto.randomUUID(), user_id: ownerA, tool_kind: `item:${i}`,
    revision: 1, payload: { i }, deleted_at: null, updated_at: "2026-10-08",
  });
  await f.client.initialize();
  assert.equal(f.client.items.length, 207);
  assert.equal(f.calls.filter(c => c.url.includes("?offset=")).length, 3);
  const before = f.documents.get("item:1");
  const deleted = await f.client.remove("item:1");
  assert.equal(f.client.peek("item:1"), null);
  assert.equal(deleted.id, before.id);
  const revived = await f.client.write("item:1", { i: "revived" });
  assert.equal(revived.id, before.id);
  assert.equal(revived.revision, 3);
});

test("in-flight read and write results are rejected after session generation advances", async () => {
  const f = fixture();
  await f.client.initialize();
  let resolve;
  f.deferReads(() => new Promise(done => { resolve = done; }));
  const late = f.client.read("draft:reflection");
  f.advance();
  resolve({ ok: true, item: null });
  await assert.rejects(late, { code: "SESSION_CHANGED" });
  await assert.rejects(f.client.write("draft:reflection", { text: "stale" }), { code: "SESSION_CHANGED" });
});

test("denied pending persistence retains text, sends no write and never claims success", async () => {
  const f = fixture();
  const client = createPrivateHistoryClient({
    ...f.options, storage: { ...f.options.storage, setItem: () => { throw new Error("denied"); } },
  });
  await client.initialize();
  await assert.rejects(client.write("draft:test", { text: "keep this exact text \n " }), { code: "PENDING_STORAGE_DENIED" });
  assert.equal(client.pending[0][1].body.payload.text, "keep this exact text \n ");
  assert.equal(f.calls.filter(call => call.method !== "GET").length, 0);
});

test("oversized content is rejected intact before any pending write", async () => {
  const f = fixture();
  await f.client.initialize();
  const text = "z".repeat(513000);
  await assert.rejects(f.client.write("draft:test", { text }), { code: "TOO_LARGE" });
  assert.equal(text.length, 513000);
  assert.equal(f.client.pending.length, 0);
  assert.equal(f.calls.filter(call => call.method !== "GET").length, 0);
});

test("cross-owner receipts cannot enter the cache", async () => {
  const f = fixture();
  f.documents.set("tool:test", {
    id: crypto.randomUUID(), user_id: ownerB, tool_kind: "tool:test",
    revision: 1, payload: { text: "other owner" }, deleted_at: null,
  });
  await assert.rejects(f.client.initialize(), { code: "INVALID_RECEIPT" });
});
