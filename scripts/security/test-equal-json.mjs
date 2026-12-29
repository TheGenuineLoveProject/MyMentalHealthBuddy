import { test } from "node:test";
import assert from "node:assert/strict";
import { equalJson } from "../../client/src/lib/equalJson.js";

test("recognizes JSONB-reordered acknowledged drafts", () => {
  assert.equal(equalJson(
    { recipient: "Fixture", content: "  café 🌿\n你好\t ", recordId: "same" },
    { recordId: "same", content: "  café 🌿\n你好\t ", recipient: "Fixture" }
  ), true);
});
test("recognizes nested object ordering without changing array order", () => {
  assert.equal(equalJson({ a: [{ x: 1, y: 2 }] }, { a: [{ y: 2, x: 1 }] }), true);
  assert.equal(equalJson([1, 2], [2, 1]), false);
});
test("does not accept newer edits or different identity as acknowledged", () => {
  const original = { recordId: "a", content: "exact\n " };
  assert.equal(equalJson(original, { ...original, content: "exact\n" }), false);
  assert.equal(equalJson(original, { ...original, recordId: "b" }), false);
});
test("preserves JSON types and key presence", () => {
  assert.equal(equalJson({ a: 1 }, { a: "1" }), false);
  assert.equal(equalJson({}, { a: null }), false);
  assert.equal(equalJson(undefined, undefined), false);
});
test("does not mutate inputs or treat special keys as prototype setters", () => {
  const a = JSON.parse('{"z":1,"__proto__":{"safe":true}}');
  const b = JSON.parse('{"__proto__":{"safe":true},"z":1}');
  const before = JSON.stringify(a);
  assert.equal(equalJson(a, b), true);
  assert.equal(JSON.stringify(a), before);
  assert.equal({}.safe, undefined);
});
