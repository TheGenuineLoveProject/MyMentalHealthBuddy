// No network, database connection, environment secrets or app boot.
// Run: node --experimental-vm-modules --test server/tests/product-claims-source.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function fixture({ price = 0, status = "published", fault } = {}) {
  const routes = [];
  const fields = ["id", "title", "slug", "description", "longDescription", "type",
    "price", "coverImage", "previewUrl", "status", "featured", "category", "tags",
    "createdAt", "downloadUrl", "authorId", "salesCount", "productId", "userId"];
  const products = Object.fromEntries(fields.map(k => [k, k]));
  const purchases = { ...products };
  let state = { product: { id: "p", slug: "test", price, status, downloadUrl: "PRIVATE",
    authorId: "PRIVATE_AUTHOR", salesCount: 0 }, claims: [] };
  let locked = false;
  let queue = Promise.resolve();
  const projections = [];
  const eq = (key, value) => row => row[key] === value;
  const and = (...checks) => row => checks.every(check => check(row));
  function executor(getState) {
    return {
      select(projection) {
        let table, predicate = () => true, limit = Infinity;
        const query = {
          from(t) { table = t; return query; },
          where(p) { predicate = p; return query; },
          limit(n) { limit = n; return query; },
          orderBy() { return query; },
          for(mode) { assert.equal(mode, "update"); locked = true; return query; },
          then(resolve, reject) {
            try {
              if (table === purchases) assert.equal(locked, true);
              if (projection) projections.push(Object.keys(projection));
              const rows = (table === products ? [getState().product] : getState().claims)
                .filter(predicate).slice(0, limit)
                .map(row => projection
                  ? Object.fromEntries(Object.keys(projection).map(k => [k, row[k]]))
                  : { ...row });
              return Promise.resolve(rows).then(resolve, reject);
            } catch (error) { return Promise.reject(error).then(resolve, reject); }
          },
        };
        return query;
      },
      insert() {
        return { values(values) { return { async returning() {
          assert.equal(locked, true);
          if (fault === "insert") throw new Error("synthetic insert failure");
          const row = { id: `claim-${getState().claims.length}`, ...values };
          getState().claims.push(row);
          return [row];
        } }; } };
      },
      update() {
        return { set() { return { where() { return { async returning() {
          if (fault === "counter") throw new Error("synthetic counter failure");
          if (fault === "missing-counter") return [];
          getState().product.salesCount++;
          return [{ id: "p" }];
        } }; } }; } };
      },
    };
  }
  const db = {
    ...executor(() => state),
    transaction(callback) {
      const pending = queue.then(async () => {
        const draft = structuredClone(state);
        locked = false;
        const result = await callback(executor(() => draft));
        if (fault === "commit") throw new Error("synthetic commit failure");
        state = draft;
        return result;
      });
      queue = pending.catch(() => {});
      return pending;
    },
  };
  const router = Object.fromEntries(["get", "post", "patch", "delete"].map(method =>
    [method, (path, ...handlers) => routes.push({ method, path, handlers })]));
  const auth = () => {};
  const mocks = {
    express: { default: { Router: () => router } },
    crypto: { randomUUID: () => "synthetic" },
    "../db/connection.mjs": { db },
    "../../shared/schema.mjs": { digitalProducts: products, productPurchases: purchases },
    "drizzle-orm": { eq, and, desc: x => x, sql: () => "increment" },
    "../middleware/auth.mjs": { requireAuth: auth, requireAdmin: auth },
    "../utils/logger.mjs": { logger: { error() {} } },
  };
  const context = vm.createContext({});
  const module = new vm.SourceTextModule(
    await readFile(new URL("../routes/products.mjs", import.meta.url), "utf8"), { context });
  await module.link(async spec => {
    if (spec === "../utils/response.mjs") {
      const response = new vm.SourceTextModule(
        await readFile(new URL("../utils/response.mjs", import.meta.url), "utf8"), { context });
      await response.link(() => synthetic(mocks["../utils/logger.mjs"]));
      return response;
    }
    assert.ok(mocks[spec], `Unapproved import: ${spec}`);
    return synthetic(mocks[spec]);
  });
  function synthetic(exports) {
    return new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
    }, { context });
  }
  await module.evaluate();
  async function request(method, path, user = "A", body = {}) {
    const route = routes.find(r => r.method === method && r.path === path);
    if (method === "post") assert.equal(route.handlers[0], auth);
    const res = { statusCode: 200, status(n) { this.statusCode = n; return this; },
      json(value) { this.body = value; return this; } };
    await route.handlers.at(-1)({ params: { id: "p", slug: "test" },
      dbUserId: user, body }, res);
    return res;
  }
  return { request, projections, state: () => state };
}

