#!/bin/sh
env -u NODE_OPTIONS -u NODE_COMPILE_CACHE node --input-type=module - <<'MMHB_SOURCE_NODE'
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const OWNER_HEAD = "447a0a15e002ad57eddbadb6e77cc231997ad171";
const REFERENCES = ["ed35be885b6dd1d99d2a744455c67dbdd2970af1", "505ad355bf5770df9808273402a68187141a2253"];
const SOURCE_PATHS = `
client/src/api/fetchWithAuth.js client/src/components/SacredNav.jsx client/src/components/SessionTimeout.jsx
client/src/context/AuthContext.jsx client/src/lib/api.ts client/src/lib/authSession.js
client/src/lib/queryClient.js client/src/pages/Dashboard.jsx client/src/pages/Settings.jsx
client/src/pages/account/Security.jsx database/schema/ai_interactions.ts database/schema/business_events.ts
database/schema/index.ts database/schema/journal_entries.ts database/schema/sessions.ts
database/schema/subscriptions.ts database/schema/users.ts drizzle.config.ts
package-lock.json package.json scripts/build-server.mjs
scripts/security/verify-auth-session-contracts.mjs scripts/security/verify-postgres-tls-policy.mjs scripts/verify-foundation.mjs
scripts/verify-packaged-rehearsal.mjs server/app.mjs server/auth/mfa.service.mjs
server/auth/mfaRecovery.service.mjs server/auth/tokens.mjs server/config/secrets.mjs
server/db.mjs server/db/client.mjs server/db/connection.mjs
server/db/ensureSchema.mjs server/db/helpers.mjs server/db/refresh-family/refresh-family-v1.sql
server/db/schema.mjs server/db/schema/index.mjs server/db/schema/refreshTokens.js
server/db/schema/users.js server/db/sslConfig.mjs server/middleware/auth.mjs
server/middleware/rateLimit.mjs server/middleware/requestId.mjs server/middleware/requireAdmin.mjs
server/replit_integrations/auth/replitAuth.mjs server/replit_integrations/auth/routes.mjs server/replit_integrations/auth/storage.mjs
server/routes/account.mjs server/routes/accountActions.mjs server/routes/admin.mjs
server/routes/auth.mjs server/routes/feedback.mjs server/routes/journal.mjs
server/routes/journals.mjs server/routes/mfa.mjs server/routes/narrative-drafts.mjs
server/routes/session-boundary.mjs server/routes/soft-launch-metrics.mjs server/security/csrf.mjs
server/services/email.mjs server/services/mfaChallenges.service.mjs server/services/mfaRecoveryLogin.service.mjs
server/services/refreshFamilyAdapter.mjs server/services/refreshTokens.service.mjs server/startupReadiness.mjs
server/utils/auditLogger.mjs server/utils/cookies.mjs server/utils/email.mjs
server/utils/jwt.mjs server/utils/logger.mjs server/utils/response.mjs
server/utils/responses.mjs shared/schema.mjs tsconfig.json
vite.config.js
`.trim().split(/\s+/);
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const stamp = stat => [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs, stat.mode].join("/");
function git(...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  Object.assign(env, { GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0" });
  return execFileSync("git", ["--no-optional-locks", "--no-lazy-fetch", "--no-replace-objects", "-c", "core.fsmonitor=false", ...args],
    { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
}
function optionalGit(...args) {
  try { return git(...args).trim(); } catch { return null; }
}
function isAncestor(ancestor, descendant, shallow) {
  try { git("merge-base", "--is-ancestor", ancestor, descendant); return true; }
  catch (error) { return error.status === 1 && !shallow ? false : null; }
}
function inspectFile(root, relative) {
  let filename = root;
  try {
    for (const part of relative.split("/")) {
      filename = path.join(filename, part);
      if (fs.lstatSync(filename).isSymbolicLink()) return { status: "symlink-excluded" };
    }
    const before = fs.lstatSync(filename, { bigint: true });
    if (!before.isFile()) return { status: "non-regular-excluded" };
    if (before.size > 2n * 1024n * 1024n) throw new Error("File limit exceeded " + relative);
    const descriptor = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    let bytes;
    try {
      if (fs.realpathSync("/proc/self/fd/" + descriptor) !== filename) throw new Error("Path changed " + relative);
      if (stamp(fs.fstatSync(descriptor, { bigint: true })) !== stamp(before)) throw new Error("File changed " + relative);
      bytes = fs.readFileSync(descriptor);
      if (stamp(fs.fstatSync(descriptor, { bigint: true })) !== stamp(before)) throw new Error("File changed " + relative);
    } finally { fs.closeSync(descriptor); }
    if (fs.realpathSync(filename) !== filename || stamp(fs.lstatSync(filename, { bigint: true })) !== stamp(before)) throw new Error("File changed " + relative);
    const content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return { status: "included", bytes: bytes.length, sha256: digest(bytes), content,
      workingMode: Number(before.mode & 0o777n).toString(8), stamp: stamp(before) };
  } catch (error) {
    if (error.code === "ENOENT") return { status: "missing" };
    throw error;
  }
}

export function exportOwnerSource(expectedHead = OWNER_HEAD, now = new Date()) {
  const root = fs.realpathSync(process.cwd());
  if (fs.realpathSync(git("rev-parse", "--show-toplevel").trim()) !== root) throw new Error("Run this from the project root");
  const head = git("rev-parse", "--verify", "HEAD").trim();
  if (head !== expectedHead) throw new Error("Checkout changed. Expected " + expectedHead + ", found " + head);
  const branch = optionalGit("symbolic-ref", "--quiet", "--short", "HEAD");
  const shallow = git("rev-parse", "--is-shallow-repository").trim() === "true";
  const paths = new Set(SOURCE_PATHS);
  for (const source of SOURCE_PATHS) {
    let directory = path.posix.dirname(source);
    while (directory !== ".") { paths.add(directory + "/AGENTS.md"); directory = path.posix.dirname(directory); }
  }
  paths.add("AGENTS.md");
  const selected = [...paths].sort();
  const indexBefore = git("ls-files", "--stage", "-z", "--", ...selected);
  const treeBefore = git("ls-tree", "-r", "-z", "HEAD", "--", ...selected);
  const index = new Map(), tree = new Map();
  for (const entry of indexBefore.split("\0").filter(Boolean)) {
    const [metadata, relative] = entry.split("\t"), [mode, oid, stage] = metadata.split(" ");
    if (stage !== "0") throw new Error("Resolve the index conflict for " + relative);
    index.set(relative, { mode, oid });
  }
  for (const entry of treeBefore.split("\0").filter(Boolean)) {
    const [metadata, relative] = entry.split("\t"), [mode, type, oid] = metadata.split(" ");
    tree.set(relative, { mode, type, oid });
  }
  const format = git("rev-parse", "--show-object-format").trim();
  if (!["sha1", "sha256"].includes(format)) throw new Error("Unsupported Git object format");
  const files = selected.map(relative => ({ path: relative, tracking: index.has(relative) ? "tracked" : "untracked",
    index: index.get(relative) || null, committed: tree.get(relative) || null, ...inspectFile(root, relative) }));
  const packageFile = files.find(file => file.path === "package.json");
  if (packageFile.status !== "included" || packageFile.tracking !== "tracked" || JSON.parse(packageFile.content).name !== "mymentalhealthbuddy") throw new Error("Expected the tracked MyMentalHealthBuddy package");
  let sourceBytes = 0;
  for (const file of files.filter(file => file.status === "included")) {
    sourceBytes += file.bytes;
    if (sourceBytes > 6 * 1024 * 1024) throw new Error("Source bundle limit exceeded");
    const bytes = Buffer.from(file.content, "utf8");
    file.workingBlob = crypto.createHash(format).update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    file.rawBytesMatchIndex = file.index ? file.workingBlob === file.index.oid : null;
    file.indexMatchesCommit = file.index ? file.index.oid === file.committed?.oid && file.index.mode === file.committed?.mode : null;
  }
  const ancestry = REFERENCES.map(reference => ({ reference,
    available: optionalGit("cat-file", "-t", reference) === "commit",
    ancestorOfOwner: isAncestor(reference, head, shallow), ownerAncestorOfReference: isAncestor(head, reference, shallow) }));
  const parents = git("rev-list", "--max-count=12", "--parents", "HEAD").trim().split("\n").map(line => line.split(" "));
  for (const file of files) {
    const current = inspectFile(root, file.path);
    if (current.status !== file.status || current.stamp !== file.stamp || current.sha256 !== file.sha256) throw new Error("Source changed during collection " + file.path);
  }
  if (git("rev-parse", "HEAD").trim() !== head || optionalGit("symbolic-ref", "--quiet", "--short", "HEAD") !== branch ||
      git("ls-files", "--stage", "-z", "--", ...selected) !== indexBefore || git("ls-tree", "-r", "-z", "HEAD", "--", ...selected) !== treeBefore) throw new Error("Git state changed during collection");
  const filename = "MMHB-Owner-Source-" + now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z") + ".json";
  const payload = Buffer.from(JSON.stringify({ schema: "MMHB_OWNER_SOURCE_V1", collectedAt: now.toISOString(),
    node: process.version, git: { head, branch, shallow, objectFormat: format, parents, ancestry }, sourceBytes,
    files: files.map(({ stamp, ...file }) => file) }, null, 2) + "\n");
  if (payload.length > 8 * 1024 * 1024) throw new Error("Output bundle limit exceeded");
  const output = path.join(root, filename);
  const descriptor = fs.openSync(output, "wx", 0o600);
  try { fs.writeFileSync(descriptor, payload); }
  catch (error) { fs.unlinkSync(output); throw error; }
  finally { fs.closeSync(descriptor); }
  const receipt = { status: "SOURCE_EXPORT_READY", file: filename, bytes: payload.length, sha256: digest(payload), head,
    included: files.filter(file => file.status === "included").length,
    excluded: files.filter(file => file.status !== "included").map(file => ({ path: file.path, status: file.status })) };
  console.log(JSON.stringify(receipt, null, 2));
  return receipt;
}
if (process.argv[1] === "-" || import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  try { exportOwnerSource(); } catch (error) {
    const detail = error.status === 129 ? "Git must support --no-lazy-fetch and --no-replace-objects" : error.message;
    console.error("SOURCE_EXPORT_STOPPED " + detail); process.exitCode = 1;
  }
}
MMHB_SOURCE_NODE
