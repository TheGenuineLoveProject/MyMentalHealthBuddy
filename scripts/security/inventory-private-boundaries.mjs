import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Candidate inventory, not a claim that a route is mounted or authorized.
// Never include source snippets, credentials, user records or environment data.
const roots = ["server", "client/src", "src/auth", "api", "app", "pages"];
const rules = {
  identity: /\b(jwt\.verify|requireAuth|optionalAuth|authGuard|requireAdmin|passport|isAuthenticated|verifySession)\b/,
  privateStorage: /\b(localStorage|sessionStorage|indexedDB)\b/,
  administrator: /(\/api\/admin|adminSessionToken|ADMIN_TOKEN|ADMIN_API_TOKEN)/,
  publicClaims: /(ratingValue|ratingCount|quantum healing|clinically proven|guaranteed income|100% safe|completely private)/i,
  floatingControls: /(position:\s*["']fixed|fixed bottom-|fixed top-)/,
};
const findings = [];
const hash = crypto.createHash("sha256");
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    const file = path.join(dir,item.name);
    if (item.isDirectory()) { if (!["node_modules","dist",".git"].includes(item.name)) walk(file); continue; }
    if (!/\.(mjs|cjs|js|jsx|ts|tsx)$/.test(file)) continue;
    const source = fs.readFileSync(file,"utf8");
    hash.update(file + "\0").update(source).update("\0");
    source.split("\n").forEach((line,index) => {
      for (const [kind,rule] of Object.entries(rules)) if (rule.test(line)) findings.push({file,line:index+1,kind});
    });
  }
}
roots.forEach(walk);
const report = {
  scope: "Static candidates only. Mount reachability, wrappers, ownership, runtime denial and indirect dependencies require follow-up review.",
  roots, sourceFingerprint:hash.digest("hex"),
  counts:Object.fromEntries(Object.keys(rules).map(kind=>[kind,findings.filter(row=>row.kind===kind).length])),
  findings,
};
fs.writeFileSync("docs/private-boundary-inventory.json", JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({sourceFingerprint:report.sourceFingerprint,counts:report.counts}));
