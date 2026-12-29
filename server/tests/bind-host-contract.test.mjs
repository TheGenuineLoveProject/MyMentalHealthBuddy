import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../app.mjs", import.meta.url), "utf8");

test("initial and retry listeners share the single host setting", () => {
  assert.equal((source.match(/const BIND_HOST\s*=/g) || []).length, 1);
  const calls = [...source.matchAll(/\b(?:app|server)\.listen\(([^)]*)\)/g)];
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => call[1]), ["PORT, BIND_HOST", "PORT, BIND_HOST"]);
});

for (const [name, env, expected] of [
  ["absent setting preserves deployment default", {}, "0.0.0.0"],
  ["explicit loopback applies to both listener paths", { BIND_HOST: "127.0.0.1" }, "127.0.0.1"],
  ["empty setting preserves default", { BIND_HOST: "" }, "0.0.0.0"],
]) {
  test(name, () => {
    const declaration = source.match(/^const BIND_HOST = .+;$/m)?.[0];
    assert.ok(declaration);
    const calls = [];
    const context = vm.createContext({
      process: { env }, PORT: 54321,
      app: { listen: (...args) => { calls.push(args); return context.server; } },
      server: { listen: (...args) => calls.push(args) },
    });
    const initial = source.match(/app\.listen\([^)]*\)/)?.[0];
    const retry = source.match(/server\.listen\([^)]*\)/)?.[0];
    vm.runInContext(`${declaration}\n${initial};\n${retry};`, context);
    assert.deepEqual(calls, [[54321, expected], [54321, expected]]);
  });
}
