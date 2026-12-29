import * as fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

// Read dependency metadata and bytes only. Never require/import installed code.
// This intentionally supports ordinary npm trees and a narrow, contained pnpm
// store layout, not arbitrary package links or dependency aliases/workspaces.
// Start with packages used by the application. Their loaders/helpers are
// collected recursively from each package's actual dependency resolution.
// A redundant top-level loader seed can resolve an unused second installed
// copy and collide with the dependency's logical npm-lock output location.
const DEFAULT_SEEDS = ['bcrypt', 'speakeasy', 'qrcode'];
const MAX_PACKAGES = 100;
const MAX_NODES = 50000;
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES = 256 * 1024 * 1024;
const knownPlans = new WeakSet();
const metadataFields = ['dependencies', 'optionalDependencies', 'peerDependencies', 'peerDependenciesMeta'];

function fail(code, detail = '') {
  throw new Error(`RUNTIME_${code}${detail ? ': ' + detail : ''}`);
}

function contained(root, candidate) {
  return candidate === root || candidate.startsWith(root + path.sep);
}

function posix(relative) {
  return relative.split(path.sep).join('/');
}

function nameOK(name) {
  return typeof name === 'string' && /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i.test(name)
    && name.split('/').every(part => part !== '.' && part !== '..' && part !== '@.' && part !== '@..');
}

function checkLockKey(key) {
  const pieces = key.split('/');
  let index = 0;
  while (index < pieces.length) {
    if (pieces[index++] !== 'node_modules') fail('INVALID_LOCK_KEY', key);
    let name = pieces[index++];
    if (name?.startsWith('@')) name += '/' + pieces[index++];
    if (!nameOK(name)) fail('INVALID_LOCK_KEY', key);
  }
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

function metadata(value, field, where) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_METADATA', `${where}/${field}`);
  return value;
}

function maybeStat(filename) {
  try { return fs.lstatSync(filename); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

function ordinaryDirectory(filename, code) {
  const stat = fs.lstatSync(filename);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(filename) !== filename)
    fail(code, filename);
  return stat;
}

function fingerprint(stat) {
  return [stat.dev, stat.ino, stat.size, stat.mode, stat.mtimeMs, stat.ctimeMs].join(':');
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// O_NOFOLLOW protects the final component. Canonical containment, descriptor
// identity, and before/after checks also catch ordinary concurrent source drift.
// The build still requires a quiescent owner-controlled workspace; this is not
// an operating-system sandbox against malicious concurrent directory renames.
function readContainedFile(folder, filename, limit = MAX_FILE_BYTES) {
  const actual = fs.realpathSync(filename);
  if (!contained(folder, actual)) fail('PACKAGE_PATH_ESCAPES', filename);
  if (!fs.lstatSync(actual).isFile()) fail('SPECIAL_FILE', filename);
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);
  const descriptor = fs.openSync(actual, flags);
  try {
    const before = fs.fstatSync(descriptor);
    if (!before.isFile()) fail('SPECIAL_FILE', filename);
    if (!Number.isSafeInteger(before.size) || before.size > limit) fail('FILE_SIZE_REVIEW_REQUIRED', filename);
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const amount = fs.readSync(descriptor, bytes, offset, bytes.length - offset, null);
      if (!amount) fail('SOURCE_CHANGED', filename);
      offset += amount;
    }
    if (fs.readSync(descriptor, Buffer.alloc(1), 0, 1, null)) fail('SOURCE_CHANGED', filename);
    const after = fs.fstatSync(descriptor);
    if (fs.realpathSync(filename) !== actual || fingerprint(before) !== fingerprint(after)
      || fingerprint(after) !== fingerprint(fs.statSync(actual))) fail('SOURCE_CHANGED', filename);
    return { bytes, sha256: sha256(bytes), size: bytes.length, mode: before.mode & 0o777,
      target: posix(path.relative(folder, actual)) };
  } finally { fs.closeSync(descriptor); }
}

