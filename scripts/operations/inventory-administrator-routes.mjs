// Read-only inventory. Static discovery is deliberately not called runtime coverage.
import fs from "node:fs";
const files = fs.readdirSync("server/routes").filter(f => /\.(mjs|js|ts)$/.test(f));
const rows = [];
for (const file of files) {
  const source = fs.readFileSync(`server/routes/${file}`, "utf8");
  if (!/requireAdmin|isAdmin|role\s*[!=]==?\s*["']admin|admin/i.test(source)) continue;
  for (const match of source.matchAll(/(?:router|app)\.(get|post|put|patch|delete|all)\(\s*["']([^"']+)["']/g)) {
    rows.push({ file: `server/routes/${file}`, method: match[1].toUpperCase(), localPath: match[2],
      line: source.slice(0, match.index).split("\n").length });
  }
}
console.log(JSON.stringify({
  notice: "Candidate administrator-related routes; includes ordinary routes in mixed routers and unmounted files. Not runtime authorization proof.",
  routes: rows,
  internalRepairCommands: [...fs.readFileSync("server/routes/health.mjs", "utf8").matchAll(/case "([^"]+)":/g)].map(m => m[1]),
}, null, 2));
