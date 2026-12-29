import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const PACKAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INSTALLER = path.join(PACKAGE, 'MMHB_Roots_Fix.mjs');
const TARGETS = ['scripts/runtime-package.mjs', 'scripts/test-runtime-package.mjs'];
const BEFORE = ['runtime-package.before.mjs', 'test-runtime-package.before.mjs']
  .map(name => fs.readFileSync(path.join(PACKAGE, 'tests/fixtures', name)));
const AFTER = TARGETS.map(name => fs.readFileSync(path.join(PACKAGE, 'payload', name)));
const BUILD = fs.readFileSync(path.join(PACKAGE, 'payload/scripts/build-server.mjs'));

function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'mmhb-roots-installer-test-'));
  const root = path.join(temporary, 'project');
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts/build-server.mjs'), BUILD);
  TARGETS.forEach((name, index) => fs.writeFileSync(path.join(root, name), BEFORE[index], { mode: index ? 0o644 : 0o640 }));
  fs.writeFileSync(path.join(root, 'owner-work.txt'), 'owner work stays intact\n');
  fs.mkdirSync(path.join(root, 'dist'));
  fs.writeFileSync(path.join(root, 'dist/previous.txt'), 'previous generated output\n');
  t.after(() => {
    assert.equal(path.dirname(temporary), os.tmpdir());
    assert.ok(path.basename(temporary).startsWith('mmhb-roots-installer-test-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  });
  return { temporary, root };
}
function run(f, args = [], { installer = INSTALLER, preload } = {}) {
  return spawnSync(process.execPath, [...(preload ? ['--import', preload] : []), installer, '--root', f.root, ...args],
    { encoding: 'utf8', timeout: 10000 });
}
function passed(result) {
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
function refused(result, pattern) {
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, pattern);
}
function untouched(f) {
  assert.deepEqual(fs.readFileSync(path.join(f.root, 'scripts/build-server.mjs')), BUILD);
  assert.equal(fs.readFileSync(path.join(f.root, 'owner-work.txt'), 'utf8'), 'owner work stays intact\n');
  assert.deepEqual(fs.readdirSync(path.join(f.root, 'dist')), ['previous.txt']);
  assert.equal(fs.readFileSync(path.join(f.root, 'dist/previous.txt'), 'utf8'), 'previous generated output\n');
}
function state(f, bytes) {
  TARGETS.forEach((name, index) => assert.deepEqual(fs.readFileSync(path.join(f.root, name)), bytes[index]));
  untouched(f);
}
function backup(f) {
  const anchor = path.join(f.root, 'mmhb-codex-backups/runtime-roots-fix');
  const entries = fs.readdirSync(anchor);
  assert.equal(entries.length, 1);
  return path.join(anchor, entries[0]);
}

test('roots-fix preview is read-only and creates no backup', t => {
  const f = fixture(t);
  const result = run(f);
  passed(result);
  assert.match(result.stdout, /PREVIEW_ONLY/);
  state(f, BEFORE);
  assert.equal(fs.existsSync(path.join(f.root, 'mmhb-codex-backups')), false);
});
test('roots-fix apply preserves both previous scripts, file modes, build and owner outputs', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  state(f, AFTER);
  assert.equal(fs.statSync(path.join(f.root, TARGETS[0])).mode & 0o777, 0o640);
  assert.equal(fs.statSync(backup(f)).mode & 0o777, 0o700);
  TARGETS.forEach((name, index) => {
    assert.deepEqual(fs.readFileSync(path.join(backup(f), 'before', name)), BEFORE[index]);
    assert.deepEqual(fs.readFileSync(path.join(backup(f), 'after', name)), AFTER[index]);
  });
});
test('roots-fix repeated apply is idempotent', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  const saved = backup(f);
  const result = run(f, ['--apply']);
  passed(result);
  assert.match(result.stdout, /ALREADY_APPLIED/);
  assert.equal(backup(f), saved);
  state(f, AFTER);
});
test('roots-fix rollback previews then restores both scripts and preserves modes', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  const saved = backup(f);
  passed(run(f, ['--rollback', saved]));
  state(f, AFTER);
  passed(run(f, ['--rollback', saved, '--apply']));
  state(f, BEFORE);
  assert.equal(fs.statSync(path.join(f.root, TARGETS[0])).mode & 0o777, 0o640);
  passed(run(f, ['--rollback', saved, '--apply']));
});
for (const index of [0, 1]) test(`roots-fix refuses changed base target ${TARGETS[index]} before writes`, t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.root, TARGETS[index]), '\n// owner edit\n');
  const expected = TARGETS.map(name => fs.readFileSync(path.join(f.root, name)));
  refused(run(f, ['--apply']), /BASE_HASH_MISMATCH/);
  state(f, expected);
  assert.equal(fs.existsSync(path.join(f.root, 'mmhb-codex-backups')), false);
});
test('roots-fix refuses an unreviewed build script before changing targets', t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.root, 'scripts/build-server.mjs'), '\n// owner build edit\n');
  refused(run(f, ['--apply']), /BUILD_ANCHOR_MISMATCH/);
  TARGETS.forEach((name, index) => assert.deepEqual(fs.readFileSync(path.join(f.root, name)), BEFORE[index]));
  assert.equal(fs.existsSync(path.join(f.root, 'mmhb-codex-backups')), false);
});
test('roots-fix refuses a linked target without touching its outside source', t => {
  const f = fixture(t);
  const outside = path.join(f.temporary, 'outside-helper.mjs');
  fs.renameSync(path.join(f.root, TARGETS[0]), outside);
  fs.symlinkSync(outside, path.join(f.root, TARGETS[0]));
  refused(run(f, ['--apply']), /UNSAFE_FILE/);
  assert.deepEqual(fs.readFileSync(outside), BEFORE[0]);
});
test('roots-fix refuses a linked scripts directory', t => {
  const f = fixture(t);
  const outside = path.join(f.temporary, 'outside-scripts');
  fs.renameSync(path.join(f.root, 'scripts'), outside);
  fs.symlinkSync(outside, path.join(f.root, 'scripts'), 'dir');
  refused(run(f, ['--apply']), /UNSAFE_DIRECTORY/);
  TARGETS.forEach((name, index) => assert.deepEqual(fs.readFileSync(path.join(outside, path.basename(name))), BEFORE[index]));
});
test('roots-fix refuses a linked backup anchor before writes', t => {
  const f = fixture(t);
  const outside = path.join(f.temporary, 'outside-backups');
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(f.root, 'mmhb-codex-backups'), 'dir');
  refused(run(f, ['--apply']), /UNSAFE_DIRECTORY/);
  state(f, BEFORE);
  assert.deepEqual(fs.readdirSync(outside), []);
});
test('roots-fix refuses a mixed old and new state before backup or write', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, TARGETS[0]), AFTER[0]);
  refused(run(f, ['--apply']), /PARTIAL_PACKAGE_STATE_REVIEW_REQUIRED/);
  state(f, [AFTER[0], BEFORE[1]]);
  assert.equal(fs.existsSync(path.join(f.root, 'mmhb-codex-backups')), false);
});
test('roots-fix rejects embedded payload corruption before reading project targets', t => {
  const f = fixture(t);
  const corrupted = path.join(f.temporary, 'corrupted-installer.mjs');
  const script = fs.readFileSync(INSTALLER, 'utf8');
  fs.writeFileSync(corrupted, script.replace(/"after":"[a-f0-9]{64}"/, '"after":"' + '0'.repeat(64) + '"'));
  refused(run(f, ['--apply'], { installer: corrupted }), /PAYLOAD_INTEGRITY_FAILED/);
  state(f, BEFORE);
});
test('roots-fix rollback refuses later owner edits without replacing either target', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  fs.appendFileSync(path.join(f.root, TARGETS[1]), '\n// later owner edit\n');
  const expected = TARGETS.map(name => fs.readFileSync(path.join(f.root, name)));
  refused(run(f, ['--rollback', backup(f), '--apply']), /ROLLBACK_TARGET_CHANGED/);
  state(f, expected);
});
test('roots-fix rollback refuses corrupted before backup without writes', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  fs.appendFileSync(path.join(backup(f), 'before', TARGETS[0]), 'corrupt');
  refused(run(f, ['--rollback', backup(f), '--apply']), /BACKUP_INTEGRITY_FAILED/);
  state(f, AFTER);
});
test('roots-fix rollback refuses a backup outside its owned anchor', t => {
  const f = fixture(t);
  passed(run(f, ['--apply']));
  refused(run(f, ['--rollback', f.temporary, '--apply']), /INVALID_BACKUP_PATH/);
  state(f, AFTER);
});
test('roots-fix handled second-file rename failure restores the first script', t => {
  const f = fixture(t);
  const preload = path.join(f.temporary, 'rename-failure.mjs');
  fs.writeFileSync(preload, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const original = fs.renameSync;
let injected = false;
fs.renameSync = function(from, to) {
  if (!injected && from.includes('/staging/') && to.endsWith('/scripts/test-runtime-package.mjs')) {
    injected = true; throw Error('SYNTHETIC_RENAME_FAILURE');
  }
  return original(from, to);
};
syncBuiltinESMExports();\n`);
  refused(run(f, ['--apply'], { preload }), /APPLY_FAILED[\s\S]*Changed scripts were restored/);
  state(f, BEFORE);
  TARGETS.forEach((name, index) => assert.deepEqual(fs.readFileSync(path.join(backup(f), 'after', name)), AFTER[index]));
});
