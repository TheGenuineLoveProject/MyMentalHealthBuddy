import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  inspectSessionMigration, stageSessionMigration, verifySessionMigration,
  SESSION_MIGRATION_SOURCE, SESSION_MIGRATION_OUTPUT, SQL_MANIFEST_OUTPUT,
} from "./session-migration-package.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function fixture(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mmhb-package-contract-"));
  try {
    const source = path.join(tmp, "source"), stage = path.join(tmp, "stage");
    fs.mkdirSync(path.join(source, "migrations/manual"), { recursive: true });
    fs.mkdirSync(stage);
    fs.copyFileSync(path.join(root, SESSION_MIGRATION_SOURCE), path.join(source, SESSION_MIGRATION_SOURCE));
    fn(source, stage);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
test("required migration is byte identical, manifest-bound and alongside canonical runtime data", () => fixture((source, stage) => {
  const snapshot = inspectSessionMigration(source);
  assert.equal(snapshot.sha256, "d66927c4463a55a25959f94d364b8286f2b21a3f4e1352cb7f4208689a7e013c");
  stageSessionMigration(snapshot, stage);
  verifySessionMigration(source, stage, snapshot);
  assert.deepEqual(fs.readFileSync(path.join(stage, SESSION_MIGRATION_OUTPUT)), snapshot.bytes);
  assert.equal(JSON.parse(fs.readFileSync(path.join(stage, SQL_MANIFEST_OUTPUT))).artifacts[0].sha256, snapshot.sha256);
}));
test("absent source fails closed", () => fixture((source) => {
  fs.unlinkSync(path.join(source, SESSION_MIGRATION_SOURCE));
  assert.throws(() => inspectSessionMigration(source));
}));
test("source changed after snapshot fails closed", () => fixture((source, stage) => {
  const snapshot = inspectSessionMigration(source);
  stageSessionMigration(snapshot, stage);
  fs.appendFileSync(path.join(source, SESSION_MIGRATION_SOURCE), "\n-- altered\n");
  assert.throws(() => verifySessionMigration(source, stage, snapshot), /IDENTITY_MISMATCH/);
}));
test("staged migration tampering fails closed", () => fixture((source, stage) => {
  const snapshot = inspectSessionMigration(source);
  stageSessionMigration(snapshot, stage);
  fs.appendFileSync(path.join(stage, SESSION_MIGRATION_OUTPUT), "\n-- altered\n");
  assert.throws(() => verifySessionMigration(source, stage, snapshot), /IDENTITY_MISMATCH/);
}));
test("absent or altered manifest fails closed", () => fixture((source, stage) => {
  const snapshot = inspectSessionMigration(source);
  stageSessionMigration(snapshot, stage);
  fs.writeFileSync(path.join(stage, SQL_MANIFEST_OUTPUT), '{"version":1,"artifacts":[]}');
  assert.throws(() => verifySessionMigration(source, stage, snapshot), /IDENTITY_MISMATCH/);
  fs.unlinkSync(path.join(stage, SQL_MANIFEST_OUTPUT));
  assert.throws(() => verifySessionMigration(source, stage, snapshot));
}));
test("build stages and verifies required migration before installation", () => {
  const source = fs.readFileSync(path.join(root, "scripts/build-server.mjs"), "utf8");
  assert.ok(source.indexOf("const sessionMigration = inspectSessionMigration(ROOT)") < source.indexOf("await build("));
  assert.ok(source.indexOf("verifySessionMigration(ROOT, stage, sessionMigration)") <
    source.indexOf("try { installStagedOutputs(stage); }"));
  assert.ok(source.includes("SESSION_MIGRATION_OUTPUT, SQL_MANIFEST_OUTPUT]"));
});
if (process.env.MMHB_PACKAGE_CONTRACT_DIST) {
  test("actual built package contains the source-identical manifest-bound migration", () => {
    verifySessionMigration(root, path.resolve(process.env.MMHB_PACKAGE_CONTRACT_DIST), inspectSessionMigration(root));
  });
}
