import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const allowed = new Set([
  "server/services/sessionBoundary.mjs", // local access, durable family
  "server/auth/mfa.service.mjs", // purpose-bound challenge, distinct key
  "server/routes/canva-oauth.mjs", // external Canva public key
]);
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const file = `${dir}/${item.name}`;
    if (item.isDirectory()) {
      if (!["tests", "node_modules"].includes(item.name)) await walk(file);
    } else if (/\.(mjs|js|ts)$/.test(file)) {
      const text = await readFile(file, "utf8");
      if (/from\s+["'](?:jsonwebtoken|jose)["']|require\(["'](?:jsonwebtoken|jose)["']\)/.test(text))
        assert.ok(allowed.has(file), `Unreviewed JWT library consumer: ${file}`);
    }
  }
}
await walk("server");
console.log("PASS JWT verifier inventory: durable local boundary, MFA challenge, external Canva only");
