import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import fsDefault from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { collectRuntimePackages, copyRuntimePackages } from './runtime-package.mjs';

// Entirely synthetic: fixture package names do not cause installed code to run.
// Each test owns one mkdtemp directory. No application, network or database runs.
const DEFAULT_SEEDS = ['bcrypt', 'speakeasy', 'qrcode'];
const DEFAULT_GRAPH_NAMES = [...DEFAULT_SEEDS, 'node-gyp-build', 'base32.js'];
const DEPENDENCY_FIELDS = ['dependencies', 'optionalDependencies', 'peerDependencies', 'peerDependenciesMeta'];

function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'mmhb-runtime-package-test-'));
  const root = path.join(temporary, 'project');
  const stage = path.join(temporary, 'stage');
  fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true });
  const rootPackage = { name: 'synthetic-runtime-fixture', version: '1.0.0', private: true, dependencies: {} };
  const lock = { name: rootPackage.name, version: rootPackage.version, lockfileVersion: 3, packages: {} };
  function writeLock() {
    lock.packages[''] = { name: rootPackage.name, version: rootPackage.version, dependencies: rootPackage.dependencies };
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(rootPackage, null, 2));
    fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify(lock, null, 2));
  }
  writeLock();
  t.after(() => {
    // Never clean a supplied project or a shared dependency directory.
    assert.equal(path.dirname(temporary), os.tmpdir());
    assert.ok(path.basename(temporary).startsWith('mmhb-runtime-package-test-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  });
  return { temporary, root, stage, rootPackage, lock, writeLock };
}

function packageAt(f, lockKey, name, version, options = {}) {
  const source = options.source || path.join(f.root, lockKey);
  const pkg = { name, version, main: 'index.cjs', type: 'commonjs', ...(options.metadata || {}) };
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'package.json'), JSON.stringify(pkg, null, 2));
  fs.writeFileSync(path.join(source, 'index.cjs'), options.code || `module.exports = ${JSON.stringify(`${name}@${version}`)};\n`);
  const pinned = { version, integrity: 'sha512-SYNTHETIC-NOT-A-REGISTRY-ARTIFACT' };
  for (const field of DEPENDENCY_FIELDS) if (Object.hasOwn(pkg, field)) pinned[field] = structuredClone(pkg[field]);
  if (pkg.engines) pinned.engines = structuredClone(pkg.engines);
  f.lock.packages[lockKey] = pinned;
  if (lockKey === `node_modules/${name}`) f.rootPackage.dependencies[name] = version;
  f.writeLock();
  return { name, version, source, lockKey, pkg };
}

function npmPackage(f, name, version = '1.0.0', options = {}) {
  return packageAt(f, options.lockKey || `node_modules/${name}`, name, version, options);
}

function pnpmSource(f, name, version, peerSuffix = '') {
  const encoded = name.replace('/', '+');
  return path.join(f.root, 'node_modules', '.pnpm', `${encoded}@${version}${peerSuffix}`, 'node_modules', name);
}

function linkTo(target, link) {
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(path.relative(path.dirname(link), target), link, 'dir');
}

function pnpmPackage(f, name, version = '1.0.0', options = {}) {
  const lockKey = options.lockKey || `node_modules/${name}`;
  const pkg = packageAt(f, lockKey, name, version, {
    ...options,
    source: options.source || pnpmSource(f, name, version, options.peerSuffix || ''),
  });
  if (options.topLink !== false) linkTo(pkg.source, path.join(f.root, `node_modules/${name}`));
  return pkg;
}

function assertOrdinaryTree(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    const stat = fs.lstatSync(file);
    assert.equal(stat.isSymbolicLink(), false, `Output contains a symlink: ${file}`);
    assert.ok(stat.isDirectory() || stat.isFile(), `Output contains a special file: ${file}`);
    assert.notEqual(entry.name, '.pnpm', 'Physical package-store layout must not be copied');
    if (stat.isDirectory()) assertOrdinaryTree(file);
  }
}

function copied(f, seeds) {
  const plan = collectRuntimePackages(f.root, seeds ? { seeds } : undefined);
  copyRuntimePackages(plan, f.stage);
  assertOrdinaryTree(f.stage);
  return plan;
}

function stageRequire(f, lockKey = '') {
  return createRequire(path.join(f.stage, lockKey, 'package.json'));
}

