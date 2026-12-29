import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// Integration fixtures only: esbuild is a synthetic stub, and every package,
// schema and app entry is synthetic. No application/dependency installation,
// actual app entry execution, network request or database startup is performed.
const PACKAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD = path.join(PACKAGE, 'payload', 'scripts');
const SEEDS = ['bcrypt', 'node-gyp-build', 'speakeasy', 'base32.js', 'qrcode'];
const GENERATED = ['server.mjs', 'schema.canonical.sql', 'client/dist', 'node_modules'];

function write(target, data) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}

function fixture(t, { layout = 'npm', bundleFailure = false, renameFailure = false, rollbackFailure = false } = {}) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'mmhb-build-integration-'));
  const root = path.join(temporary, 'project');
  const dist = path.join(root, 'dist');
  t.after(() => {
    assert.equal(path.dirname(temporary), os.tmpdir());
    assert.ok(path.basename(temporary).startsWith('mmhb-build-integration-'));
    // Delete exactly the uniquely created fixture, never a supplied project.
    fs.rmSync(temporary, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(PAYLOAD, 'build-server.mjs'), path.join(root, 'scripts/build-server.mjs'));
  fs.copyFileSync(path.join(PAYLOAD, 'runtime-package.mjs'), path.join(root, 'scripts/runtime-package.mjs'));
  const lock = { name: 'synthetic-build-fixture', version: '1.0.0', lockfileVersion: 3, packages: {} };
  const dependencies = Object.fromEntries(SEEDS.map(name => [name, '1.0.0']));
  lock.packages[''] = { name: lock.name, version: lock.version, dependencies };
  write(path.join(root, 'package.json'), JSON.stringify({ name: lock.name, version: lock.version, private: true, dependencies }));
  for (const name of SEEDS) {
    const key = `node_modules/${name}`;
    const source = layout === 'pnpm'
      ? path.join(root, 'node_modules/.pnpm', `${name}@1.0.0`, 'node_modules', name)
      : path.join(root, key);
    const packageDeps = name === 'bcrypt' ? { 'node-gyp-build': '1.0.0' }
      : name === 'speakeasy' ? { 'base32.js': '1.0.0' } : undefined;
    write(path.join(source, 'package.json'), JSON.stringify({ name, version: '1.0.0', main: 'index.cjs', type: 'commonjs',
      ...(packageDeps ? { dependencies: packageDeps } : {}) }));
    write(path.join(source, 'index.cjs'), `module.exports = ${JSON.stringify(`${name}:synthetic`)};\n`);
    lock.packages[key] = { version: '1.0.0', integrity: 'sha512-SYNTHETIC-NOT-REGISTRY-PROOF',
      ...(packageDeps ? { dependencies: packageDeps } : {}) };
    if (layout === 'pnpm') fs.symlinkSync(path.relative(path.join(root, 'node_modules'), source), path.join(root, key), 'dir');
  }
  write(path.join(root, 'package-lock.json'), JSON.stringify(lock));
  write(path.join(root, 'node_modules/esbuild/package.json'), JSON.stringify({ name: 'esbuild', version: '0.0.0-synthetic', type: 'module', exports: './index.mjs' }));
  write(path.join(root, 'node_modules/esbuild/index.mjs'), `
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
const root = ${JSON.stringify(root)};
export async function build(options) {
  fs.writeFileSync(path.join(root, 'fixture-build-called.txt'), 'synthetic bundler invoked');
  if (${bundleFailure}) throw Error('SYNTHETIC_BUNDLE_FAILURE');
  fs.mkdirSync(path.dirname(options.outfile), { recursive: true });
  fs.writeFileSync(options.outfile, 'export const syntheticBundle = true;\\n');
  if (${renameFailure}) {
    const original = fs.renameSync;
    let failedInstall = false;
    fs.renameSync = function(from, to) {
      if (!failedInstall && from.startsWith(path.join(root, 'mmhb-server-build-')) &&
          from.endsWith(path.join('client', 'dist')) && to === path.join(root, 'dist/client/dist')) {
        failedInstall = true;
        throw Error('SYNTHETIC_RENAME_FAILURE');
      }
      if (${rollbackFailure} && failedInstall && from === path.join(root, 'dist/server.mjs') &&
          to.startsWith(path.join(root, 'mmhb-server-build-'))) throw Error('SYNTHETIC_ROLLBACK_FAILURE');
      return original(from, to);
    };
    syncBuiltinESMExports();
  }
}
`);
  write(path.join(root, 'server/app.mjs'), "throw Error('SYNTHETIC_APP_MUST_NOT_BE_EXECUTED');\n");
  write(path.join(root, 'server/db/schema.canonical.sql'), '-- synthetic schema data only\n');
  write(path.join(root, 'client/dist/index.html'), '<!doctype html><title>Synthetic frontend</title>\n');
  write(path.join(root, 'client/dist/assets/fixture.js'), 'export const syntheticFrontend = true;\n');
  write(path.join(dist, 'server.mjs'), 'export const previousServer = true;\n');
  write(path.join(dist, 'schema.canonical.sql'), '-- previous schema\n');
  write(path.join(dist, 'client/dist/index.html'), '<title>Previous frontend</title>\n');
  write(path.join(dist, 'node_modules/previous-runtime.txt'), 'previous runtime package marker\n');
  write(path.join(dist, 'unrelated/keep.json'), '{"keep":"unrelated owner output"}\n');
  return { temporary, root, dist, lock };
}

function snapshot(directory) {
  const result = [];
  function visit(target, relative = '') {
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) {
      result.push([relative, 'link', fs.readlinkSync(target)]);
    } else if (stat.isDirectory()) {
      result.push([relative, 'directory', stat.mode & 0o777]);
      for (const name of fs.readdirSync(target).sort()) visit(path.join(target, name), relative ? `${relative}/${name}` : name);
    } else if (stat.isFile()) {
      result.push([relative, 'file', stat.mode & 0o777, crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')]);
    } else {
      result.push([relative, 'special', stat.mode]);
    }
  }
  visit(directory);
  return result;
}

function run(f) {
  return spawnSync(process.execPath, [path.join(f.root, 'scripts/build-server.mjs')], {
    cwd: f.root,
    encoding: 'utf8',
    timeout: 20_000,
    env: { PATH: process.env.PATH || '', NODE_ENV: 'test' },
  });
}

function stages(f) {
  return fs.readdirSync(f.root).filter(name => name.startsWith('mmhb-server-build-'));
}

function assertFailure(result, reason) {
  assert.equal(result.error, undefined, result.error?.message);
  assert.notEqual(result.status, 0, `Build unexpectedly succeeded: ${result.stdout}`);
  if (reason) assert.match(result.stderr, reason);
  assert.doesNotMatch(result.stdout, /staged server, schema, frontend and runtime installed/);
}

function assertOrdinaryTree(directory) {
  for (const name of fs.readdirSync(directory)) {
    const target = path.join(directory, name);
    const stat = fs.lstatSync(target);
    assert.equal(stat.isSymbolicLink(), false, `Generated runtime still contains a link: ${target}`);
    assert.ok(stat.isDirectory() || stat.isFile());
    assert.notEqual(name, '.pnpm');
    if (stat.isDirectory()) assertOrdinaryTree(target);
  }
}

for (const layout of ['npm', 'pnpm']) {
  test(`staged build succeeds for ${layout} and preserves unrelated dist files`, t => {
    const f = fixture(t, { layout });
    const unrelated = fs.readFileSync(path.join(f.dist, 'unrelated/keep.json'), 'utf8');
    const result = run(f);
    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /runtime packages copied: 5/);
    assert.match(result.stdout, /server not started/);
    assert.equal(fs.readFileSync(path.join(f.dist, 'server.mjs'), 'utf8'), 'export const syntheticBundle = true;\n');
    for (const [source, target] of [
      ['server/db/schema.canonical.sql', 'schema.canonical.sql'],
      ['client/dist/index.html', 'client/dist/index.html'],
      ['client/dist/assets/fixture.js', 'client/dist/assets/fixture.js'],
    ]) assert.equal(fs.readFileSync(path.join(f.root, source), 'utf8'), fs.readFileSync(path.join(f.dist, target), 'utf8'));
    assert.equal(fs.readFileSync(path.join(f.dist, 'unrelated/keep.json'), 'utf8'), unrelated);
    assertOrdinaryTree(path.join(f.dist, 'node_modules'));
    assert.deepEqual(fs.readdirSync(path.join(f.dist, 'node_modules')).sort(), [...SEEDS].sort());
    const resolve = createRequire(path.join(f.dist, 'server.mjs'));
    for (const name of SEEDS) {
      assert.equal(resolve.resolve(name), path.join(f.dist, 'node_modules', name, 'index.cjs'));
      assert.equal(resolve(name), `${name}:synthetic`);
    }
    assert.deepEqual(stages(f), []);
  });
}

test('dependency preflight mismatch leaves all four previous outputs untouched and never bundles', t => {
  const f = fixture(t);
  f.lock.packages['node_modules/bcrypt'].version = '2.0.0';
  write(path.join(f.root, 'package-lock.json'), JSON.stringify(f.lock));
  const previous = snapshot(f.dist);
  const result = run(f);
  assertFailure(result);
  assert.deepEqual(snapshot(f.dist), previous);
  assert.equal(fs.existsSync(path.join(f.root, 'fixture-build-called.txt')), false);
  assert.deepEqual(stages(f), []);
});

test('bundle failure leaves previous outputs untouched and removes the temporary staged runtime', t => {
  const f = fixture(t, { bundleFailure: true });
  const previous = snapshot(f.dist);
  const result = run(f);
  assertFailure(result, /SYNTHETIC_BUNDLE_FAILURE/);
  assert.deepEqual(snapshot(f.dist), previous);
  assert.equal(fs.existsSync(path.join(f.root, 'fixture-build-called.txt')), true);
  assert.deepEqual(stages(f), []);
});

test('handled output-rename failure restores all previous outputs in reverse order', t => {
  const f = fixture(t, { renameFailure: true });
  const previous = snapshot(f.dist);
  const result = run(f);
  assertFailure(result, /SYNTHETIC_RENAME_FAILURE/);
  assert.doesNotMatch(result.stderr, /BUILD_OUTPUT_ROLLBACK_REVIEW_REQUIRED/);
  assert.deepEqual(snapshot(f.dist), previous);
  assert.deepEqual(stages(f), []);
});

test('rollback failure retains the unique stage and original backup for explicit review', t => {
  const f = fixture(t, { renameFailure: true, rollbackFailure: true });
  const oldServer = fs.readFileSync(path.join(f.dist, 'server.mjs'), 'utf8');
  const result = run(f);
  assertFailure(result, /BUILD_OUTPUT_ROLLBACK_REVIEW_REQUIRED/);
  const retained = stages(f);
  assert.equal(retained.length, 1);
  const backup = path.join(f.root, retained[0], 'previous-outputs', 'server.mjs');
  assert.equal(fs.readFileSync(backup, 'utf8'), oldServer);
  assert.equal(fs.lstatSync(path.join(f.root, retained[0])).isDirectory(), true);
  assert.equal(fs.lstatSync(path.join(f.root, retained[0])).isSymbolicLink(), false);
});

for (const relative of ['dist', 'dist/client', ...GENERATED.map(name => `dist/${name}`)]) {
  test(`unsafe generated-output link ${relative} is refused without touching its target`, t => {
    const f = fixture(t);
    const target = path.join(f.root, relative);
    const external = path.join(f.temporary, 'outside', relative.replaceAll('/', '-'));
    fs.mkdirSync(path.dirname(external), { recursive: true });
    fs.renameSync(target, external);
    fs.symlinkSync(external, target, fs.lstatSync(external).isDirectory() ? 'dir' : 'file');
    const previous = snapshot(f.dist);
    const outside = snapshot(external);
    const result = run(f);
    assertFailure(result, /UNSAFE_BUILD_PATH/);
    assert.deepEqual(snapshot(f.dist), previous);
    assert.deepEqual(snapshot(external), outside);
    assert.equal(fs.existsSync(path.join(f.root, 'fixture-build-called.txt')), false);
    assert.deepEqual(stages(f), []);
  });
}

for (const relative of ['server/app.mjs', 'server/db/schema.canonical.sql', 'client/dist/index.html']) {
  test(`unsafe source-file link ${relative} is refused before bundling`, t => {
    const f = fixture(t);
    const source = path.join(f.root, relative);
    const external = path.join(f.temporary, 'outside', relative.replaceAll('/', '-'));
    fs.mkdirSync(path.dirname(external), { recursive: true });
    fs.renameSync(source, external);
    fs.symlinkSync(external, source, 'file');
    const previous = snapshot(f.dist);
    const outside = snapshot(external);
    const result = run(f);
    assertFailure(result, /UNSAFE_BUILD_PATH/);
    assert.deepEqual(snapshot(f.dist), previous);
    assert.deepEqual(snapshot(external), outside);
    assert.equal(fs.existsSync(path.join(f.root, 'fixture-build-called.txt')), false);
    assert.deepEqual(stages(f), []);
  });
}

test('linked frontend source directory is refused before bundling', t => {
  const f = fixture(t);
  const source = path.join(f.root, 'client/dist');
  const external = path.join(f.temporary, 'outside-frontend');
  fs.renameSync(source, external);
  fs.symlinkSync(external, source, 'dir');
  const previous = snapshot(f.dist);
  const outside = snapshot(external);
  const result = run(f);
  assertFailure(result, /UNSAFE_BUILD_PATH/);
  assert.deepEqual(snapshot(f.dist), previous);
  assert.deepEqual(snapshot(external), outside);
  assert.equal(fs.existsSync(path.join(f.root, 'fixture-build-called.txt')), false);
  assert.deepEqual(stages(f), []);
});

test('nested frontend symlink is refused before staged outputs are installed', t => {
  const f = fixture(t);
  const external = path.join(f.temporary, 'outside-asset.txt');
  write(external, 'external synthetic asset should not be copied\n');
  fs.symlinkSync(external, path.join(f.root, 'client/dist/assets/link.txt'), 'file');
  const previous = snapshot(f.dist);
  const outside = snapshot(external);
  const result = run(f);
  assertFailure(result, /UNSAFE_FRONTEND_BUILD_ENTRY/);
  assert.deepEqual(snapshot(f.dist), previous);
  assert.deepEqual(snapshot(external), outside);
  assert.deepEqual(stages(f), []);
});
