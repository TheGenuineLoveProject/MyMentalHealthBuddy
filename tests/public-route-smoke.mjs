// Browser smoke for public routes. Requires a running server and Playwright Chromium.
// BASE_URL=http://127.0.0.1:5010 node tests/public-route-smoke.mjs
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://127.0.0.1:5010";
const paths = JSON.parse(
  readFileSync(new URL("../server/spaPaths.generated.mjs", import.meta.url), "utf8")
    .replace(/^[\s\S]*export default /, "")
    .replace(/;\s*$/, ""),
).filter((path) => !path.includes(":") && !path.startsWith("/admin") && !path.startsWith("/account"));

const required = [
  "/checkin",
  "/wellness-glossary",
  "/tools/reframe",
  "/tools/breath",
  "/courses/boundary-setting",
  "/features",
  "/contact",
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const failures = [];

async function visit(path) {
  const errors = [];
  page.removeAllListeners("pageerror");
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(800);
  const text = (await page.locator("body").innerText().catch(() => "")).trim();
  const status = response?.status() || 0;
  if (errors.length) failures.push(`${path} crashed: ${errors.join(" | ")}`);
  else if (!text || /failed to load|Unknown variant/i.test(text)) failures.push(`${path} rendered blank or crashed`);
  else if (path === "/checkin" && !/What's most present|Mood log|check-in/i.test(text)) failures.push(`${path} did not render the check-in`);
  else if (path === "/wellness-glossary" && !/Wellness Glossary/.test(text)) failures.push(`${path} did not render the glossary`);
  else if (path === "/courses/boundary-setting" && !/Healthy Boundaries Workshop/.test(text)) failures.push(`${path} did not render the course`);
  else if (path === "/features" && /AI-powered therapy/i.test(text)) failures.push(`${path} still claims therapy`);
  else if (path === "/contact" && !/Email:/.test(text)) failures.push(`${path} did not show the support email`);
  else if ((path === "/tools/reframe" || path === "/tools/breath") && !/I Confirm|breath|reframe|sign in/i.test(text)) failures.push(`${path} did not render the tool`);
  else if (status >= 500) failures.push(`${path} returned ${status}`);
  else console.log(`PASS ${path} ${status} ${text.slice(0, 60).replace(/\s+/g, " ")}`);
}

for (const path of required) await visit(path);

const unknown = await page.goto(`${base}/this-route-does-not-exist`, { waitUntil: "domcontentloaded" });
if (unknown?.status() !== 404) failures.push(`unknown route returned ${unknown?.status()}`);
const unknownText = (await page.locator("body").innerText()).trim();
if (!unknownText) failures.push("unknown route rendered blank");

const api = await fetch(`${base}/api/health`);
if (api.status !== 200) failures.push(`/api/health returned ${api.status}`);
const webhook = await fetch(`${base}/api/webhooks/health`);
if (webhook.status !== 200) failures.push(`/api/webhooks/health returned ${webhook.status}`);
const stripe = await fetch(`${base}/api/webhooks/stripe`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
if (stripe.status === 404) failures.push("/api/webhooks/stripe returned 404");

// Public router paths: fail on crash or blank render. Cap keeps the smoke practical.
for (const path of paths.slice(0, 40)) {
  if (required.includes(path)) continue;
  await visit(path);
}

await browser.close();
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`PUBLIC_ROUTE_SMOKE_PASS ${required.length + Math.min(paths.length, 40)}`);
