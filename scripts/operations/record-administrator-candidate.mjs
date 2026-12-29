import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
const root = process.argv[2];
if (!root?.startsWith("/tmp/mmhb-operations-")) throw Error("Disposable candidate required");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const baseline = git("rev-parse", "HEAD").trim();
const sha = data => crypto.createHash("sha256").update(data).digest("hex");
const paths = [...new Set(git("ls-files","-z","--cached","--others","--exclude-standard").split("\0"))]
  .filter(p => /^(client\/|server\/|shared\/|scripts\/|tests\/auth\/admin-operations|vitest.admin-qualification|package(?:-lock)?\.json$|vite.config.js$|tailwind.config.js$)/.test(p) && fs.existsSync(p) && fs.statSync(p).isFile()).sort();
const fingerprint = crypto.createHash("sha256");
for (const p of paths) fingerprint.update(p).update("\0").update(fs.readFileSync(p)).update("\0");
const rollback = [];
for (const file of git("diff", "--name-only").trim().split("\n").filter(Boolean)) {
  const original = execFileSync("git", ["show", `${baseline}:${file}`]);
  const target = path.join(root, "rollback-final", file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, original);
  if (!fs.readFileSync(target).equals(original)) throw Error("Rollback copy mismatch");
  rollback.push({ file, sha256: sha(original) });
}
const artifactHashes = {};
for (const file of ["dist/server.mjs", "runtime/server.mjs", "client/dist/index.html"])
  artifactHashes[file] = sha(fs.readFileSync(path.join(root, file)));
if (artifactHashes["dist/server.mjs"] !== artifactHashes["runtime/server.mjs"]) throw Error("Runtime does not match packaged server");
const evidence = { baseline, definition: "Sorted source path + NUL + bytes + NUL", sourceFingerprint: fingerprint.digest("hex"),
  paths, rollback, addedFiles: git("ls-files","-z","--others","--exclude-standard").split("\0").filter(Boolean), artifactHashes };
fs.writeFileSync("docs/administrator-final-candidate-evidence-2026-10-08.json", JSON.stringify(evidence,null,2));
fs.copyFileSync(path.join(root, "accessibility.json"), "docs/administrator-browser-evidence-2026-10-08.json");
console.log(JSON.stringify({ baseline, sourceFingerprint: evidence.sourceFingerprint, artifactHashes, rollbackFiles: rollback.length }));