function canonicalDefaultGraph(f) {
  const gyp = pnpmPackage(f, 'node-gyp-build', '4.8.4', { topLink: false });
  const base32 = pnpmPackage(f, 'base32.js', '0.1.0', { topLink: false });
  const bcrypt = pnpmPackage(f, 'bcrypt', '6.0.0', {
    metadata: { dependencies: { 'node-gyp-build': '^4.8.4' } },
    code: "module.exports = require('node-gyp-build');\n",
  });
  const speakeasy = pnpmPackage(f, 'speakeasy', '2.0.0', {
    metadata: { dependencies: { 'base32.js': '0.1.0' } },
    code: "module.exports = require('base32.js');\n",
  });
  const qrcode = npmPackage(f, 'qrcode');
  linkTo(gyp.source, path.join(path.dirname(bcrypt.source), 'node-gyp-build'));
  linkTo(base32.source, path.join(path.dirname(speakeasy.source), 'base32.js'));
  // The loader packages are dependency edges, not direct runtime roots.
  for (const name of ['node-gyp-build', 'base32.js']) delete f.rootPackage.dependencies[name];
  f.writeLock();
  return { bcrypt, speakeasy, qrcode, gyp, base32 };
}

function unusedTopLevelCopy(f, dependency) {
  const target = path.join(f.root, dependency.lockKey);
  fs.cpSync(dependency.source, target, { recursive: true });
  const code = 'throw new Error("An unused top-level dependency copy was loaded");\n';
  fs.writeFileSync(path.join(target, 'index.cjs'), code);
  assert.equal(fs.readFileSync(path.join(target, 'package.json'), 'utf8'),
    fs.readFileSync(path.join(dependency.source, 'package.json'), 'utf8'));
  assert.notEqual(fs.readFileSync(path.join(target, 'index.cjs'), 'utf8'),
    fs.readFileSync(path.join(dependency.source, 'index.cjs'), 'utf8'));
  return target;
}

test('three default runtime roots collect all five synthetic packages through dependency edges', t => {
  const f = fixture(t);
  const graph = canonicalDefaultGraph(f);
  const plan = copied(f);
  assert.deepEqual(plan.seeds, DEFAULT_SEEDS);
  assert.deepEqual(plan.entries.map(entry => entry.name).sort(), [...DEFAULT_GRAPH_NAMES].sort());
  assert.equal(plan.entries.find(entry => entry.name === 'node-gyp-build').source, graph.gyp.source);
  assert.equal(plan.entries.find(entry => entry.name === 'base32.js').source, graph.base32.source);
  assert.equal(stageRequire(f)('bcrypt'), 'node-gyp-build@4.8.4');
  assert.equal(stageRequire(f)('node-gyp-build'), 'node-gyp-build@4.8.4');
  assert.equal(stageRequire(f)('speakeasy'), 'base32.js@0.1.0');
  assert.equal(stageRequire(f)('base32.js'), 'base32.js@0.1.0');
  assert.equal(stageRequire(f)('qrcode'), 'qrcode@1.0.0');
});

