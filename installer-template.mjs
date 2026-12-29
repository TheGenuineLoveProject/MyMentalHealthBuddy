import * as fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

// Generated payload is bound to an exact reviewed source hash. This installer
// changes only two scripts, never application data, dependencies or settings.
const PACKAGE = /* MMHB_EMBEDDED_PACKAGE */ null;
const hash = value => createHash("sha256").update(value).digest("hex");
const ALLOWED = ["scripts/runtime-package.mjs", "scripts/test-runtime-package.mjs"];
const BUILD_ANCHOR = "6c3536f15a387597f75f8b50d565ca8fb4fe222831032940144d09b0e1698c03";

function stop(message) { throw Error(message); }
function readOrdinary(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(file) !== file) stop("UNSAFE_FILE: " + file);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (opened.dev !== stat.dev || opened.ino !== stat.ino) stop("FILE_CHANGED: " + file);
    const bytes = fs.readFileSync(fd);
    const after = fs.lstatSync(file);
    if (after.dev !== stat.dev || after.ino !== stat.ino || after.size !== bytes.length || after.mtimeMs !== stat.mtimeMs) {
      stop("FILE_CHANGED: " + file);
    }
    return { bytes, sha256: hash(bytes), mode: stat.mode & 0o777 };
  } finally { fs.closeSync(fd); }
}
function directory(target) {
  const stat = fs.lstatSync(target);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(target) !== target) stop("UNSAFE_DIRECTORY: " + target);
}
function mkdirOrdinary(target) {
  try { directory(target); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    directory(path.dirname(target));
    fs.mkdirSync(target, { mode: 0o700 });
    directory(target);
  }
}
function current(root, relative) {
  if (!ALLOWED.includes(relative)) stop("UNRECOGNIZED_TARGET");
  directory(root);
  directory(path.join(root, "scripts"));
  try { return readOrdinary(path.join(root, relative)); }
  catch (error) { if (error.code === "ENOENT") return { bytes: null, sha256: null, mode: 0o644 }; throw error; }
}
function assertUnchanged(root, relative, expected) {
  if (current(root, relative).sha256 !== expected) stop("TARGET_CHANGED: " + relative);
}
function verifiedPayload() {
  if (!PACKAGE || PACKAGE.id !== "MMHB_Runtime_Roots_Fix_2026-10-10" || PACKAGE.files.length !== ALLOWED.length) {
    stop("INVALID_PACKAGE");
  }
  return PACKAGE.files.map((spec, index) => {
    if (spec.path !== ALLOWED[index] || !/^[a-f0-9]{64}$/.test(spec.after)) stop("INVALID_PAYLOAD_TARGET");
    const bytes = Buffer.from(spec.content, "base64");
    if (hash(bytes) !== spec.after) stop("PAYLOAD_INTEGRITY_FAILED: " + spec.path);
    return { ...spec, bytes };
  });
}
function parseArguments() {
  let root = process.cwd();
  let apply = false;
  let rollback;
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--apply") { if (apply) stop("DUPLICATE_OPTION"); apply = true; }
    else if (arg === "--root" && args[index + 1]) root = args[++index];
    else if (arg === "--rollback" && args[index + 1]) rollback = args[++index];
    else if (arg === "--help") {
      console.log("Usage: node MMHB_Roots_Fix.mjs [--root PROJECT] [--apply] [--rollback BACKUP]");
      console.log("Default: read-only preview. --apply edits only two scripts; --rollback previews restoration unless --apply is also given.");
      process.exit(0);
    } else stop("UNKNOWN_OR_INCOMPLETE_OPTION: " + arg);
  }
  root = path.resolve(root);
  directory(root);
  return { root, apply, rollback };
}
function snapshotName(backup, area, relative) {
  const base = path.join(backup, area);
  mkdirOrdinary(base);
  mkdirOrdinary(path.join(base, "scripts"));
  return path.join(base, relative);
}
function writeExclusive(target, bytes, mode) {
  fs.writeFileSync(target, bytes, { flag: "wx", mode });
  fs.chmodSync(target, mode);
}
function atomicRestore(root, record, backup) {
  const target = path.join(root, record.path);
  assertUnchanged(root, record.path, record.after);
  if (record.before === null) {
    // Added script is retained in backup/after before removal.
    fs.unlinkSync(target);
  } else {
    const before = readOrdinary(path.join(backup, "before", record.path));
    if (before.sha256 !== record.before) stop("BACKUP_INTEGRITY_FAILED: " + record.path);
    const temporary = path.join(backup, "restore-" + randomUUID());
    writeExclusive(temporary, before.bytes, record.beforeMode);
    fs.renameSync(temporary, target);
  }
}

