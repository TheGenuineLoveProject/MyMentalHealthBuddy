#!/usr/bin/env bash
set -euo pipefail
cd /home/runner/workspace
env -i PATH="$PATH" node --input-type=module <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = '/home/runner/workspace';
const file = 'client/postcss.config.js';
const expected = 'c14012cb0c28be42b5f7f84ff408983939df2597d4037c5409ee47814fc17b10';
const sha = data => createHash('sha256').update(data).digest('hex');
const gitEnv = { PATH: process.env.PATH, LC_ALL: 'C',
  GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_NO_REPLACE_OBJECTS: '1', GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
const git = (...args) => execFileSync('git', [
  '--no-pager', '--no-replace-objects', '--no-optional-locks',
  '-c', 'core.fsmonitor=false', ...args
], { cwd: root, env: gitEnv, timeout: 15000, maxBuffer: 1048576,
     stdio: ['ignore', 'pipe', 'ignore'] });
try {
  if (fs.realpathSync('.') !== root ||
      JSON.parse(fs.readFileSync('package.json', 'utf8')).name !== 'mymentalhealthbuddy' ||
      git('rev-parse', '--show-toplevel').toString().trim() !== root ||
      git('rev-parse', 'HEAD').toString().trim() !== '1bb84758325c07db62df23712482bbb83262c62c' ||
      git('branch', '--show-current').toString().trim() !== 'mmhb/deploy-ed35be885b6d') {
    throw new Error('PROJECT_IDENTITY_CHANGED');
  }
  if (fs.realpathSync(file) !== path.join(root, file)) {
    throw new Error('CONFIG_PATH_LINKED');
  }
  const workingConfigSha256 = sha(fs.readFileSync(file));
  let headConfigSha256 = null;
  try { headConfigSha256 = sha(git('cat-file', 'blob', `HEAD:${file}`)); } catch {}
  const req = createRequire(path.join(root, file));
  const installed = {};
  for (const name of ['vite', '@tailwindcss/postcss', 'tailwindcss', 'autoprefixer']) {
    try {
      let dir = path.dirname(req.resolve(name));
      while (true) {
        let manifest;
        try { manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch {}
        if (manifest?.name === name) { installed[name] = manifest.version; break; }
        const parent = path.dirname(dir);
        if (parent === dir) throw new Error('METADATA_UNAVAILABLE');
        dir = parent;
      }
    } catch { installed[name] = 'UNRESOLVED_OR_METADATA_UNAVAILABLE'; }
  }
  console.log('RESULT=' + JSON.stringify({
    status: 'READ_ONLY_RECEIPT_COMPLETE', node: process.version,
    workingConfigSha256, headConfigSha256,
    workingMatchesReviewed: workingConfigSha256 === expected,
    headConfigStatus: headConfigSha256 === null ? 'UNAVAILABLE' :
      headConfigSha256 === workingConfigSha256 ? 'MATCHES_WORKING' : 'DIFFERS_FROM_WORKING',
    installed, sourceWrites: 0, configExecuted: false,
    packagesInstalled: 0, buildRun: false, deployed: false
  }));
} catch (error) {
  const reason = ['PROJECT_IDENTITY_CHANGED', 'CONFIG_PATH_LINKED'].includes(error.message)
    ? error.message : 'READ_ONLY_INSPECTION_FAILED';
  console.log('RESULT=' + JSON.stringify({ status: 'STOPPED', reason,
    sourceWrites: 0, configExecuted: false, packagesInstalled: 0,
    buildRun: false, deployed: false }));
  process.exitCode = 1;
}
NODE
