// Imported only by the guarded disposable-PostgreSQL fixture.
export function registerPrivateHistoryCases({ test, expect, request, pool, jwt, crypto, app, application, getUserId, fixtureToken }) {
  const token = fixtureToken;
  const op = (payload, expectedRevision = 0) => ({ operationId: crypto.randomUUID(), expectedRevision, payload });
  const call = async (method, kind, body, credential = token(), target = app) =>
    request(target)[method](`/api/private-history${kind === null ? "" : "/" + encodeURIComponent(kind)}`)
      .set("Authorization", `Bearer ${await credential}`).send(body);

  test("existing account history supports full reopen, conditional edit/delete, ownership denial and gratitude retries", async () => {
    const owner = await token(), other = await token(crypto.randomUUID());
    const body = { id: crypto.randomUUID(), prompt: "Synthetic gratitude", response: "  exact full text\n".repeat(400) };
    const saved = await Promise.all([1, 2].map(() => request(app).post("/api/gratitude").set("Authorization", `Bearer ${owner}`).send(body)));
    expect(saved.map(r => r.status)).toEqual([201, 201]);
    expect(saved[0].body).toEqual(saved[1].body);
    const path = `/api/owned-history/gratitude/${body.id}`;
    const read = await request(app).get(path).set("Authorization", `Bearer ${owner}`);
    expect(read.body.item.response).toBe(body.response);
    expect((await request(app).get(path).set("Authorization", `Bearer ${other}`)).status).toBe(404);
    for (const method of ["patch", "delete"]) {
      expect((await request(app)[method](path).set("Authorization", `Bearer ${other}`).send({ expectedVersion: read.body.item.version, changes: { response: "forbidden" } })).status).toBe(404);
    }
    const changed = await request(app).patch(path).set("Authorization", `Bearer ${owner}`)
      .send({ expectedVersion: read.body.item.version, changes: { response: "  edited\n " } });
    expect(changed.status).toBe(200);
    expect(changed.body.item.response).toBe("  edited\n ");
    expect((await request(app).delete(path).set("Authorization", `Bearer ${owner}`).send({ expectedVersion: read.body.item.version })).status).toBe(409);
    expect((await request(app).patch(path).set("Authorization", `Bearer ${owner}`).send({ expectedVersion: changed.body.item.version, changes: { user_id: crypto.randomUUID() } })).status).toBe(400);
    expect((await request(app).delete(path).set("Authorization", `Bearer ${owner}`).send({ expectedVersion: changed.body.item.version })).status).toBe(200);
    expect((await request(app).get(path).set("Authorization", `Bearer ${owner}`)).status).toBe(404);
  });

  test("tool creates preserve full text and deduplicate exact stable-ID retries without owner transfer", async () => {
    const owner = await token(), other = await token(crypto.randomUUID());
    for (const [kind, fields] of [
      ["grief-letter", { content: "  Synthetic grief letter\n ".repeat(50), recipient: "Synthetic" }],
      ["meaning-map", { answers: { one: " full\n" }, coreValues: ["care"], meaningStatement: " full meaning\n " }],
      ["weekly-reflection", { answers: { highlight: " full answer\n " }, weekRange: "Synthetic week" }],
      ["challenge-progress", { progress: { day: 5, notes: "  exact\n " } }],
    ]) {
      const body = { id: crypto.randomUUID(), ...fields };
      const post = (credential = owner, input = body) => request(app).post(`/api/wellness-tools/${kind}`).set("Authorization", `Bearer ${credential}`).send(input);
      const pair = await Promise.all([post(), post()]);
      expect(pair.map(r => r.status)).toEqual([201, 201]);
      expect(pair[0].body.data).toEqual(pair[1].body.data);
      expect(pair[0].body.data.id).toBe(body.id);
      expect((await post(other)).status).toBe(409);
      const reopened = await request(app).get(`/api/owned-history/${kind}/${body.id}`).set("Authorization", `Bearer ${owner}`);
      expect(reopened.status).toBe(200);
      expect(reopened.body.item.text).toBe(pair[0].body.data.text);
    }
  });

  test("private history isolates owners, persists complete documents, and supports exact retry across app restarts", async () => {
    const owner = await token(), other = await token(crypto.randomUUID());
    const body = op({ text: "  synthetic private text\n".repeat(2000), selectedId: "immutable-record" });
    const saved = await Promise.all([call("put", "tool:gratitude", body, owner), call("put", "tool:gratitude", body, owner)]);
    expect(saved.map(r => r.status)).toEqual([200, 200]);
    expect(saved[0].body).toEqual(saved[1].body);
    expect(saved[0].body.item.user_id).toBe(getUserId());
    expect(saved[0].body.item.payload).toEqual(body.payload);
    expect((await pool.query("SELECT count(*) FROM private_history_items")).rows[0].count).toBe("1");
    expect((await pool.query("SELECT count(*) FROM private_history_operations")).rows[0].count).toBe("1");
    const reopened = await call("get", "tool:gratitude", undefined, owner, application());
    expect(reopened.body.item.payload).toEqual(body.payload);
    expect(reopened.headers["cache-control"]).toBe("no-store");
    expect((await call("get", "tool:gratitude", undefined, other)).body.item).toBeNull();
    expect((await call("get", null, undefined, other)).body.items).toEqual([]);
    // An identical slot name on another account is independent, not a transfer.
    const otherSave = await call("put", "tool:gratitude", op({ text: "other" }), other);
    expect(otherSave.body.item.id).not.toBe(saved[0].body.item.id);
    expect((await call("get", "tool:gratitude", undefined, owner)).body.item.payload).toEqual(body.payload);
    const guests = await Promise.all(["get", "put", "delete"].map(method =>
      request(app)[method]("/api/private-history/tool:gratitude").send(body)));
    expect(guests.every(r => [401, 403].includes(r.status))).toBe(true);
  });

  test("private history enforces compare-and-swap edits, stable IDs, operation conflicts and tombstone revisions", async () => {
    const first = await call("put", "draft:reflection", op({ text: "first" }));
    const id = first.body.item.id;
    const edits = await Promise.all([
      call("put", "draft:reflection", op({ text: "tab one" }, 1)),
      call("put", "draft:reflection", op({ text: "tab two" }, 1)),
    ]);
    expect(edits.map(r => r.status).sort()).toEqual([200, 409]);
    expect(edits.find(r => r.status === 200).body.item.id).toBe(id);
    expect(edits.find(r => r.status === 409).body.item.revision).toBe(2);
    const removal = op(undefined, 2);
    const deleted = await call("delete", "draft:reflection", removal);
    expect(deleted.body.item.deleted_at).toBeTruthy();
    expect(deleted.body.item.payload).toBeNull();
    expect(deleted.body.item.revision).toBe(3);
    expect((await call("delete", "draft:reflection", removal)).body).toEqual(deleted.body);
    expect((await call("put", "draft:reflection", { ...removal, payload: "different" })).status).toBe(409);
    expect((await call("put", "draft:reflection", op("stale", 2))).status).toBe(409);
    const restored = await call("put", "draft:reflection", op({ text: "deliberately recreated" }, 3));
    expect(restored.body.item.id).toBe(id);
    expect(restored.body.item.deleted_at).toBeNull();
    expect(restored.body.item.revision).toBe(4);
  });

  test("private-history transaction failures retain both original content and reusable operation ID", async () => {
    const first = await call("put", "progress:weekly", op({ steps: [1], text: "full draft" }));
    const update = op({ steps: [1, 2], text: "full draft" }, 1);
    await pool.query(`CREATE OR REPLACE FUNCTION reject_private_operation() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic outage'; END $$`);
    await pool.query(`CREATE TRIGGER private_operation_failure BEFORE INSERT ON private_history_operations
      FOR EACH ROW EXECUTE FUNCTION reject_private_operation()`);
    try {
      expect((await call("put", "progress:weekly", update)).status).toBe(503);
      expect((await call("get", "progress:weekly")).body.item).toEqual(first.body.item);
      expect((await pool.query("SELECT count(*) FROM private_history_operations")).rows[0].count).toBe("1");
    } finally {
      await pool.query("DROP TRIGGER private_operation_failure ON private_history_operations");
    }
    const retry = await call("put", "progress:weekly", update);
    expect(retry.status).toBe(200);
    expect(retry.body.item.payload.steps).toEqual([1, 2]);
    expect(retry.body.item.revision).toBe(2);
  });

  test("additive-store rollback mode preserves old and new data without permitting writes", async () => {
    const before = await pool.query("SELECT id,email,password_hash FROM users ORDER BY id");
    const saved = await call("put", "tool:rollback", op({ text: "retained" }));
    const readOnly = application();
    readOnly.set("privateHistoryReadOnly", true);
    expect((await call("put", "tool:rollback", op("must not write", 1), token(), readOnly)).status).toBe(503);
    expect((await call("delete", "tool:rollback", op(undefined, 1), token(), readOnly)).status).toBe(503);
    expect((await call("get", "tool:rollback", undefined, token(), readOnly)).body.item).toEqual(saved.body.item);
    expect((await pool.query("SELECT id,email,password_hash FROM users ORDER BY id")).rows).toEqual(before.rows);
    const newApp = application();
    expect((await call("put", "tool:rollback", op("resumed", 1), token(), newApp)).body.item.revision).toBe(2);
  });

  test("private history rejects client owner/revision injection and paginates full records without truncation", async () => {
    expect((await call("put", "tool:bad", { ...op("test"), user_id: crypto.randomUUID() })).status).toBe(400);
    expect((await call("put", "tool:bad", op("test", -1))).status).toBe(400);
    expect((await call("put", "tool:bad", { ...op("test"), operationId: "no" })).status).toBe(400);
    for (let n = 0; n < 101; n++) {
      await pool.query("INSERT INTO private_history_items(user_id,tool_kind,payload) VALUES($1,$2,$3)",
        [getUserId(), `tool:page:${String(n).padStart(3, "0")}`, JSON.stringify({ n })]);
    }
    const page = await call("get", null);
    expect(page.body.items).toHaveLength(100);
    expect(page.body.nextOffset).toBe(100);
    const rest = await request(app).get("/api/private-history?offset=100").set("Authorization", `Bearer ${await token()}`);
    expect(rest.body.items).toHaveLength(1);
    expect(rest.body.nextOffset).toBeNull();
  });
}
