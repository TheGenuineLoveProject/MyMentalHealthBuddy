// Transport/client qualification only. This test uses synthetic owners and an
// in-memory HTTP fixture on loopback, not the application server, authentication
// middleware, browser UI, administrator sessions, or a database. It does not
// establish that a real login/logout flow preserves its original document.
// Run: node --test scripts/security/test-private-history-delivery.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { createPrivateHistoryClient, PrivateHistoryError } from "../../client/src/lib/privateHistoryClient.js";
import { privateHistoryRequest } from "../../client/src/lib/privateHistoryRequest.js";

const OWNER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OWNER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const KIND = "weekly-reflection:cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const A_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const B_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PATH = `/api/private-history/${encodeURIComponent(KIND)}`;
const REQUEST_DEADLINE_MS = 30_000; // Same deadline as PrivateHistoryProvider.
const PROBE_DEADLINE_MS = 5_000; // A failed probe must finish before that deadline.
const payload = prefix => ({
  answers: {
    highlight: `${prefix}: highlight — café\t\n\n`,
    challenge: `${prefix}: challenge  `,
    learned: `${prefix}: learned\nsecond line`,
    grateful: `${prefix}: grateful 🐝`,
    intention: `${prefix}: intention\t`,
  },
  weekRange: "Synthetic Oct 4 - Oct 10",
});
const A_PAYLOAD = payload("synthetic A");
const B_SAVED = payload("synthetic B confirmed");
const B_DRAFT = payload("synthetic B pending");

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function bounded(promise, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} did not complete within ${PROBE_DEADLINE_MS}ms`)), PROBE_DEADLINE_MS);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

function item(owner, id, content, revision) {
  return { id, user_id: owner, tool_kind: KIND, payload: structuredClone(content), revision, deleted_at: null };
}

function memoryStorage() {
  const bytes = new Map();
  const changes = [];
  return {
    bytes, changes,
    api: {
      getItem: key => bytes.get(key) ?? null,
      setItem(key, value) { bytes.set(key, value); changes.push({ method: "set", key, value }); },
      removeItem(key) { bytes.delete(key); changes.push({ method: "remove", key }); },
      listKeys: prefix => [...bytes.keys()].filter(key => key.startsWith(prefix)),
    },
    snapshot: () => [...bytes.entries()].sort(([a], [b]) => a.localeCompare(b)),
  };
}

// The fixture accepts a successful A write before sending any of its receipt.
// It sends headers and incomplete JSON immediately, keeping response.json()
// pending in the genuine source consumer while B is established. Only the
// remainder of the body is controlled; no request is cancelled or navigated.
async function startFixture(method, outcome, events) {
  const rows = new Map([[OWNER_B, item(OWNER_B, B_ID, B_SAVED, 7)]]);
  if (method === "GET") rows.set(OWNER_A, item(OWNER_A, A_ID, A_PAYLOAD, 1));
  const requests = [];
  const accepted = [];
  const held = deferred();
  let released = false;
  let release;
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url, "http://127.0.0.1");
      const owner = req.headers["x-test-owner"];
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      const body = raw ? JSON.parse(raw) : undefined;
      requests.push({ owner, method: req.method, path: url.pathname, raw, body });
      const reply = (status, result) => {
        const json = JSON.stringify(result);
        res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(json) });
        res.end(json);
      };
      if (![OWNER_A, OWNER_B].includes(owner)) return reply(401, { ok: false, code: "FIXTURE_OWNER_REQUIRED" });
      if (req.method === "GET" && url.pathname === "/api/private-history") {
        assert.equal(url.searchParams.get("offset"), "0");
        return reply(200, { ok: true, items: rows.has(owner) ? [rows.get(owner)] : [], nextOffset: null });
      }
      if (url.pathname !== PATH) return reply(404, { ok: false, code: "FIXTURE_ROUTE" });
      // An actual B draft attempt fails, preserving its full pending operation.
      if (owner === OWNER_B && req.method === "PUT") {
        assert.deepEqual(body.payload, B_DRAFT);
        return reply(503, { ok: false, code: "FIXTURE_B_OFFLINE", message: "Synthetic B draft remains pending." });
      }
      assert.equal(owner, OWNER_A);
      assert.equal(req.method, method);
      assert.equal(release, undefined, "the A target must be requested only once");
      let result;
      const status = outcome === "success" ? 200 : outcome === "failure" ? 503 : 401;
      if (outcome === "success") {
        if (method === "PUT") {
          assert.equal(body.expectedRevision, 0);
          assert.deepEqual(body.payload, A_PAYLOAD);
          const stored = item(OWNER_A, A_ID, body.payload, 1);
          rows.set(OWNER_A, stored);
          accepted.push({ owner, operationId: body.operationId, payload: structuredClone(body.payload) });
          events.push({ type: "A-write-accepted", at: performance.now() });
          result = { ok: true, operationId: body.operationId, item: stored };
        } else result = { ok: true, item: rows.get(OWNER_A) };
      } else result = {
        ok: false,
        code: outcome === "failure" ? "FIXTURE_503" : "FIXTURE_CREDENTIAL_REJECTED",
        message: "Synthetic A request was rejected.",
      };
      const bytes = Buffer.from(JSON.stringify(result));
      const split = Math.min(8, bytes.length - 1);
      res.writeHead(status, { "Content-Type": "application/json", "Content-Length": bytes.length });
      res.write(bytes.subarray(0, split));
      release = () => {
        if (released) return;
        released = true;
        events.push({ type: "A-body-released", at: performance.now() });
        res.end(bytes.subarray(split));
      };
      held.resolve({ status, body, release });
    })().catch(error => {
      held.resolve({ error });
      if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, code: "FIXTURE_ASSERTION", message: error.message }));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    rows, requests, accepted, held: held.promise,
    async close() {
      release?.();
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}

function clientState(client) {
  return structuredClone({
    ready: client.ready,
    items: client.items,
    pending: client.pending,
    draftWarnings: client.draftWarnings,
    error: client.error ? { code: client.error.code, message: client.error.message } : null,
    snapshot: client.snapshot(),
  });
}

for (const method of ["GET", "PUT"]) {
  for (const outcome of ["success", "failure", "rejected-credential"]) {
    test(`delivered late A ${method} ${outcome} leaves B untouched`, { timeout: 10_000 }, async t => {
      const events = [];
      const fixture = await startFixture(method, outcome, events);
      const storage = memoryStorage();
      const notifications = [];
      const aborts = [];
      const consumed = [];
      const jsonStarted = deferred();
      let generation = 1;
      let a, b;
      function makeClient(owner, boundGeneration) {
        return createPrivateHistoryClient({
          owner, generation: boundGeneration, currentGeneration: () => generation,
          storage: storage.api,
          notify: message => notifications.push(message),
          async request(requestMethod, path, body) {
            const controller = new AbortController();
            controller.signal.addEventListener("abort", () => aborts.push({ owner, path }));
            const timer = setTimeout(() => controller.abort(), REQUEST_DEADLINE_MS);
            try {
              return await privateHistoryRequest(requestMethod, path, body, {
                headers: { Authorization: "Bearer synthetic-fixture-only", "x-test-owner": owner },
                signal: controller.signal,
                assertActive: () => {
                  if (generation !== boundGeneration) throw new PrivateHistoryError("Synthetic account session changed.", "SESSION_CHANGED");
                },
                async fetcher(url, init) {
                  const response = await fetch(`${fixture.origin}${url}`, init);
                  const originalJson = response.json.bind(response);
                  response.json = async () => {
                    const target = owner === OWNER_A && url === PATH;
                    if (target) {
                      events.push({ type: "A-json-started", at: performance.now() });
                      jsonStarted.resolve();
                    }
                    const result = await originalJson();
                    consumed.push({ owner, method: requestMethod, url, status: response.status });
                    if (target) events.push({ type: "A-json-completed", at: performance.now() });
                    return result;
                  };
                  return response;
                },
              });
            } finally { clearTimeout(timer); }
          },
        });
      }
      try {
        a = makeClient(OWNER_A, 1);
        await bounded(a.initialize(), "A initialization");
        const aAttempt = (method === "GET" ? a.read(KIND) : a.write(KIND, A_PAYLOAD))
          .then(receipt => ({ receipt }), error => ({ error }));
        const hold = await bounded(fixture.held, "A held response");
        if (hold.error) throw hold.error;
        await bounded(jsonStarted.promise, "A application JSON consumer");
        assert.equal(consumed.filter(row => row.owner === OWNER_A && row.url === PATH).length, 0);
        if (method === "PUT" && outcome === "success") {
          assert.equal(fixture.accepted.length, 1);
          assert.equal(fixture.accepted[0].owner, OWNER_A);
          assert.deepEqual(fixture.rows.get(OWNER_A).payload, A_PAYLOAD);
          assert.equal(fixture.rows.get(OWNER_A).user_id, OWNER_A);
        }
        // This models an already verified B boundary. It does not test /me or UI.
        generation = 2;
        a.dispose();
        b = makeClient(OWNER_B, 2);
        await bounded(b.initialize(), "B initialization");
        await assert.rejects(bounded(b.write(KIND, B_DRAFT), "B draft attempt"), error => error.code === "FIXTURE_B_OFFLINE");
        b.draftWarning("WeeklyReflectionTool/answers", "Synthetic B working answers remain pending.");
        assert.deepEqual(b.peek(KIND), B_SAVED);
        assert.equal(b.pending.length, 1);
        assert.deepEqual(b.pending[0][1].body.payload, B_DRAFT);
        const bBefore = clientState(b);
        const storageBefore = storage.snapshot();
        const changesBefore = storage.changes.length;
        const notificationsBefore = notifications.length;
        events.push({ type: "B-established", at: performance.now() });
        hold.release();
        const settled = await bounded(aAttempt, "late A application settlement");
        events.push({ type: "A-rejected", at: performance.now() });
        assert.equal(settled.error?.code, "SESSION_CHANGED");
        assert.equal(consumed.filter(row => row.owner === OWNER_A && row.url === PATH && row.status === hold.status).length, 1);
        assert.deepEqual(aborts, [], "an abort must never qualify as a delivered response");
        assert.deepEqual(clientState(b), bBefore);
        assert.deepEqual(storage.snapshot(), storageBefore);
        assert.equal(storage.changes.length, changesBefore);
        assert.equal(notifications.length, notificationsBefore);
        const beforeStaleRetry = fixture.requests.length;
        await assert.rejects(a.retry(KIND, hold.body?.operationId), error => error.code === "SESSION_CHANGED");
        assert.equal(fixture.requests.length, beforeStaleRetry, "a stale A retry must send no request under B");
        assert.deepEqual(fixture.rows.get(OWNER_B), item(OWNER_B, B_ID, B_SAVED, 7));
        if (method === "PUT") {
          const aPendingKey = `private-history:pending:v1:${OWNER_A}:${hold.body.operationId}`;
          assert.deepEqual(JSON.parse(storage.bytes.get(aPendingKey)).body.payload, A_PAYLOAD);
          if (outcome === "success") {
            assert.equal(fixture.accepted[0].operationId, hold.body.operationId);
            assert.equal(fixture.rows.get(OWNER_A).user_id, OWNER_A);
            assert.deepEqual(fixture.rows.get(OWNER_A).payload, A_PAYLOAD);
          } else assert.equal(fixture.rows.has(OWNER_A), false, "failed or denied fixture writes are not accepted");
        }
        const sequence = events.map(event => event.type);
        const expected = ["A-json-started", "B-established", "A-body-released", "A-json-completed", "A-rejected"];
        for (let index = 1; index < expected.length; index++) {
          assert.ok(sequence.indexOf(expected[index - 1]) < sequence.indexOf(expected[index]), `${expected[index - 1]} must precede ${expected[index]}`);
        }
        const heldForMs = events.find(event => event.type === "A-body-released").at - events.find(event => event.type === "A-json-started").at;
        assert.ok(heldForMs < REQUEST_DEADLINE_MS);
        t.diagnostic(JSON.stringify({
          scope: "loopback HTTP + source transport/client; synthetic generation boundary",
          method, outcome, responseStatus: hold.status,
          actualJsonConsumedAfterB: true, rejection: settled.error.code,
          aborted: false, bConfirmedAndPendingUntouched: true,
          aPendingBytesPreserved: method === "PUT" ? true : null, staleRetrySentRequests: 0,
          acceptedAWriteOwnerChecked: method === "PUT" && outcome === "success" ? true : null,
          heldForMs: Math.round(heldForMs),
        }));
      } finally {
        a?.dispose();
        b?.dispose();
        await fixture.close();
      }
    });
  }
}
