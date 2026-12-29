import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const SESSION_MIGRATION_SOURCE = "migrations/manual/20261008_revocable_sessions.sql";
export const SESSION_MIGRATION_OUTPUT = "20261008_revocable_sessions.sql";
export const SQL_MANIFEST_OUTPUT = "package-manifest.json";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function ordinaryBytes(root, relative) {
  const target = path.join(root, relative);
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 ||
      fs.realpathSync(target) !== target || !stat.size) {
    throw Error("UNSAFE_REQUIRED_MIGRATION");
  }
  return fs.readFileSync(target);
}

export function inspectSessionMigration(root) {
  const bytes = ordinaryBytes(root, SESSION_MIGRATION_SOURCE);
  return { bytes, sha256: digest(bytes) };
}

export function stageSessionMigration(snapshot, stage) {
  fs.writeFileSync(path.join(stage, SESSION_MIGRATION_OUTPUT), snapshot.bytes, { flag: "wx" });
  fs.writeFileSync(path.join(stage, SQL_MANIFEST_OUTPUT), JSON.stringify({
    version: 1,
    scope: "required manually applied session migration",
    automaticallyApplied: false,
    artifacts: [{
      path: SESSION_MIGRATION_OUTPUT,
      source: SESSION_MIGRATION_SOURCE,
      bytes: snapshot.bytes.length,
      sha256: snapshot.sha256,
    }],
  }, null, 2) + "\n", { flag: "wx" });
}

export function verifySessionMigration(root, stage, snapshot) {
  const source = ordinaryBytes(root, SESSION_MIGRATION_SOURCE);
  const shipped = ordinaryBytes(stage, SESSION_MIGRATION_OUTPUT);
  const manifest = JSON.parse(ordinaryBytes(stage, SQL_MANIFEST_OUTPUT));
  if (digest(source) !== snapshot.sha256 || digest(shipped) !== snapshot.sha256 ||
      !source.equals(shipped) || !source.equals(snapshot.bytes) ||
      manifest.version !== 1 || manifest.automaticallyApplied !== false ||
      manifest.artifacts?.length !== 1 ||
      manifest.artifacts[0].path !== SESSION_MIGRATION_OUTPUT ||
      manifest.artifacts[0].source !== SESSION_MIGRATION_SOURCE ||
      manifest.artifacts[0].sha256 !== snapshot.sha256 ||
      manifest.artifacts[0].bytes !== source.length) {
    throw Error("REQUIRED_MIGRATION_IDENTITY_MISMATCH");
  }
}