function applyRepair(root, specs, apply) {
  directory(path.join(root, "scripts"));
  function assertBuildAnchor() {
    if (readOrdinary(path.join(root, "scripts/build-server.mjs")).sha256 !== BUILD_ANCHOR)
      stop("BUILD_ANCHOR_MISMATCH: apply to the reviewed packaging repair only");
  }
  assertBuildAnchor();
  const pending = [];
  let already = 0;
  for (const spec of specs) {
    const state = current(root, spec.path);
    if (state.sha256 === spec.after) {
      already++;
      console.log("ALREADY_UPDATED " + spec.path);
    }
    else if (state.sha256 === spec.before) {
      console.log((state.sha256 ? "WILL_UPDATE " : "WILL_ADD ") + spec.path);
      pending.push({ spec, state });
    } else stop("BASE_HASH_MISMATCH: " + spec.path + "; no overwrite authorized");
  }
  if (already && pending.length) stop("PARTIAL_PACKAGE_STATE_REVIEW_REQUIRED: use the original backup receipt; no files changed");
  if (!apply) { console.log("PREVIEW_ONLY: no files changed. Repeat with --apply after review."); return; }
  if (!pending.length) { console.log("ALREADY_APPLIED: both script hashes match."); return; }
  const anchor = path.join(root, "mmhb-codex-backups");
  mkdirOrdinary(anchor);
  const runtimeAnchor = path.join(anchor, "runtime-roots-fix");
  mkdirOrdinary(runtimeAnchor);
  const backup = fs.mkdtempSync(path.join(runtimeAnchor, "repair-"));
  const records = pending.map(({ spec, state }) => ({
    path: spec.path, before: state.sha256, after: spec.after, beforeMode: state.mode,
    afterMode: state.sha256 === null ? 0o644 : state.mode,
  }));
  const manifest = { format: 1, packageId: PACKAGE.id, root, entries: records };
  for (const { spec, state } of pending) {
    if (state.bytes !== null) writeExclusive(snapshotName(backup, "before", spec.path), state.bytes, 0o600);
    writeExclusive(snapshotName(backup, "after", spec.path), spec.bytes, 0o600);
    writeExclusive(snapshotName(backup, "staging", spec.path), spec.bytes, state.sha256 === null ? 0o644 : state.mode);
  }
  writeExclusive(path.join(backup, "manifest.json"), Buffer.from(JSON.stringify(manifest, null, 2) + "\n"), 0o600);
  for (const record of records) assertUnchanged(root, record.path, record.before);
  const installed = [];
  try {
    for (const record of records) {
      assertBuildAnchor();
      assertUnchanged(root, record.path, record.before);
      fs.renameSync(path.join(backup, "staging", record.path), path.join(root, record.path));
      installed.push(record);
      assertUnchanged(root, record.path, record.after);
    }
  } catch (error) {
    const failures = [];
    for (const record of installed.reverse()) {
      try { atomicRestore(root, record, backup); }
      catch (restoreError) { failures.push(record.path + ": " + restoreError.message); }
    }
    stop("APPLY_FAILED: " + error.message + "\nBackup: " + backup +
      (failures.length ? "\nRESTORATION_REVIEW_REQUIRED: " + failures.join("; ") : "\nChanged scripts were restored."));
  }
  console.log("APPLIED scripts only. Backup: " + backup);
  console.log("No dependency installation, test, application boot, SQL execution, Git commit or deployment was performed.");
}

function rollbackRepair(root, specs, requested, apply) {
  const anchor = path.join(root, "mmhb-codex-backups", "runtime-roots-fix");
  const backup = path.resolve(root, requested);
  if (path.dirname(backup) !== anchor || !/^repair-[a-zA-Z0-9_-]+$/.test(path.basename(backup))) stop("INVALID_BACKUP_PATH");
  directory(path.dirname(anchor));
  directory(anchor);
  directory(backup);
  const manifest = JSON.parse(readOrdinary(path.join(backup, "manifest.json")).bytes);
  if (manifest.format !== 1 || manifest.packageId !== PACKAGE.id || manifest.root !== root ||
      !Array.isArray(manifest.entries) || !manifest.entries.length || manifest.entries.length > specs.length) {
    stop("INVALID_BACKUP_MANIFEST");
  }
  const seen = new Set();
  const pending = [];
  for (const record of manifest.entries) {
    const spec = specs.find(candidate => candidate.path === record.path);
    if (!spec || seen.has(record.path) || record.before !== spec.before || record.after !== spec.after ||
        !Number.isInteger(record.beforeMode) || record.beforeMode < 0 || record.beforeMode > 0o777) {
      stop("INVALID_BACKUP_ENTRY");
    }
    seen.add(record.path);
    directory(path.join(backup, "after"));
    directory(path.join(backup, "after", "scripts"));
    if (readOrdinary(path.join(backup, "after", record.path)).sha256 !== record.after) stop("BACKUP_INTEGRITY_FAILED");
    if (record.before !== null) {
      directory(path.join(backup, "before"));
      directory(path.join(backup, "before", "scripts"));
      if (readOrdinary(path.join(backup, "before", record.path)).sha256 !== record.before) stop("BACKUP_INTEGRITY_FAILED");
    }
    const state = current(root, record.path);
    if (state.sha256 === record.before) console.log("ALREADY_RESTORED " + record.path);
    else if (state.sha256 === record.after) {
      pending.push(record);
      console.log("WILL_RESTORE " + record.path);
    } else stop("ROLLBACK_TARGET_CHANGED: " + record.path + "; user edits preserved");
  }
  if (!apply) { console.log("ROLLBACK_PREVIEW_ONLY: no files changed."); return; }
  for (const record of pending) assertUnchanged(root, record.path, record.after);
  for (const record of pending.reverse()) atomicRestore(root, record, backup);
  console.log("RESTORED previous helper and tests. Both versions remain recoverable in: " + backup);
  console.log("Generated dist files were NOT restored. Rebuild and requalify before any runtime or deployment.");
}

try {
  const specs = verifiedPayload();
  const args = parseArguments();
  if (args.rollback) rollbackRepair(args.root, specs, args.rollback, args.apply);
  else applyRepair(args.root, specs, args.apply);
} catch (error) {
  console.error("STOP: " + error.message);
  process.exitCode = 1;
}
