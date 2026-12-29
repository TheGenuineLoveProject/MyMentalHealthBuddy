import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(path.join(root, 'package.json'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json')));
const floors = {
  'proxy-addr': '2.0.8',
  'source-map-js': '1.2.2',
  'brace-expansion': '5.0.12',
  '@grpc/grpc-js': '1.14.5',
  compression: '1.8.2',
  sharp: '0.35.5',
  'ip-address': '10.7.4',
  dompurify: '3.4.17',
  'body-parser': '1.20.9',
  systeminformation: '5.33.16',
  qs: '6.16.1',
  minimatch: '11.0.1',
  zod: '4.6.6',
  vite: '8.1.6',
  '@vitest/mocker': '4.1.12',
  vitest: '4.1.12',
  '@vitest/coverage-v8': '4.1.12',
  'postcss-selector-parser': '7.1.6'
};
const atLeast = (actual, floor) => {
  const a = actual.split('.').map(Number);
  const b = floor.split('.').map(Number);
  assert(a.every(Number.isInteger), `Unexpected version ${actual}`);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
};
for (const [name, floor] of Object.entries(floors)) {
  const entries = Object.entries(lock.packages).filter(([p]) => p.endsWith(`node_modules/${name}`));
  assert(entries.length, `${name} missing from lockfile`);
  for (const [p, pkg] of entries) {
    assert(atLeast(pkg.version, floor), `${p}@${pkg.version} is vulnerable`);
    const installed = JSON.parse(fs.readFileSync(path.join(root, p, 'package.json')));
    assert.equal(installed.version, pkg.version, `${p} differs from lock`);
  }
  console.log(`PASS ${name} >= ${floor}`);
}
// Historical repair-kit fixtures are immutable evidence, not install targets.
// Check both active package boundaries and the alternate publishing lock instead.
const optionalFloors = { ...floors, uuid: '11.1.1', esbuild: '0.25.0', glob: '14.0.2' };
const previewLock = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/mockup-sandbox/package-lock.json')));
for (const [label, candidate] of [['npm', lock], ['private preview', previewLock]]) {
  for (const [p, pkg] of Object.entries(candidate.packages)) {
    const name = p.split('node_modules/').at(-1);
    if (optionalFloors[name]) {
      // The standalone preview uses Vite's maintained 7.x line; the app uses 8.x.
      const floor = name === 'vite' && pkg.version.startsWith('7.') ? '7.3.7' : optionalFloors[name];
      assert(atLeast(pkg.version, floor), `${label}: ${p}@${pkg.version} is vulnerable`);
    }
  }
}
const pnpmLock = fs.readFileSync(path.join(root, 'pnpm-lock.yaml'), 'utf8');
assert.match(pnpmLock, /^lockfileVersion: '9\.0'$/m, 'Revisit pnpm lock parser after format changes');
const pnpmEntries = [...pnpmLock.matchAll(/^  '?(@?[^'\s]+)@(\d+\.\d+\.\d+)'?:$/gm)];
for (const name of Object.keys(floors)) {
  assert(pnpmEntries.some(([, packageName]) => packageName === name), `${name} missing from pnpm lock`);
}
for (const [, name, version] of pnpmEntries) {
  if (optionalFloors[name]) {
    assert(atLeast(version, optionalFloors[name]), `pnpm: ${name}@${version} is vulnerable`);
  }
}
for (const name of new Set([...Object.keys(manifest.overrides), ...Object.keys(manifest.pnpm.overrides)])) {
  const npmValue = manifest.overrides[name] === '$braces' ? manifest.devDependencies.braces : manifest.overrides[name];
  assert.equal(manifest.pnpm.overrides[name], npmValue, `npm/pnpm override drift for ${name}`);
}
console.log('PASS active npm/preview/pnpm locks and override parity');
for (const [p, pkg] of Object.entries(lock.packages)) {
  if (pkg.link) assert(lock.packages[pkg.resolved]?.version, `Broken lockfile link: ${p}`);
  if (p.endsWith('node_modules/braces')) {
    assert.equal(pkg.resolved, 'vendor/braces', `Unpatched braces: ${p}`);
  }
}
assert.equal(manifest.overrides.braces, '$braces');
assert.equal(manifest.devDependencies.braces, 'file:vendor/braces');
assert.equal(manifest.pnpm.overrides.braces, 'file:vendor/braces');
const patched = require('braces');
assert.equal(require('braces/package.json').name, '@mmhb/braces');
assert.deepEqual(patched.expand('{a,b}'), ['a', 'b']);
// Check the actual consumer resolution, not just a top-level copy.
const chokidarRequire = createRequire(require.resolve('chokidar'));
assert.equal(chokidarRequire('braces/package.json').name, '@mmhb/braces');
assert.throws(() => chokidarRequire('braces').compile('{'.repeat(4000) + 'a,b' + '}'.repeat(4000)), SyntaxError);
console.log('PASS local braces patch and consumer resolution');
console.log('DEPENDENCY_PATCHES_VERIFY_PASS');