for (const [name, field, parentField] of [
  ['node-gyp-build', 'gyp', 'bcrypt'],
  ['base32.js', 'base32', 'speakeasy'],
]) {
  test(`an unused top-level ${name} copy with matching metadata and different bytes is not a runtime root`, t => {
    const f = fixture(t);
    const graph = canonicalDefaultGraph(f);
    const unused = unusedTopLevelCopy(f, graph[field]);
    const before = fs.readFileSync(path.join(unused, 'index.cjs'), 'utf8');
    const plan = copied(f);
    const entry = plan.entries.find(item => item.name === name);
    assert.equal(entry.source, graph[field].source);
    assert.equal(plan.entries.filter(item => item.name === name).length, 1);
    assert.equal(stageRequire(f)(graph[parentField].name), `${name}@${graph[field].version}`);
    assert.equal(stageRequire(f)(name), `${name}@${graph[field].version}`);
    assert.equal(fs.readFileSync(path.join(unused, 'index.cjs'), 'utf8'), before);
    assert.equal(fs.readFileSync(path.join(f.stage, entry.lockKey, 'index.cjs'), 'utf8'),
      fs.readFileSync(path.join(graph[field].source, 'index.cjs'), 'utf8'));
  });

  test(`the required canonical ${name} dependency cannot be missing`, t => {
    const f = fixture(t);
    const graph = canonicalDefaultGraph(f);
    const link = path.join(path.dirname(graph[parentField].source), name);
    fs.unlinkSync(link);
    fs.rmSync(graph[field].source, { recursive: true });
    assert.throws(() => collectRuntimePackages(f.root), {
      message: `RUNTIME_MISSING_INSTALLED_DEPENDENCY: ${name}`,
    });
    assert.equal(fs.existsSync(f.stage), false);
  });

  test(`a canonical ${name} version mismatch is rejected despite a valid unused top-level copy`, t => {
    const f = fixture(t);
    const graph = canonicalDefaultGraph(f);
    unusedTopLevelCopy(f, graph[field]);
    const filename = path.join(graph[field].source, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(filename, 'utf8'));
    pkg.version = '99.0.0';
    fs.writeFileSync(filename, JSON.stringify(pkg, null, 2));
    assert.throws(() => collectRuntimePackages(f.root), {
      message: `RUNTIME_LOCK_MISMATCH: node_modules/${name}`,
    });
    assert.equal(fs.existsSync(f.stage), false);
  });

  test(`an explicitly requested conflicting ${name} seed still fails the source-collision guard`, t => {
    const f = fixture(t);
    const graph = canonicalDefaultGraph(f);
    unusedTopLevelCopy(f, graph[field]);
    assert.throws(() => collectRuntimePackages(f.root, { seeds: [...DEFAULT_SEEDS, name] }), {
      message: `RUNTIME_AMBIGUOUS_DEPENDENCY_SOURCE: node_modules/${name}`,
    });
    assert.equal(fs.existsSync(f.stage), false);
  });
}

test('different dependency sources required by two runtime parents still fail the source-collision guard', t => {
  const f = fixture(t);
  const graph = canonicalDefaultGraph(f);
  const other = unusedTopLevelCopy(f, graph.gyp);
  const filename = path.join(graph.speakeasy.source, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(filename, 'utf8'));
  pkg.dependencies['node-gyp-build'] = '^4.8.4';
  fs.writeFileSync(filename, JSON.stringify(pkg, null, 2));
  f.lock.packages[graph.speakeasy.lockKey].dependencies = structuredClone(pkg.dependencies);
  f.writeLock();
  const fromSpeakeasy = createRequire(path.join(graph.speakeasy.source, 'package.json'));
  assert.equal(fromSpeakeasy.resolve('node-gyp-build'), path.join(other, 'index.cjs'));
  assert.throws(() => collectRuntimePackages(f.root), {
    message: 'RUNTIME_AMBIGUOUS_DEPENDENCY_SOURCE: node_modules/node-gyp-build',
  });
  assert.equal(fs.existsSync(f.stage), false);
});

test('regular npm layout packages dependencies at exact npm-lock paths', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt', '6.0.0', { metadata: { dependencies: { 'node-gyp-build': '^4.8.4' } } });
  npmPackage(f, 'node-gyp-build', '4.8.4');
  const plan = copied(f, ['bcrypt']);
  assert.deepEqual(plan.entries.map(entry => entry.lockKey).sort(), ['node_modules/bcrypt', 'node_modules/node-gyp-build']);
  assert.equal(stageRequire(f).resolve('bcrypt'), path.join(f.stage, 'node_modules/bcrypt/index.cjs'));
  assert.equal(stageRequire(f)('node-gyp-build'), 'node-gyp-build@4.8.4');
});

test('contained direct pnpm links become an ordinary npm layout, including scoped names', t => {
  const f = fixture(t);
  const addon = pnpmPackage(f, '@fixture/addon', '1.2.3');
  const seed = pnpmPackage(f, 'bcrypt', '6.0.0', {
    metadata: { dependencies: { '@fixture/addon': '^1.2.3' } },
    code: "module.exports = require('@fixture/addon');\n",
  });
  linkTo(addon.source, path.join(path.dirname(seed.source), '@fixture/addon'));
  copied(f, ['bcrypt']);
  assert.equal(stageRequire(f)('bcrypt'), '@fixture/addon@1.2.3');
  assert.equal(fs.existsSync(path.join(f.stage, 'node_modules/.pnpm')), false);
});