test("all public reads explicitly exclude private fields", async () => {
  const f = await fixture();
  for (const path of ["/public", "/:id", "/slug/:slug"]) {
    const r = await f.request("get", path);
    assert.equal(r.statusCode, 200);
    assert.ok(!JSON.stringify(r.body).includes("PRIVATE"));
  }
  assert.equal(f.projections.length, 3);
  for (const keys of f.projections) {
    assert.ok(keys.includes("title"));
    for (const key of ["downloadUrl", "authorId", "paymentMethod", "transactionId"])
      assert.ok(!keys.includes(key));
  }
});

test("paid, negative-price and unpublished claims cannot write or deliver", async () => {
  for (const options of [{ price: 100 }, { price: -1 }, { status: "draft" },
    { status: "archived" }]) {
    const f = await fixture(options);
    const r = await f.request("post", "/:id/purchase", "A", { transactionId: "forged" });
    assert.ok([403, 404].includes(r.statusCode));
    assert.ok(!JSON.stringify(r.body).includes("PRIVATE"));
    assert.equal(f.state().claims.length, 0);
    assert.equal(f.state().product.salesCount, 0);
  }
});

test("free claim ignores payment assertions, repeats reuse claim, accounts stay distinct", async () => {
  const f = await fixture();
  const first = await f.request("post", "/:id/purchase", "A",
    { paymentMethod: "card", transactionId: "forged", userId: "B" });
  assert.equal(first.statusCode, 201);
  assert.equal(first.body.data.downloadUrl, "PRIVATE");
  const repeat = await f.request("post", "/:id/purchase");
  assert.equal(repeat.statusCode, 200);
  assert.equal(repeat.body.data.purchase.id, first.body.data.purchase.id);
  assert.equal(f.state().claims[0].userId, "A");
  assert.equal(f.state().claims[0].transactionId, null);
  assert.equal(f.state().claims[0].paymentMethod, null);
  assert.equal(f.state().product.salesCount, 1);
  assert.equal((await f.request("post", "/:id/purchase", "B")).statusCode, 201);
  assert.equal(f.state().product.salesCount, 2);
});

test("serialized overlapping retries create only one claim", async () => {
  const f = await fixture();
  const replies = await Promise.all(Array.from({ length: 4 }, () =>
    f.request("post", "/:id/purchase")));
  assert.deepEqual(replies.map(r => r.statusCode), [201, 200, 200, 200]);
  assert.equal(f.state().claims.length, 1);
  assert.equal(f.state().product.salesCount, 1);
});

test("insert, counter and commit failures return no delivery and leave no partial mock state", async () => {
  for (const fault of ["insert", "counter", "missing-counter", "commit"]) {
    const f = await fixture({ fault });
    const r = await f.request("post", "/:id/purchase");
    assert.equal(r.statusCode, 503);
    assert.match(r.body.message, /retry/i);
    assert.ok(!JSON.stringify(r.body).includes("PRIVATE"));
    assert.equal(f.state().claims.length, 0);
    assert.equal(f.state().product.salesCount, 0);
  }
});

test("missing verified account cannot claim", async () => {
  const f = await fixture();
  assert.equal((await f.request("post", "/:id/purchase", null)).statusCode, 401);
  assert.equal(f.state().claims.length, 0);
});
