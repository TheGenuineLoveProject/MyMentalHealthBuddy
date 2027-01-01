import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  const restartBlock = config.split("Root restart.json source-file SHA-256 inventory lines only.")[1] || "";
  assert.match(restartBlock, /condition = "AND"/);
  assert.match(restartBlock, /paths = \['''\^restart\\\.json\$'''\]/);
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
});

test("a restart.json hash line outside restart.json is still flagged", () => {
  const dir = mkdtempSync(join(tmpdir(), "gitleaks-hash-"));
  try {
    const hash = JSON.parse(readFileSync("restart.json", "utf8")).source["server/routes/auth.mjs"];
    writeFileSync(join(dir, "notes.json"), `{ "server/routes/auth.mjs": "${hash}" }\n`);
    const result = spawnSync(
      "gitleaks",
      ["detect", "--no-git", "--source", ".", "--config", join(process.cwd(), ".gitleaks.toml"), "--redact"],
      { encoding: "utf8", cwd: dir },
    );
    assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(`${result.stdout}\n${result.stderr}`, /leaks found|notes\.json/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
