import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, readFile, writeFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import ts from "typescript";

function storage() {
  const bytes = new Map();
  return {get length() {return bytes.size;}, key: i => [...bytes.keys()][i] ?? null,
    getItem: key => bytes.get(key) ?? null, setItem: (key,value) => bytes.set(key,value), bytes};
}
async function fixture(t, payload) {
  const directory = await mkdtemp(join(tmpdir(), "private-account-documents-"));
  await writeFile(join(directory, "package.json"), '{"type":"module"}');
  for (const name of ["accountDocument", "retainedEntry"]) {
    const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8");
    const compiled = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022}}).outputText;
    await writeFile(join(directory, `${name}.js`), compiled.replace(/from "(\.\/[^"]+)"/g, 'from "$1.js"'));
  }
  for (const name of ["privateHistoryClient", "ownerDraft"])
    await writeFile(join(directory, `${name}.js`), await readFile(new URL(`../src/lib/${name}.js`, import.meta.url)));
  const runtime = await import(pathToFileURL(join(directory, "privateHistoryClient.js")));
  const document = await import(pathToFileURL(join(directory, "accountDocument.js")));
  const identity = await import(pathToFileURL(join(directory, "retainedEntry.js")));
  const drafts = await import(pathToFileURL(join(directory, "ownerDraft.js")));
  globalThis.window = {localStorage: storage(), sessionStorage: storage(), performance: {getEntriesByType: () => [{type:"navigate"}]}};
  let current = {id:"synthetic-document", user_id:"a02915fe-d966-47bb-83c2-ae9b64701dca", tool_kind:"account:example", payload, revision:4, deleted_at:null};
  const writes = [];
  const client = {owner:current.user_id, ready:true, assertActive(){}, draftWarning(){}, get items(){return [current];}, peek(){return current.payload;}, revision(){return current.revision;},
    async write(kind, next, method, expected) {
      writes.push({kind, next, method, expected});
      if (expected !== current.revision) throw new Error("revision conflict");
      current = {...current, payload:next, revision:current.revision+1}; return current;
    }};
  runtime.setPrivateHistoryRuntime(client);
  t.after(async () => {runtime.setPrivateHistoryRuntime(null); delete globalThis.window; await rm(directory, {recursive:true, force:true});});
  return {client, document, identity, drafts, writes, get current(){return current;}, replace(next){current=next;}};
}

test("account helper snapshots cannot phantom-confirm mutations and stale object saves do not rebase", async t => {
  const f = await fixture(t, {text:"confirmed full text", nested:{notes:["original"]}});
  const working = f.document.readAccountDocument("example", {});
  working.nested.notes.push("unconfirmed edit");
  assert.deepEqual(f.current.payload.nested.notes, ["original"]);
  f.replace({...f.current, payload:{text:"other tab confirmed full text"}, revision:5});
  await assert.rejects(f.document.writeAccountDocument("example", working), /revision conflict/);
  assert.equal(f.writes[0].expected, 4);
  assert.equal(f.current.payload.text, "other tab confirmed full text");
  assert.equal(f.writes[0].next.__accountHistoryRevision, undefined);
});

test("retained logical entry ID reconciles a global acknowledgement without a second mutation", async t => {
  const f = await fixture(t, []);
  const entry = f.identity.retainAccountEntry("example", {id:"first-id", text:"complete working text", timestamp:"first-time"});
  f.replace({...f.current, payload:[f.document.prepare(entry)], revision:5});
  const retry = f.identity.retainAccountEntry("example", {id:"new-id-from-render", text:"complete working text", timestamp:"later-time"});
  assert.equal(retry.id, "first-id");
  assert.equal(retry.timestamp, "first-time");
  await f.document.writeAccountDocument("example", [retry]);
  assert.equal(f.writes.length, 0);
  assert.equal(f.current.payload.length, 1);
  const held = f.drafts.readOwnerDraft(window.localStorage, f.client.owner, "entry-attempt:example", true);
  assert.deepEqual(held.value, []);
});
