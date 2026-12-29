import * as fs from "node:fs";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectRuntimePackages, copyRuntimePackages } from "./runtime-package.mjs";
import {
  inspectSessionMigration, stageSessionMigration, verifySessionMigration,
  SESSION_MIGRATION_OUTPUT, SQL_MANIFEST_OUTPUT,
} from "./session-migration-package.mjs";

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const DIST = path.join(ROOT, "dist");
const EXTERNAL = ["pg-native", "pg-cloudflare", "bufferutil", "utf-8-validate", "bcrypt"];
const FILE_OUTPUTS = ["server.mjs", "schema.canonical.sql", SESSION_MIGRATION_OUTPUT, SQL_MANIFEST_OUTPUT];
const OUTPUTS = [...FILE_OUTPUTS, "client/dist", "node_modules"];

// A pnpm store link is not automatically trusted. The runtime collector binds
// each physical package to the expected npm-lock location, identity, dependency
// metadata and a contained file snapshot. Copying never runs package code.
// The application entry point is bundled, not executed; this build does not
// connect to a database, run SQL, install dependencies, or start the server.
function inspectOrdinary(target, expected, allowMissing = false) {
  let stat;
  try { stat = fs.lstatSync(target); }
  catch (error) {
    if (allowMissing && error.code === "ENOENT") return false;
    throw error;
  }
  if (stat.isSymbolicLink() || fs.realpathSync(target) !== target ||
      (expected === "directory" ? !stat.isDirectory() : !stat.isFile())) {
    throw Error("UNSAFE_BUILD_PATH: " + path.relative(ROOT, target));
  }
  return true;
}

function validateOutputPaths() {
  if (!inspectOrdinary(DIST, "directory", true)) return;
  inspectOrdinary(path.join(DIST, "client"), "directory", true);
  for (const relative of OUTPUTS) {
    inspectOrdinary(path.join(DIST, relative),
      FILE_OUTPUTS.includes(relative) ? "file" : "directory", true);
  }
}

function copyFrontend(source, destination) {
  inspectOrdinary(source, "directory");
  fs.cpSync(source, destination, {
    recursive: true,
    dereference: false,
    filter(candidate) {
      const relative = path.relative(source, candidate);
      if (relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
        throw Error("FRONTEND_PATH_ESCAPES");
      }
      const stat = fs.lstatSync(candidate);
      if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory()) ||
          fs.realpathSync(candidate) !== candidate) {
        throw Error("UNSAFE_FRONTEND_BUILD_ENTRY: " + relative);
      }
      return true;
    },
  });
}

// Commit only known generated outputs, retaining unrelated dist files. On a
// handled rename failure, restore previous outputs in reverse order. A process
// crash during commit still requires review: this is not a cross-file atomic
// transaction and the build must finish successfully before anything is run.
function installStagedOutputs(stage) {
  validateOutputPaths();
  fs.mkdirSync(DIST, { recursive: true });
  fs.mkdirSync(path.join(DIST, "client"), { recursive: true });
  const backup = path.join(stage, "previous-outputs");
  fs.mkdirSync(backup);
  const touched = [];
  try {
    for (const relative of OUTPUTS) {
      const target = path.join(DIST, relative);
      const previous = path.join(backup, relative);
      const record = { relative, target, previous, movedOld: false, movedNew: false };
      touched.push(record);
      if (fs.existsSync(target)) {
        fs.mkdirSync(path.dirname(previous), { recursive: true });
        fs.renameSync(target, previous);
        record.movedOld = true;
      }
      fs.renameSync(path.join(stage, relative), target);
      record.movedNew = true;
    }
  } catch (error) {
    const failures = [];
    for (const record of touched.reverse()) {
      try {
        if (record.movedNew) fs.renameSync(record.target, path.join(stage, record.relative));
        if (record.movedOld) fs.renameSync(record.previous, record.target);
      } catch (rollbackError) {
        failures.push(record.relative + ": " + rollbackError.message);
      }
    }
    if (failures.length) {
      error.retainStage = true;
      throw Error("BUILD_OUTPUT_ROLLBACK_REVIEW_REQUIRED: " + stage + "\n" + failures.join("\n"), { cause: error });
    }
    throw error;
  }
}

// Preflight first: a dependency/path failure leaves the previous dist untouched.
validateOutputPaths();
inspectOrdinary(path.join(ROOT, "server", "app.mjs"), "file");
inspectOrdinary(path.join(ROOT, "server", "db", "schema.canonical.sql"), "file");
inspectOrdinary(path.join(ROOT, "client", "dist", "index.html"), "file");
const sessionMigration = inspectSessionMigration(ROOT);
const runtimePlan = collectRuntimePackages(ROOT);
const stage = fs.mkdtempSync(path.join(ROOT, "mmhb-server-build-"));
fs.chmodSync(stage, 0o700);
let retainStage = false;

try {
  const copied = copyRuntimePackages(runtimePlan, stage);
  await build({
    entryPoints: [path.join(ROOT, "server", "app.mjs")],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    outfile: path.join(stage, "server.mjs"),
    external: EXTERNAL,
    banner: {
      js: [
        "import { createRequire as __createRequire } from 'node:module';",
        "const require = __createRequire(import.meta.url);",
      ].join("\n"),
    },
    logLevel: "info",
  });

  // Ship SQL as data only. The unchanged application replays it on actual boot;
  // a production or database-mapped boot remains a separate approval gate.
  fs.copyFileSync(path.join(ROOT, "server", "db", "schema.canonical.sql"),
    path.join(stage, "schema.canonical.sql"));
  stageSessionMigration(sessionMigration, stage);
  copyFrontend(path.join(ROOT, "client", "dist"), path.join(stage, "client", "dist"));
  for (const relative of ["server.mjs", "schema.canonical.sql", "client/dist/index.html"]) {
    const target = path.join(stage, relative);
    if (!fs.statSync(target).size) throw Error("EMPTY_BUILD_ARTIFACT: " + relative);
  }
  verifySessionMigration(ROOT, stage, sessionMigration);
  try { installStagedOutputs(stage); }
  catch (error) {
    retainStage = error.message.startsWith("BUILD_OUTPUT_ROLLBACK_REVIEW_REQUIRED:");
    throw error;
  }
  console.log("[build-server] runtime packages copied:", copied.packages);
  console.log("[build-server] staged server, schema, frontend and runtime installed; server not started");
} finally {
  // stage is the exact unique directory created above, never a user-supplied path.
  if (!retainStage) fs.rmSync(stage, { recursive: true, force: true });
}
