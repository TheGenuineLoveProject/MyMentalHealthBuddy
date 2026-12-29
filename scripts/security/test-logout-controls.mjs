import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const cases = [
  ["client/src/pages/Dashboard.jsx", /async function handleLogout\(\) \{([\s\S]*?)\n  \}/],
  ["client/src/pages/Settings.jsx", /async function handleLogout\(\) \{([\s\S]*?)\n  \}/],
  ["client/src/components/SacredNav.jsx", /const handleSignOut = async \(\) => \{([\s\S]*?)\n  \};/],
  ["client/src/components/SessionTimeout.jsx", /useCallback\(async \(\) => \{([\s\S]*?)\n  \}, \[logout\]\)/],
];
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
for (const [path, pattern] of cases) {
  const body = (await readFile(path, "utf8")).match(pattern)?.[1];
  assert.ok(body, `Missing awaited sign-out handler: ${path}`);
  let warning;
  const window = { alert: text => { warning = text; }, location: { href: "unchanged" } };
  await new AsyncFunction("logout", "window", body)(async () => { throw new Error("Synthetic 503"); }, window);
  assert.match(warning, /could not be confirmed/);
  assert.equal(window.location.href, "unchanged");
  console.log(`PASS outage handling: ${path}`);
}
