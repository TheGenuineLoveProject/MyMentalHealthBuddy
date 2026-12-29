import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function fixture() {
  const constructions = [], requests = [];
  class StubOpenAI {
    constructor(options) {
      constructions.push(options);
      this.chat = { completions: { create: async input => {
        requests.push(input); return { choices: [{ message: { content: "synthetic fixture" } }] };
      } } };
    }
  }
  const context = vm.createContext({});
  const mod = new vm.SourceTextModule(await readFile(new URL("../ai/lazyOpenAI.mjs", import.meta.url), "utf8"), { context });
  await mod.link(() => new vm.SyntheticModule(["default"], function () {
    this.setExport("default", StubOpenAI);
  }, { context }));
  await mod.evaluate();
  return { ...mod.namespace, constructions, requests };
}
test("import and missing credentials perform no construction or outbound operation", async () => {
  const f = await fixture();
  const get = f.createLazyOpenAI(() => ({ apiKey: undefined }));
  assert.equal(get(), null); assert.equal(get(), null);
  assert.equal(f.constructions.length, 0); assert.equal(f.requests.length, 0);
});
test("credential-present client remains lazy, cached and retains options", async () => {
  const f = await fixture();
  const options = { apiKey: "synthetic-only", baseURL: "http://127.0.0.1:1" };
  const get = f.createLazyOpenAI(() => options);
  assert.equal(f.constructions.length, 0);
  const client = get();
  assert.equal(get(), client); assert.equal(f.constructions.length, 1);
  assert.equal(f.constructions[0], options); assert.equal(f.requests.length, 0);
  await client.chat.completions.create({ model: "synthetic", messages: [] });
  assert.equal(f.requests.length, 1);
});
test("removing credentials does not return a cached authorized client", async () => {
  const f = await fixture(); let key = "synthetic";
  const get = f.createLazyOpenAI(() => ({ apiKey: key }));
  assert.ok(get()); key = undefined; assert.equal(get(), null);
});
test("missing provider response is explicit 503 without successful content", async () => {
  const f = await fixture();
  const res = { status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } };
  f.providerUnavailable(res);
  assert.equal(res.code, 503); assert.equal(res.body.ok, false);
  assert.equal(res.body.code, "AI_PROVIDER_UNAVAILABLE");
  assert.equal(res.body.reflection, undefined);
});
test("all six admin provider operations enforce availability after authorization", async () => {
  const source = await readFile(new URL("../routes/admin-social-studio.mjs", import.meta.url), "utf8");
  const routes = source.split("\n").filter(line => line.startsWith("router.post(") && line.includes("requireProvider"));
  assert.equal(routes.length, 6);
  assert.ok(routes.every(line => /requireAuth, requireAdmin, \w+, requireProvider/.test(line)));
  assert.equal((source.match(/req\.aiProvider\./g) || []).length, 6);
  assert.ok(!source.includes("new OpenAI"));
});
test("mirror missing/failing provider cannot return local fallback success", async () => {
  const source = await readFile(new URL("../routes/mirror.mjs", import.meta.url), "utf8");
  assert.ok(source.includes("if (!getOpenAIClient()) return providerUnavailable(res)"));
  assert.ok(source.includes("if (!aiResult?.reflection) return providerUnavailable(res)"));
  assert.ok(!source.includes("new OpenAI"));
});
test("awareness reports unavailable optional reasoning rather than a completed LLM layer", async () => {
  const source = await readFile(new URL("../awareness/detection/pipeline.mjs", import.meta.url), "utf8");
  assert.ok(source.includes("if (!openai) return null"));
  assert.ok(source.includes('status: layer3 ? "completed" : runLayer3 ? "unavailable" : "not_requested"'));
  assert.ok(source.includes("ran: !!layer3"));
});
