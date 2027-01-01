import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PRIVATE_PATHS = [
  "Social-Media-369-Commands-and-Prompts.md",
  "MyMentalHealthBuddy.patch",
  "TheGenuineLoveProject.patch",
  "application.patch",
  "FIX_LEDGER.md",
  "Owner-Pilot.md",
  "REPORT.md",
  "sedxR4hbP",
  "server/routes/auth.mjsmbMB",
  "docs/production-hostname-handoff.md",
];

const NEON_ENDPOINT_HOST = /ep-[a-z0-9]+-[a-z0-9]+-[0-9a-z]{8}/i;

function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

test("tracked files omit private internal paths", () => {
  const files = new Set(trackedFiles());
  for (const path of PRIVATE_PATHS) {
    assert.equal(files.has(path), false, path);
  }
});

test("gitleaks restart.json allowlist is limited to the known source-hash lines", () => {
  const config = readFileSync(".gitleaks.toml", "utf8");
  assert.doesNotMatch(config, /\^restart\\\.json\$/);
  assert.doesNotMatch(config, /\(\^\|\/\)restart\\\.json\$/);
  assert.match(config, /"server\/routes\/auth\\\.mjs":\\s\*"\[0-9a-f\]\{64\}"/);
  assert.match(config, /"server\/services\/refreshTokens\\\.service\\\.mjs":\\s\*"\[0-9a-f\]\{64\}"/);
  assert.match(config, /regexTarget = "line"/);

  const inventory = JSON.parse(readFileSync("restart.json", "utf8"));
  const source = inventory?.source || {};
  assert.deepEqual(Object.keys(source).sort(), [
    "server/routes/auth.mjs",
    "server/services/refreshTokens.service.mjs",
  ]);
  for (const value of Object.values(source)) {
    assert.match(String(value), /^[0-9a-f]{64}$/);
  }
});

test("a new secret-like line in restart.json is not covered by the source-hash allowlist", () => {
  const config = readFileSync(".gitleaks.toml", "utf8");
  const restartBlock = config.split("Root restart.json source-file SHA-256 inventory lines only.")[1] || "";
  assert.doesNotMatch(restartBlock, /generic-api-key|sk_live|BEGIN PRIVATE KEY/);
  assert.equal(restartBlock.includes("restart.json"), false);
});

test("tracked files omit Neon endpoint hosts outside .env.example", () => {
  for (const file of trackedFiles()) {
    if (file === ".env.example") continue;
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    assert.equal(NEON_ENDPOINT_HOST.test(text), false, file);
  }
});
