#!/usr/bin/env bash
(
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" node --input-type=module <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const root = '/home/runner/workspace';
const sha = data => createHash('sha256').update(data).digest('hex');
const reviewedLock = '8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254';
const git = (...args) => execFileSync('git', [
  '--no-pager', '--no-replace-objects', '--no-optional-locks',
  '-c', 'core.fsmonitor=false', ...args
], { timeout: 15000, maxBuffer: 16777216, stdio: ['ignore', 'pipe', 'ignore'],
  env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } });

function read(file) {
  const before = fs.statSync(file);
  if (!before.isFile() || before.size > 16777216) throw Error('FILE_NOT_BOUNDED');
  const raw = fs.readFileSync(file);
  const after = fs.statSync(file);
  if (['dev','ino','size','mtimeMs','ctimeMs'].some(k => before[k] !== after[k]))
    throw Error('INPUT_CHANGED');
  return raw;
}
function locate(from) {
  try {
    const req = createRequire(path.join(root, from));
    let dir = path.dirname(req.resolve('autoprefixer'));
    while (true) {
      const metadata = path.join(dir, 'package.json');
      if (fs.existsSync(metadata)) {
        const raw = read(metadata), pkg = JSON.parse(raw);
        if (pkg.name === 'autoprefixer') {
          const real = fs.realpathSync(dir);
          const label = value => value.startsWith(root + path.sep)
            ? path.relative(root, value) : 'OUTSIDE_WORKSPACE';
          return { version: pkg.version, packagePath: label(dir),
            realPackagePath: label(real), metadataSha256: sha(raw) };
        }
      }
      const parent = path.dirname(dir);
      if (parent === dir) throw Error('PACKAGE_METADATA_UNAVAILABLE');
      dir = parent;
    }
  } catch { return { status: 'RESOLUTION_OR_METADATA_UNAVAILABLE' }; }
}
try {
  const manifestRaw = read('package.json');
  const manifest = JSON.parse(manifestRaw);
  if (fs.realpathSync('.') !== root || manifest.name !== 'mymentalhealthbuddy' ||
      git('rev-parse','--show-toplevel').toString().trim() !== root ||
      git('rev-parse','HEAD').toString().trim() !== '1bb84758325c07db62df23712482bbb83262c62c' ||
      git('branch','--show-current').toString().trim() !== 'mmhb/deploy-ed35be885b6d')
    throw Error('PROJECT_IDENTITY_CHANGED');
  if (fs.realpathSync('package-lock.json') !== path.join(root,'package-lock.json'))
    throw Error('LOCKFILE_PATH_LINKED');
  const lockRaw = read('package-lock.json'), lock = JSON.parse(lockRaw);
  const lockEntries = Object.entries(lock.packages || {})
    .filter(([p]) => p === 'node_modules/autoprefixer' || p.endsWith('/node_modules/autoprefixer'))
    .map(([p,v]) => ({ path: p, version: v.version ?? null, link: v.link === true }));
  const resolved = { root: locate('package.json'), client: locate('client/postcss.config.js') };
  if (sha(read('package.json')) !== sha(manifestRaw) ||
      sha(read('package-lock.json')) !== sha(lockRaw)) throw Error('INPUT_CHANGED');
  console.log('RESULT=' + JSON.stringify({
    commandId: 'MMHB_AUTOPREFIXER_ORIGIN', status: 'READ_ONLY_INSPECTION_COMPLETE',
    packageSha256: sha(manifestRaw), lockSha256: sha(lockRaw),
    lockMatchesReviewed: sha(lockRaw) === reviewedLock,
    lockfileVersion: lock.lockfileVersion, lockEntries,
    declared: { dependencies: manifest.dependencies?.autoprefixer ?? null,
      devDependencies: manifest.devDependencies?.autoprefixer ?? null,
      optionalDependencies: manifest.optionalDependencies?.autoprefixer ?? null },
    rootShrinkwrapPresent: fs.existsSync('npm-shrinkwrap.json'), resolved,
    sourceWrites: 0, packageExecuted: false, npmExecuted: false,
    packagesInstalled: 0, buildRun: false, deployed: false
  }));
} catch (error) {
  const known = ['PROJECT_IDENTITY_CHANGED','LOCKFILE_PATH_LINKED','INPUT_CHANGED','FILE_NOT_BOUNDED'];
  console.log('RESULT=' + JSON.stringify({ commandId: 'MMHB_AUTOPREFIXER_ORIGIN',
    status: 'STOPPED', reason: known.includes(error.message) ? error.message : 'INSPECTION_FAILED',
    sourceWrites: 0, packageExecuted: false, npmExecuted: false,
    packagesInstalled: 0, buildRun: false, deployed: false }));
  process.exitCode = 1;
}
NODE
)