test('a recognized pnpm peer-suffixed slot retains its canonical peer dependency', t => {
  const f = fixture(t);
  const peer = pnpmPackage(f, 'fixture-peer', '1.0.0');
  const seed = pnpmPackage(f, 'bcrypt', '6.0.0', {
    peerSuffix: '_fixture-peer@1.0.0',
    metadata: { peerDependencies: { 'fixture-peer': '^1.0.0' } },
    code: "module.exports = require('fixture-peer');\n",
  });
  linkTo(peer.source, path.join(path.dirname(seed.source), 'fixture-peer'));
  copied(f, ['bcrypt']);
  assert.equal(stageRequire(f)('bcrypt'), 'fixture-peer@1.0.0');
});

test('contained internal file and directory links are copied as ordinary independent files', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  fs.mkdirSync(path.join(pkg.source, 'data'));
  fs.writeFileSync(path.join(pkg.source, 'data', 'value.txt'), 'synthetic contained data');
  fs.symlinkSync('data/value.txt', path.join(pkg.source, 'file-alias.txt'));
  fs.symlinkSync('data', path.join(pkg.source, 'directory-alias'), 'dir');
  copied(f, ['bcrypt']);
  const output = path.join(f.stage, 'node_modules/bcrypt');
  assert.equal(fs.readFileSync(path.join(output, 'file-alias.txt'), 'utf8'), 'synthetic contained data');
  assert.equal(fs.readFileSync(path.join(output, 'directory-alias', 'value.txt'), 'utf8'), 'synthetic contained data');
  assert.equal(fs.lstatSync(path.join(output, 'file-alias.txt')).isSymbolicLink(), false);
  assert.equal(fs.lstatSync(path.join(output, 'directory-alias')).isSymbolicLink(), false);
});

test('pnpm canonical dependency graph wins over an incorrect top-level dependency version', t => {
  const f = fixture(t);
  const top = pnpmPackage(f, 'shared', '2.0.0');
  const nested = pnpmPackage(f, 'shared', '1.0.0', {
    lockKey: 'node_modules/parent/node_modules/shared', topLink: false,
  });
  const parent = pnpmPackage(f, 'parent', '1.0.0', {
    metadata: { dependencies: { shared: '^1.0.0' } },
    code: "module.exports = require('shared');\n",
  });
  linkTo(nested.source, path.join(path.dirname(parent.source), 'shared'));
  const plan = copied(f, ['parent', 'shared']);
  assert.ok(plan.entries.some(entry => entry.lockKey === nested.lockKey));
  assert.ok(plan.entries.some(entry => entry.lockKey === top.lockKey));
  assert.equal(stageRequire(f)('parent'), 'shared@1.0.0');
  assert.equal(stageRequire(f)('shared'), 'shared@2.0.0');
  assert.equal(stageRequire(f, 'node_modules/parent').resolve('shared'), path.join(f.stage, nested.lockKey, 'index.cjs'));
});

test('nested npm versions survive copying without copying unrelated nested packages', t => {
  const f = fixture(t);
  const parent = npmPackage(f, 'parent', '1.0.0', {
    metadata: { dependencies: { shared: '^1.0.0' } },
    code: "module.exports = require('shared');\n",
  });
  npmPackage(f, 'shared', '2.0.0');
  const nested = npmPackage(f, 'shared', '1.0.0', { lockKey: 'node_modules/parent/node_modules/shared' });
  const unwanted = path.join(parent.source, 'node_modules', 'unwanted');
  fs.mkdirSync(unwanted, { recursive: true });
  fs.writeFileSync(path.join(unwanted, 'not-part-of-the-graph.txt'), 'synthetic unused file');
  copied(f, ['parent', 'shared']);
  assert.equal(stageRequire(f)('parent'), 'shared@1.0.0');
  assert.equal(stageRequire(f)('shared'), 'shared@2.0.0');
  assert.equal(stageRequire(f, 'node_modules/parent').resolve('shared'), path.join(f.stage, nested.lockKey, 'index.cjs'));
  assert.equal(fs.existsSync(path.join(f.stage, 'node_modules/parent/node_modules/unwanted')), false);
});

test('a runtime-package plan and its manifests are immutable', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  assert.ok(Object.isFrozen(plan));
  assert.ok(Object.isFrozen(plan.entries));
  for (const entry of plan.entries) {
    assert.ok(Object.isFrozen(entry));
    assert.ok(Object.isFrozen(entry.files));
    for (const file of entry.files) assert.ok(Object.isFrozen(file));
  }
});

