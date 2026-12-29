// Focused source regression for the account export completion boundary. This
// does not contact a server or write a real download.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const source = await readFile(process.env.MMHB_ACCOUNT_EXPORT_SOURCE ||
  new URL("../../client/src/pages/Settings.jsx", import.meta.url), "utf8");
const start = source.indexOf("  async function handleExportData()");
const end = source.indexOf("\n  const themeOptions", start);
assert.ok(start >= 0 && end > start, "Settings account-export function markers must remain reviewable.");
const functionSource = source.slice(start, end);

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function harness(download) {
  const effects = [];
  const mounted = { current: true };
  const anchor = {
    set href(value) { effects.push(["href", value]); },
    set download(value) { effects.push(["download", value]); },
    click() { effects.push(["click"]); },
  };
  const sandbox = {
    mounted,
    apiDownload: () => download.promise,
    setIsExporting: value => effects.push(["exporting", value]),
    setMessage: value => effects.push(["message", value]),
    setTimeout: callback => { effects.push(["timer"]); callback(); },
    Date,
    window: { URL: {
      createObjectURL(blob) { effects.push(["object-url", blob]); return "blob:synthetic"; },
      revokeObjectURL(url) { effects.push(["revoke", url]); },
    } },
    document: {
      createElement() { return anchor; },
      body: {
        appendChild() { effects.push(["append"]); },
        removeChild() { effects.push(["remove"]); },
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(`${functionSource}\nglobalThis.handleExportData = handleExportData;`, sandbox);
  return { ...sandbox, effects };
}

test("delivered A export after identity unmount cannot create or click a download", async () => {
  const download = deferred();
  const h = harness(download);
  const pending = h.handleExportData();
  h.mounted.current = false;
  download.resolve({ blob: new Blob(["synthetic A private export"]) });
  await pending;
  assert.deepEqual(h.effects, [["exporting", true]]);
});

test("generation-fenced rejection after identity switch has no stale UI or download side effect", async () => {
  const download = deferred();
  const h = harness(download);
  const pending = h.handleExportData();
  h.mounted.current = false;
  download.reject(new Error("The account session changed."));
  await pending;
  assert.deepEqual(h.effects, [["exporting", true]]);
});

test("current-session confirmed export still downloads and reports success", async () => {
  const download = deferred();
  const h = harness(download);
  const pending = h.handleExportData();
  download.resolve({ blob: new Blob(["synthetic current export"]) });
  await pending;
  assert.equal(h.effects.filter(([type]) => type === "click").length, 1);
  assert.ok(h.effects.some(([type, value]) => type === "message" && /exported successfully/i.test(value)));
  assert.deepEqual(h.effects.at(-1), ["exporting", false]);
});
