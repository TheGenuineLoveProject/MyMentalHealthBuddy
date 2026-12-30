import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const OPERATOR_FILES = [
  "LAUNCH_CHECKLIST.md",
  "docs/LAUNCH_CHECKLIST.md",
  "docs/migrations.md",
  "docs/index.md",
  "docs/RUNBOOK.md",
  "docs/ops.md",
  "docs/OPS_PLAYBOOK.md",
  "docs/REPLIT_DEPLOYMENT.md",
  "docs/environments.md",
  "docs/release-checklist.md",
  "docs/governance/MMHB_v7.4_ARCHIVAL_KERNEL.md",
  "docs/runbooks/LAUNCH_OPERATIONS_RUNBOOK.md",
  "docs/operations/PRODUCTION_PROBE_CHECKLIST.md",
  "docs/operations/DISASTER_RECOVERY_RUNBOOK.md",
  "docs/ops/DISASTER_RECOVERY.md",
  "FIX_LEDGER.md",
  "client/src/pages/admin/_adminToolsShared.js",
  "server/routes/auth.mjs",
  "auth.mjs",
  "server/routes/sop.mjs",
  "server/routes/health.mjs",
];

test("operator schema guidance does not tell people to run db:push", () => {
  for (const file of OPERATOR_FILES) {
    const source = read(file);
    assert.doesNotMatch(
      source,
      /Schema migrations applied \(`npm run db:push`\)/,
      `${file} still lists db:push as the launch schema step`,
    );
    assert.doesNotMatch(
      source,
      /drizzle-kit push` is a no-op|empty database\/schema\/ files/,
      `${file} still has the stale drizzle-kit no-op comment`,
    );
    assert.doesNotMatch(
      source,
      /Run npm run db:push to create\/update tables/,
      `${file} still tells operators to run db:push`,
    );
    if (/\bdb:push\b/.test(source) || /drizzle-kit push/.test(source)) {
      assert.match(
        source,
        /[Dd]o not run|[Nn]ever run|[Dd]o \*\*not\*\* run|forbidden|Do not run:|Never.*db:push|do not run `db:push`/,
        `${file} mentions db:push without a prohibition`,
      );
    }
  }
  assert.match(read("docs/migrations.md"), /reviewed migration/i);
  assert.match(read("docs/migrations.md"), /backup/i);
  assert.match(read("docs/migrations.md"), /owner approval/i);
  assert.match(read("server/routes/auth.mjs"), /reviewed migrations after a backup and owner/);
  assert.match(read("auth.mjs"), /reviewed migrations after a backup and owner/);
  assert.equal(JSON.parse(read("package.json")).scripts["db:push"], undefined);
});

test("Learn hub and Healing Library avoid overreaching evidence claims", () => {
  const learn = read("client/src/pages/LearnHub.jsx");
  const library = read("client/src/pages/HealingLibraryPage.jsx");
  const modalities = read("client/src/content/healingLibraryModalities.json");
  const concepts = read("client/src/content/healingConcepts.js");
  const routes = read("client/src/content/routes/learningRoutes.js");

  for (const source of [learn, library, routes]) {
    assert.doesNotMatch(source, /Evidence-based articles/);
    assert.doesNotMatch(source, /Evidence-Based Healing Library/);
  }

  for (const claim of [
    "Reduces chronic pain",
    "Lowers cortisol",
    "Prevents relapse",
    "Vagal toning",
    "polyvagal-informed practices",
    "Heals old wounds",
  ]) {
    assert.equal(library.includes(claim), false, `Healing Library still claims: ${claim}`);
    assert.equal(modalities.includes(claim), false, `Expanded modalities still claim: ${claim}`);
  }

  assert.match(library, /pubmed\.ncbi\.nlm\.nih\.gov\/27500908/);
  assert.match(library, /pubmed\.ncbi\.nlm\.nih\.gov\/23950186/);
  assert.match(library, /pubmed\.ncbi\.nlm\.nih\.gov\/23762764/);
  assert.match(library, /pubmed\.ncbi\.nlm\.nih\.gov\/41768017/);
  assert.match(modalities, /pubmed\.ncbi\.nlm\.nih\.gov\/27500908/);
  assert.match(modalities, /pubmed\.ncbi\.nlm\.nih\.gov\/23762764/);
  assert.doesNotMatch(concepts, /"title": "Vagal Toning"/);
  assert.doesNotMatch(concepts, /"name": "Polyvagal-Informed"/);
  assert.doesNotMatch(concepts, /Vagal toning refers to/);
});