function jsonFile(folder, filename, limit) {
  const record = readContainedFile(folder, filename, limit);
  let value;
  try { value = JSON.parse(record.bytes.toString('utf8')); }
  catch { fail('INVALID_JSON', filename); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_JSON', filename);
  return { value, sha256: record.sha256 };
}

function validateSourceLayout(modulesRoot, candidate, actual, name, version) {
  if (!contained(modulesRoot, candidate) || !contained(modulesRoot, actual)) fail('DEPENDENCY_ESCAPES', name);
  ordinaryDirectory(actual, 'INVALID_PACKAGE_DIRECTORY');
  const relative = path.relative(modulesRoot, actual).split(path.sep);
  if (candidate === actual && relative[0] !== '.pnpm') return;
  const packageParts = name.split('/');
  const base = name.replace('/', '+') + '@' + version;
  const storeName = relative[1] || '';
  const recognizedStoreName = storeName === base
    || (storeName.startsWith(base + '_') && /^[a-z0-9@+()._-]+$/i.test(storeName.slice(base.length + 1)));
  if (relative[0] !== '.pnpm' || !recognizedStoreName || relative[2] !== 'node_modules'
    || relative.length !== packageParts.length + 3
    || packageParts.some((part, index) => part !== relative[index + 3])) fail('UNRECOGNIZED_PACKAGE_LINK', name);
  ordinaryDirectory(path.join(modulesRoot, '.pnpm'), 'LINKED_PNPM_STORE');
  ordinaryDirectory(path.join(modulesRoot, '.pnpm', storeName), 'LINKED_PNPM_STORE');
}

function expectedDependency(root, modulesRoot, lock, parentLockKey, name) {
  const from = path.join(root, parentLockKey || '', 'package.json');
  for (const base of createRequire(from).resolve.paths(name) || []) {
    const candidate = path.join(base, name);
    if (!contained(modulesRoot, candidate)) continue;
    const lockKey = posix(path.relative(root, candidate));
    if (!Object.hasOwn(lock.packages, lockKey)) continue;
    checkLockKey(lockKey);
    return { lockKey, pinned: lock.packages[lockKey] };
  }
}

function actualDependency(from, name) {
  for (const base of createRequire(path.join(from, 'package.json')).resolve.paths(name) || []) {
    const candidate = path.join(base, name);
    if (maybeStat(candidate)) return candidate;
  }
}

function scanPackage(folder, budget) {
  const files = [];
  const ancestors = new Set();
  const rootMode = ordinaryDirectory(folder, 'INVALID_PACKAGE_DIRECTORY').mode & 0o777;
  function walk(filename, relative) {
    if (++budget.nodes > MAX_NODES) fail('FILE_SET_REVIEW_REQUIRED');
    const lexicalStat = fs.lstatSync(filename);
    const actual = fs.realpathSync(filename);
    if (!contained(folder, actual)) fail('PACKAGE_PATH_ESCAPES', filename);
    const stat = lexicalStat.isSymbolicLink() ? fs.statSync(actual) : lexicalStat;
    if (stat.isDirectory()) {
      if (ancestors.has(actual)) fail('PACKAGE_LINK_CYCLE', filename);
      const before = fingerprint(fs.statSync(actual));
      if (relative) files.push(Object.freeze({ path: posix(relative), type: 'directory',
        mode: stat.mode & 0o777, target: posix(path.relative(folder, actual)) }));
      ancestors.add(actual);
      for (const child of fs.readdirSync(filename).sort()) {
        // Dependency directories are resolved and copied separately by graph.
        if (child !== 'node_modules') walk(path.join(filename, child), path.join(relative, child));
      }
      ancestors.delete(actual);
      if (fs.realpathSync(filename) !== actual || before !== fingerprint(fs.statSync(actual)))
        fail('SOURCE_CHANGED', filename);
    } else if (stat.isFile()) {
      const record = readContainedFile(folder, filename);
      budget.bytes += record.size;
      if (budget.bytes > MAX_TOTAL_BYTES) fail('CONTENT_SIZE_REVIEW_REQUIRED');
      files.push(Object.freeze({ path: posix(relative), type: 'file', mode: record.mode,
        target: record.target, sha256: record.sha256, size: record.size }));
    } else fail('SPECIAL_FILE', filename);
  }
  walk(folder, '');
  return { files: Object.freeze(files.sort((a, b) => a.path.localeCompare(b.path))), rootMode };
}

/** Create a read-only, frozen, in-process dependency-and-content snapshot. */
export function collectRuntimePackages(root, { seeds = DEFAULT_SEEDS } = {}) {
  root = path.resolve(root);
  ordinaryDirectory(root, 'LINKED_WORKSPACE_ROOT');
  const modulesRoot = path.join(root, 'node_modules');
  ordinaryDirectory(modulesRoot, 'LINKED_MODULES_ROOT');
  const lockPath = path.join(root, 'package-lock.json');
  if (!fs.lstatSync(lockPath).isFile()) fail('LINKED_LOCKFILE', lockPath);
  const lockRecord = jsonFile(root, lockPath, 32 * 1024 * 1024);
  const lock = lockRecord.value;
  if (!lock.packages || typeof lock.packages !== 'object' || Array.isArray(lock.packages)) fail('INVALID_LOCKFILE');
  if (!Array.isArray(seeds) || !seeds.length || seeds.length > MAX_PACKAGES || seeds.some(name => !nameOK(name)))
    fail('INVALID_SEEDS');
  const frozenSeeds = Object.freeze([...seeds]);
  const found = new Map();
  function visit(name, parentLockKey, from, optional = false) {
    if (!nameOK(name)) fail('INVALID_PACKAGE_NAME', String(name));
    const candidate = actualDependency(from, name);
    if (!candidate) { if (optional) return; fail('MISSING_INSTALLED_DEPENDENCY', name); }
    const expected = expectedDependency(root, modulesRoot, lock, parentLockKey, name);
    if (!expected) fail('MISSING_LOCK_ENTRY', name);
    const { lockKey, pinned } = expected;
    if (!pinned || typeof pinned !== 'object' || pinned.link || typeof pinned.version !== 'string')
      fail('LOCK_MISMATCH', lockKey);
    const source = fs.realpathSync(candidate);
    validateSourceLayout(modulesRoot, candidate, source, name, pinned.version);
    const pkgRecord = jsonFile(source, path.join(source, 'package.json'), 1024 * 1024);
    const pkg = pkgRecord.value;
    if (pkg.name !== name || pkg.version !== pinned.version || (pinned.name !== undefined && pinned.name !== name))
      fail('LOCK_MISMATCH', lockKey);
    for (const field of metadataFields) {
      const actual = metadata(pkg[field], field, lockKey);
      const wanted = metadata(pinned[field], field, lockKey);
      if (JSON.stringify(canonical(actual)) !== JSON.stringify(canonical(wanted)))
        fail('DEPENDENCY_METADATA_MISMATCH', `${lockKey}/${field}`);
    }
    if (found.has(lockKey)) {
      if (found.get(lockKey).source !== source) fail('AMBIGUOUS_DEPENDENCY_SOURCE', lockKey);
      return;
    }
    found.set(lockKey, { lockKey, name, version: pinned.version, source, packageSha256: pkgRecord.sha256 });
    if (found.size > MAX_PACKAGES) fail('DEPENDENCY_SET_REVIEW_REQUIRED');
    for (const dep of Object.keys(pkg.dependencies || {}).sort())
      visit(dep, lockKey, source, Object.hasOwn(pkg.optionalDependencies || {}, dep));
    for (const dep of Object.keys(pkg.optionalDependencies || {}).sort()) visit(dep, lockKey, source, true);
    for (const dep of Object.keys(pkg.peerDependencies || {}).sort())
      visit(dep, lockKey, source, pkg.peerDependenciesMeta?.[dep]?.optional === true);
  }
  for (const name of frozenSeeds) visit(name, '', root);
  const budget = { nodes: 0, bytes: 0 };
  const entries = [...found.values()].sort((a, b) => a.lockKey.split('/').length - b.lockKey.split('/').length
    || a.lockKey.localeCompare(b.lockKey)).map(entry => {
    const scanned = scanPackage(entry.source, budget);
    if (scanned.files.find(file => file.path === 'package.json')?.sha256 !== entry.packageSha256)
      fail('SOURCE_CHANGED', entry.lockKey);
    return Object.freeze({ ...entry, ...scanned });
  });
  if (jsonFile(root, lockPath, 32 * 1024 * 1024).sha256 !== lockRecord.sha256) fail('SOURCE_CHANGED', lockPath);
  const plan = Object.freeze({ root, modulesRoot, seeds: frozenSeeds, lockSha256: lockRecord.sha256,
    entries: Object.freeze(entries) });
  knownPlans.add(plan);
  return plan;
}

function verifyPlan(plan) {
  const current = collectRuntimePackages(plan.root, { seeds: plan.seeds });
  if (JSON.stringify(current) !== JSON.stringify(plan)) fail('SOURCE_CHANGED');
}

/** Copy into a new/empty staging root; never merge with an existing package. */
export function copyRuntimePackages(plan, destination) {
  if (!knownPlans.has(plan)) fail('INVALID_PLAN');
  destination = path.resolve(destination);
  if (destination === plan.root || contained(plan.modulesRoot, destination)
    || plan.entries.some(entry => contained(destination, entry.source) || contained(entry.source, destination)))
    fail('STAGING_OVERLAPS_SOURCE', destination);
  ordinaryDirectory(path.dirname(destination), 'LINKED_STAGING_PARENT');
  const existing = maybeStat(destination);
  if (existing) {
    ordinaryDirectory(destination, 'INVALID_STAGING_DIRECTORY');
    if (fs.readdirSync(destination).length) fail('STAGING_NOT_EMPTY', destination);
  }
  verifyPlan(plan);
  if (!existing) fs.mkdirSync(destination, { mode: 0o700 });
  const created = new Set([destination]);
  const packageDirectories = [];
  const permissionRecords = [];
  let fileCount = 0;
  function ensureDirectory(directory) {
    if (!contained(destination, directory)) fail('OUTPUT_PATH_ESCAPES', directory);
    const pieces = path.relative(destination, directory).split(path.sep).filter(Boolean);
    let current = destination;
    ordinaryDirectory(current, 'STAGING_CHANGED');
    for (const piece of pieces) {
      current = path.join(current, piece);
      if (!created.has(current)) {
        fs.mkdirSync(current, { mode: 0o700 });
        created.add(current);
      }
      ordinaryDirectory(current, 'STAGING_CHANGED');
    }
  }
  for (const entry of plan.entries) {
    checkLockKey(entry.lockKey);
    const output = path.join(destination, entry.lockKey);
    ensureDirectory(output);
    packageDirectories.push({ directory: output, mode: entry.rootMode });
    for (const item of entry.files) {
      const target = path.join(output, item.path);
      if (!contained(output, target) || item.path.split('/').includes('node_modules')) fail('INVALID_MANIFEST_PATH', item.path);
      if (item.type === 'directory') {
        ensureDirectory(target);
        permissionRecords.push({ directory: target, mode: item.mode });
        continue;
      }
      ensureDirectory(path.dirname(target));
      const record = readContainedFile(entry.source, path.join(entry.source, item.path));
      if (record.sha256 !== item.sha256 || record.size !== item.size || record.mode !== item.mode || record.target !== item.target)
        fail('SOURCE_CHANGED', `${entry.lockKey}/${item.path}`);
      const descriptor = fs.openSync(target, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL
        | (fs.constants.O_NOFOLLOW || 0), 0o600);
      try { fs.writeFileSync(descriptor, record.bytes); }
      finally { fs.closeSync(descriptor); }
      const copied = readContainedFile(output, target);
      if (copied.sha256 !== item.sha256 || copied.size !== item.size) fail('COPY_VERIFICATION_FAILED', target);
      fs.chmodSync(target, item.mode);
      ++fileCount;
    }
  }
  verifyPlan(plan);
  // Keep every ancestor traversable during copying and apply source directory
  // modes only after all nested dependency packages have been installed.
  for (const record of [...permissionRecords, ...packageDirectories]
    .sort((a, b) => b.directory.split(path.sep).length - a.directory.split(path.sep).length))
    fs.chmodSync(record.directory, record.mode);
  for (const directory of created) {
    if (directory !== destination && !permissionRecords.some(record => record.directory === directory)
      && !packageDirectories.some(record => record.directory === directory)) fs.chmodSync(directory, 0o755);
  }
  const outputBudget = { nodes: 0, bytes: 0 };
  const comparable = files => files.map(({ target, ...record }) => record);
  for (const directory of created) ordinaryDirectory(directory, 'STAGING_CHANGED');
  for (const entry of plan.entries) {
    const output = path.join(destination, entry.lockKey);
    const copied = scanPackage(output, outputBudget);
    // The source may contain safe internal aliases, but staged output must not.
    if (copied.rootMode !== entry.rootMode || copied.files.some(item => fs.lstatSync(path.join(output, item.path)).isSymbolicLink())
      || JSON.stringify(comparable(copied.files)) !== JSON.stringify(comparable(entry.files)))
      fail('COPY_VERIFICATION_FAILED', entry.lockKey);
  }
  return Object.freeze({ destination, packages: plan.entries.length, files: fileCount });
}
