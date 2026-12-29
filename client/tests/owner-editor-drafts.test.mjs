import {test} from "node:test";
import assert from "node:assert/strict";

function storage(initial = {}) {
  const bytes = new Map(Object.entries(initial));
  return {get length() { return bytes.size; }, key: i => [...bytes.keys()][i] ?? null,
    getItem: key => bytes.get(key) ?? null, setItem: (key,value) => bytes.set(key,value), bytes};
}
const owner = "a02915fe-d966-47bb-83c2-ae9b64701dca";
function tab(sessionStorage = storage(), type = "navigate") {
  return {sessionStorage, performance: {getEntriesByType: () => [{type}]}};
}

test("editor drafts retain independent tab bytes, including cloned-tab session metadata and reload", async () => {
  const local = storage({"gratitude_entries": "unowned original bytes"});
  const firstTab = tab();
  globalThis.window = firstTab;
  const first = await import("../src/lib/ownerDraft.js?test=first-tab");
  first.writeOwnerDraft(local, owner, "account:field:GratitudeJar/newGratitude", "first full text", 3);
  const firstKey = first.draftKey(owner, "account:field:GratitudeJar/newGratitude");
  const copiedTab = tab(storage(Object.fromEntries(firstTab.sessionStorage.bytes)));
  globalThis.window = copiedTab;
  const second = await import("../src/lib/ownerDraft.js?test=cloned-tab");
  second.writeOwnerDraft(local, owner, "account:field:GratitudeJar/newGratitude", "second full text", 3);
  assert.notEqual(second.draftKey(owner, "account:field:GratitudeJar/newGratitude"), firstKey);
  assert.equal(first.readOwnerDraft(local, owner, "account:field:GratitudeJar/newGratitude").value, "first full text");
  assert.equal(second.readOwnerDraft(local, owner, "account:field:GratitudeJar/newGratitude").value, "second full text");
  assert.equal(second.listOwnerDrafts(local, "different-owner").length, 0);
  assert.equal(local.getItem("gratitude_entries"), "unowned original bytes");
  globalThis.window = tab(firstTab.sessionStorage, "reload");
  const reloaded = await import("../src/lib/ownerDraft.js?test=reloaded-tab");
  assert.equal(reloaded.readOwnerDraft(local, owner, "account:field:GratitudeJar/newGratitude").value, "first full text");
  assert.equal(reloaded.listOwnerDrafts(local, owner).length, 2);
  delete globalThis.window;
});

test("corrupt owner working bytes are preserved, and competing versions require explicit choice", async () => {
  const local = storage();
  globalThis.window = tab();
  const first = await import("../src/lib/ownerDraft.js?test=choice-first");
  first.writeOwnerDraft(local, owner, "example", "one", 1);
  globalThis.window = tab();
  const second = await import("../src/lib/ownerDraft.js?test=choice-second");
  second.writeOwnerDraft(local, owner, "example", "two", 1);
  globalThis.window = tab();
  const third = await import("../src/lib/ownerDraft.js?test=choice-third");
  assert.throws(() => third.readOwnerDraft(local, owner, "example"), /Multiple account working versions/);
  const key = third.draftKey(owner, "example");
  local.setItem(key, "{original corrupt bytes");
  assert.throws(() => third.readOwnerDraft(local, owner, "example"));
  assert.equal(local.getItem(key), "{original corrupt bytes");
  assert.equal(third.listOwnerDrafts(local, owner).find(item => item.key === key).raw, "{original corrupt bytes");
  delete globalThis.window;
});
