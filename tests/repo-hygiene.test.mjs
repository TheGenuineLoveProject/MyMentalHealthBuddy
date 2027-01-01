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

function scanFixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "gitleaks-restart-"));
  try {
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(dir, name), content);
    }
    return spawnSync(
      "gitleaks",
      ["detect", "--no-git", "--source", ".", "--config", join(process.cwd(), ".gitleaks.toml"), "--redact"],
      { encoding: "utf8", cwd: dir },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function restartInventory() {
  return JSON.parse(readFileSync("restart.json", "utf8"));
}

test("gitleaks restart.json allowlist is anchored to the root inventory file", () => {
  const config = readFileSync(".gitleaks.toml", "utf8");
  assert.match(config, /\^restart\\\.json\$/);
  assert.doesNotMatch(config, /\(\^\|\/\)restart\\\.json\$/);
  assert.match(config, /\[\[rules\.allowlists\]\]/);
  assert.doesNotMatch(config.split("[allowlist]")[1].split("[[rules]]")[0], /restart\\\.json/);
});

test("legitimate restart.json hash lines are not flagged", () => {
  const result = scanFixture({ "restart.json": readFileSync("restart.json", "utf8") });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test("a restart.json hash line outside restart.json is flagged", () => {
  const hash = restartInventory().source["server/routes/auth.mjs"];
  const result = scanFixture({
    "notes.json": `{\n    "server/routes/auth.mjs": "${hash}",\n}\n`,
  });
  assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(`${result.stdout}\n${result.stderr}`, /leaks found|notes\.json/i);
});

test("a secret elsewhere in restart.json is flagged", () => {
  const secret = "sk_" + "live_" + "51TESTKEY999999999999999999";
  const restart = readFileSync("restart.json", "utf8").replace(
    '"schema"',
    `"api_key": "${secret}",\n  "schema"`,
  );
  const result = scanFixture({ "restart.json": restart });
  assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(`${result.stdout}\n${result.stderr}`, /leaks found|restart\.json/i);
});

test("a token appended on a restart.json hash line is flagged", () => {
  const inventory = restartInventory();
  const hash = inventory.source["server/routes/auth.mjs"];
  const token = "sk_" + "live_" + "51TESTKEY999999999999999999";
  const restart = readFileSync("restart.json", "utf8").replace(hash, hash + token);
  const result = scanFixture({ "restart.json": restart });
  assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(`${result.stdout}\n${result.stderr}`, /leaks found|restart\.json/i);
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
