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

test("gitleaks restart.json allowlist is anchored to the root inventory file", () => {
  const config = readFileSync(".gitleaks.toml", "utf8");
  assert.match(config, /\^restart\\\.json\$/);
  assert.doesNotMatch(config, /\(\^\|\/\)restart\\\.json\$/);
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