test('an external package source link is rejected even with matching lock metadata', t => {
  const f = fixture(t);
  const pkg = packageAt(f, 'node_modules/bcrypt', 'bcrypt', '6.0.0', { source: path.join(f.temporary, 'outside', 'bcrypt') });
  linkTo(pkg.source, path.join(f.root, 'node_modules/bcrypt'));
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('an arbitrary contained local package link is not accepted as a pnpm package', t => {
  const f = fixture(t);
  const pkg = packageAt(f, 'node_modules/bcrypt', 'bcrypt', '6.0.0', { source: path.join(f.root, 'node_modules/local-copy') });
  linkTo(pkg.source, path.join(f.root, 'node_modules/bcrypt'));
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('a linked node_modules root is rejected', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  const modules = path.join(f.root, 'node_modules');
  const relocated = path.join(f.temporary, 'relocated-modules');
  fs.renameSync(modules, relocated);
  linkTo(relocated, modules);
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('installed version differing from its exact npm-lock entry is rejected', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt', '6.0.0');
  f.lock.packages['node_modules/bcrypt'].version = '5.1.1';
  f.writeLock();
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

for (const field of DEPENDENCY_FIELDS) {
  test(`mismatched ${field} metadata is rejected`, t => {
    const f = fixture(t);
    const metadata = field === 'peerDependenciesMeta'
      ? { peerDependencies: { helper: '^1.0.0' }, peerDependenciesMeta: { helper: { optional: true } } }
      : { [field]: { helper: '^1.0.0' } };
    npmPackage(f, 'bcrypt', '6.0.0', { metadata });
    npmPackage(f, 'helper', '1.0.0');
    f.lock.packages['node_modules/bcrypt'][field] = field === 'peerDependenciesMeta'
      ? { helper: { optional: false } }
      : { helper: '^2.0.0' };
    f.writeLock();
    assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
  });
}

test('npm-lock link entries are rejected', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  f.lock.packages['node_modules/bcrypt'].link = true;
  f.writeLock();
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('a pnpm slot whose version disagrees with package metadata is rejected', t => {
  const f = fixture(t);
  const pkg = pnpmPackage(f, 'bcrypt', '6.0.0', { source: pnpmSource(f, 'bcrypt', '5.1.1') });
  assert.equal(fs.existsSync(path.join(pkg.source, 'package.json')), true);
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('a pnpm slot whose name disagrees with the package identity is rejected', t => {
  const f = fixture(t);
  pnpmPackage(f, 'bcrypt', '6.0.0', {
    source: path.join(f.root, 'node_modules/.pnpm/not-bcrypt@6.0.0/node_modules/bcrypt'),
  });
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('package.json symlink escape is rejected before packaging', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  const external = path.join(f.temporary, 'external-package.json');
  fs.renameSync(path.join(pkg.source, 'package.json'), external);
  fs.symlinkSync(external, path.join(pkg.source, 'package.json'));
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('package-file symlink escape is rejected', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  const external = path.join(f.temporary, 'external-synthetic.txt');
  fs.writeFileSync(external, 'harmless synthetic escape target');
  fs.symlinkSync(external, path.join(pkg.source, 'escape.txt'));
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('a directory-link cycle cannot be collected', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  fs.symlinkSync('.', path.join(pkg.source, 'cycle'), 'dir');
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('special filesystem objects are rejected without reading their contents', t => {
  if (process.platform === 'win32') { t.skip('POSIX FIFO fixture is unavailable on Windows'); return; }
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  const fifo = path.join(pkg.source, 'special.fifo');
  const made = spawnSync('mkfifo', [fifo], { encoding: 'utf8', timeout: 5000 });
  if (made.error?.code === 'ENOENT') { t.skip('mkfifo unavailable; special-file case unrun'); return; }
  assert.equal(made.status, 0, 'Synthetic FIFO creation failed');
  assert.ok(fs.lstatSync(fifo).isFIFO());
  assert.throws(() => collectRuntimePackages(f.root, { seeds: ['bcrypt'] }));
});

test('same-length source changes with restored timestamps invalidate copying', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt', '1.0.0', { code: "module.exports = 'first';\n" });
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  const entry = path.join(pkg.source, 'index.cjs');
  const oldStat = fs.statSync(entry);
  fs.writeFileSync(entry, "module.exports = 'other';\n");
  fs.utimesSync(entry, oldStat.atime, oldStat.mtime);
  assert.equal(fs.statSync(entry).size, oldStat.size);
  assert.throws(() => copyRuntimePackages(plan, f.stage));
});

test('source mutation after the first staged write is detected before copy succeeds', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt', '1.0.0', { code: "module.exports = 'first';\n" });
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  const sourceEntry = path.join(pkg.source, 'index.cjs');
  const originalWrite = fsDefault.writeFileSync;
  let injected = false;
  fsDefault.writeFileSync = function (...args) {
    const result = originalWrite.apply(this, args);
    // The copier writes to an exclusive staging descriptor, not to a filename.
    // Modify only this test's synthetic source after a real output write.
    if (!injected && typeof args[0] === 'number') {
      injected = true;
      originalWrite(sourceEntry, "module.exports = 'other';\n");
    }
    return result;
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => copyRuntimePackages(plan, f.stage));
    assert.equal(injected, true, 'The mid-copy mutation must actually have occurred');
  } finally {
    fsDefault.writeFileSync = originalWrite;
    syncBuiltinESMExports();
  }
});

test('final verification rejects corruption of an earlier file after its immediate-copy check', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt', '1.0.0', { code: "module.exports = 'first';\n" });
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  const earlierOutput = path.join(f.stage, 'node_modules/bcrypt/index.cjs');
  const originalWrite = fsDefault.writeFileSync;
  let stagedWrites = 0;
  let injected = false;
  fsDefault.writeFileSync = function (...args) {
    const result = originalWrite.apply(this, args);
    if (typeof args[0] === 'number' && ++stagedWrites === 2) {
      // index.cjs was the first write and its immediate comparison has passed.
      assert.equal(fs.readFileSync(earlierOutput, 'utf8'), "module.exports = 'first';\n");
      originalWrite(earlierOutput, "module.exports = 'other';\n");
      injected = true;
    }
    return result;
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => copyRuntimePackages(plan, f.stage), /^Error: RUNTIME_COPY_VERIFICATION_FAILED/);
    assert.equal(injected, true, 'Corruption must actually occur after the first per-file comparison');
    assert.equal(stagedWrites, 2);
  } finally {
    fsDefault.writeFileSync = originalWrite;
    syncBuiltinESMExports();
  }
});

test('lockfile bytes changing after collection invalidate copying', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  f.lock.packages['node_modules/bcrypt'].integrity = 'sha512-SYNTHETIC-CHANGED-AFTER-COLLECTION';
  f.writeLock();
  assert.throws(() => copyRuntimePackages(plan, f.stage));
});

test('a copied or caller-forged plan is rejected without creating an output tree', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  assert.throws(() => copyRuntimePackages({ ...plan }, f.stage));
  assert.equal(fs.existsSync(f.stage), false);
});

test('package.json changes after collection invalidate copying', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  fs.writeFileSync(path.join(pkg.source, 'package.json'), JSON.stringify({ ...pkg.pkg, version: '9.0.0' }));
  assert.throws(() => copyRuntimePackages(plan, f.stage));
});

test('a new symlink introduced after collection invalidates copying', t => {
  const f = fixture(t);
  const pkg = npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  const external = path.join(f.temporary, 'late-synthetic.txt');
  fs.writeFileSync(external, 'harmless synthetic late escape target');
  fs.symlinkSync(external, path.join(pkg.source, 'late-link.txt'));
  assert.throws(() => copyRuntimePackages(plan, f.stage));
});

test('copying refuses an existing destination and leaves existing files unchanged', t => {
  const f = fixture(t);
  npmPackage(f, 'bcrypt');
  const plan = collectRuntimePackages(f.root, { seeds: ['bcrypt'] });
  fs.mkdirSync(f.stage);
  const sentinel = path.join(f.stage, 'sentinel.txt');
  fs.writeFileSync(sentinel, 'preserve existing output');
  assert.throws(() => copyRuntimePackages(plan, f.stage));
  assert.equal(fs.readFileSync(sentinel, 'utf8'), 'preserve existing output');
  assert.deepEqual(fs.readdirSync(f.stage), ['sentinel.txt']);
});
