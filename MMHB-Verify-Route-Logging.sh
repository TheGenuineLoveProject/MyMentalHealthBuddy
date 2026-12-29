#!/usr/bin/env bash
set -euo pipefail

# Review the November 13, 2026 GitHub revisions in a disposable worktree.
# Requires Bash, Git, Node.js 24, npm, and access to GitHub and the npm registry.
unset GIT_DIR GIT_COMMON_DIR GIT_WORK_TREE GIT_INDEX_FILE NODE_OPTIONS NODE_COMPILE_CACHE
node -e 'if (+process.versions.node.split(".")[0] !== 24) throw new Error("Use Node.js 24 for this review.")'

review_root="$(mktemp -d "${TMPDIR:-/tmp}/mmhb-logging.XXXXXX")"
trap 'rm -rf -- "$review_root"' EXIT
repo_dir="$review_root/git"
worktree="$review_root/candidate"
middleware='server/middleware/requestId.mjs'
export GIT_TERMINAL_PROMPT=0

git init --quiet "$repo_dir"
git -C "$repo_dir" remote add origin 'https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy.git'
git -C "$repo_dir" config remote.origin.promisor true
git -C "$repo_dir" config remote.origin.partialclonefilter blob:none
git -C "$repo_dir" fetch --quiet --no-tags --depth=12 --filter=blob:none origin \
  refs/heads/integration:refs/mmhb-review/integration \
  refs/pull/32/head:refs/mmhb-review/pr32 \
  refs/pull/36/head:refs/mmhb-review/pr36 \
  refs/pull/37/head:refs/mmhb-review/pr37 \
  refs/pull/38/head:refs/mmhb-review/pr38

check_ref() {
  local name="$1" expected="$2" actual
  actual="$(git -C "$repo_dir" rev-parse "refs/mmhb-review/$name")"
  printf '%-12s %s\n' "$name" "$actual"
  if [[ "$actual" != "$expected" ]]; then
    printf 'STOP. %s moved from %s. Review the new revision before testing.\n' "$name" "$expected" >&2
    return 1
  fi
}

base='ed35be885b6dd1d99d2a744455c67dbdd2970af1'
pr32='d41d98ec0c8d01fec490856f819d1230a1322956'
pr36='9bb9993a3460260bbc26819b5c45460cb8a94a25'
deps='9f33c5d0a8e8836cc203d6044309029a17d46ce9'
pr38='62424c503415d3c23063fb6b132bb27c3b07c816'
check_ref integration "$base"
check_ref pr32 "$pr32"
check_ref pr36 "$pr36"
check_ref pr37 "$deps"
check_ref pr38 "$pr38"

printf '\nCommits unique to integration and to each PR, respectively\n'
for pr in pr32 pr36 pr38; do
  printf '%s\t' "$pr"
  git -C "$repo_dir" rev-list --left-right --count "$base...refs/mmhb-review/$pr"
done

printf '\nChanges from the dependency base to PR #38\n'
git -C "$repo_dir" diff --name-status "$deps" "$pr38"
test "$(git -C "$repo_dir" diff --name-only "$deps" "$pr38")" = "$middleware"
git -C "$repo_dir" diff --check "$deps" "$pr38"
git -C "$repo_dir" diff --exit-code "$pr36" "$pr38" -- "$middleware"
test "$(git -C "$repo_dir" rev-parse "$pr38:$middleware")" = '7051d79425cb0df03ee6d7a022e9e4ca1acce669'
git -C "$repo_dir" diff --exit-code "$base" "$pr38" -- server/app.mjs server/utils/logger.mjs server/utils/logRedaction.mjs

git -C "$repo_dir" worktree add --quiet --detach "$worktree" "$pr38"
cd "$worktree"
printf '\nSPA console logging still present in this candidate\n'
git grep -n -F 'console.log("[SPA ROUTE]", req.path);' HEAD -- server/app.mjs

printf '\nLocked Express dependencies, integration and PR #38\n'
git show "$base:package-lock.json" > "$review_root/integration-lock.json"
node --input-type=module - "$review_root/integration-lock.json" <<'NODE'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [base, candidate] = [process.argv[2], 'package-lock.json']
  .map(file => JSON.parse(readFileSync(file, 'utf8')).packages);
for (const name of ['express', 'qs', 'parseurl', 'path-to-regexp', 'finalhandler']) {
  const key = `node_modules/${name}`;
  assert.equal(candidate[key].version, base[key].version, `${name} version`);
  assert.ok(candidate[key].integrity, `${name} integrity`);
  assert.equal(candidate[key].integrity, base[key].integrity, `${name} integrity`);
  console.log(`${name} ${candidate[key].version}`);
}
NODE

for variant in integration pr32; do
  for source in "$middleware" server/utils/logger.mjs server/utils/logRedaction.mjs; do
    mkdir -p "$review_root/$variant/$(dirname "$source")"
    git show "refs/mmhb-review/$variant:$source" > "$review_root/$variant/$source"
  done
done

export CI=true npm_config_registry=https://registry.npmjs.org/
npm ci --include=dev --ignore-scripts --no-audit --fund=false
node --check "$middleware"
node node_modules/eslint/bin/eslint.js "$middleware"
npm run typecheck

# Capture actual JSON output from the middleware with a local fixture app.
NODE_ENV=production LOG_LEVEL=info node --input-type=module - "$review_root/integration" "$review_root/pr32" <<'NODE'
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';

const [baselineRoot, rawPathRoot] = process.argv.slice(2);
const filename = 'server/middleware/requestId.mjs';
const baseline = await import(pathToFileURL(join(baselineRoot, filename)));
const rawPath = await import(pathToFileURL(join(rawPathRoot, filename)));
const candidate = await import(pathToFileURL(join(process.cwd(), filename)));
const query = '?value=sample-query-marker';

// Method, fixture URL, expected status, expected PR #38 label.
const cases = [
  ['GET', '/', 200, '/'],
  ['HEAD', '/', 200, '/'],
  ['GET', '/api/journal/', 200, '/api/journal'],
  ['GET', '/api/journal/sample-journal-123', 200, '/api/journal/:id'],
  ['GET', '/api/journal/sample%20entry', 200, '/api/journal/:id'],
  ['GET', '/API/JOURNAL/sample-journal-123', 200, '[mounted]/:id'],
  ['DELETE', '/api/account/sessions/sample-session-456', 204, '/api/account/sessions/:sessionId'],
  ['GET', '/api/health/live', 200, '/api/health/live'],
  ['GET', '/api/integrations', 401, '/api/integrations'],
  ['GET', '/api/admin/security/overview', 403, '[unresolved]'],
  ['GET', '/api/admin/overview', 404, '/api/admin/overview'],
  ['DELETE', '/api/mood/sample-mood-123', 204, '[mounted]/:id'],
  ['GET', '/team/sample-team-789/notes/sample-note-012', 200, '[mounted]/notes/:noteId'],
  ['GET', '/fixture-optional/sample-optional', 200, '[unresolved]'],
  ['GET', '/fixture-regex/sample-regex', 200, '[unresolved]'],
  ['GET', '/fixture-array', 200, '[unresolved]'],
  ['GET', '/api/fixture-absent/sample-unknown', 404, '[unresolved]'],
  ['GET', '/fixture-page/sample-spa', 200, '[unresolved]'],
  ['GET', '/api/journal/fixture-error', 500, '/fixture-error'],
  ['DELETE', '/api/journal/fixture-skip/sample-skip', 404, '/fixture-skip/:id'],
];
const sampleValues = [
  'sample-query-marker', 'sample-journal-123', 'sample%20entry', 'sample entry',
  'sample-session-456', 'sample-mood-123', 'sample-team-789', 'sample-note-012',
  'sample-optional', 'sample-regex', 'sample-unknown', 'sample-spa', 'sample-skip',
];

const sendOk = (_req, res) => res.json({ ok: true });
const sendNoContent = (_req, res) => res.status(204).end();

function makeApp({ requestId, requestLogger }) {
  const app = express();
  app.use((_, res, next) => {
    res.sendDate = false;
    res.setHeader('x-fixture', 'route-log-review');
    next();
  });
  app.use(requestId, requestLogger);
  app.get('/', sendOk);

  const journal = express.Router();
  journal.get('/', sendOk);
  journal.get('/fixture-error', (_req, _res, next) => {
    setImmediate(() => next(new Error('fixture error')));
  });
  journal.delete('/fixture-skip/:id', (_req, _res, next) => next('route'));
  journal.get('/:id', sendOk);
  app.use('/api/journal', journal);

  const account = express.Router();
  account.delete('/sessions/:sessionId', sendNoContent);
  app.use('/api/account', account);
  const health = express.Router();
  health.get('/live', sendOk);
  app.use('/api/health', health);
  app.use('/api/integrations', (_req, res) => res.sendStatus(401));
  app.use('/api/admin/security', (_req, res) => res.sendStatus(403));

  const mood = express.Router();
  mood.delete('/:id', sendNoContent);
  app.use('/api/mood', mood);
  const team = express.Router();
  team.get('/notes/:noteId', sendOk);
  app.use('/team/:teamId', team);

  app.get('/fixture-optional/:id?', sendOk);
  app.get(/^\/fixture-regex\/[^/]+$/, sendOk);
  app.get(['/fixture-array', '/fixture-array-alt'], sendOk);
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.type('html').send('<main>Fixture shell</main>');
  });
  app.use((_req, res) => res.sendStatus(404));
  app.use((_error, _req, res, _next) => res.sendStatus(500));
  return app;
}

function getResponse(port, method, path, requestId) {
  return new Promise((resolve, reject) => {
    const headers = requestId ? { 'x-request-id': requestId } : {};
    const req = request({ hostname: '127.0.0.1', port, method, path, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('base64'),
      }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('Fixture request timed out')));
    req.end();
  });
}

async function replay(middleware, variant) {
  const server = makeApp(middleware).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const originalConsole = { log: console.log, warn: console.warn, error: console.error };
  const logs = [];
  for (const sink of Object.keys(originalConsole)) {
    console[sink] = line => logs.push({ sink, line });
  }

  try {
    const responses = [];
    for (const [index, [method, path, status, expectedLabel]] of cases.entries()) {
      const sentId = method === 'HEAD' ? undefined : `mmhb-fixture-${index}`;
      const response = await getResponse(server.address().port, method, `${path}${query}`, sentId);
      assert.equal(response.status, status, `${method} ${path} response`);
      assert.equal(logs.length, 1, `${method} ${path} log count`);
      const { sink, line } = logs.pop();
      const entry = JSON.parse(line);
      const responseId = response.headers['x-request-id'];
      assert.equal(entry.requestId, responseId);
      if (sentId) {
        assert.equal(responseId, sentId);
      } else {
        assert.match(responseId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
        response.headers['x-request-id'] = '<verified UUID v4>';
      }
      assert.equal(entry.method, method);
      assert.equal(entry.status, status);
      assert.equal(entry.level, status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info');
      assert.equal(sink, entry.level === 'info' ? 'log' : entry.level);
      assert.ok(!line.includes('sample-query-marker'), `${method} ${path} logged a fixture query value`);
      if (variant === 'integration' && path === '/api/journal/sample-journal-123') {
        assert.equal(entry.path, '/sample-journal-123');
      }
      if (variant === 'pr32') {
        assert.equal(entry.path, path, `${method} ${path} restored external path`);
      }
      if (variant === 'pr38') {
        assert.equal(entry.path, expectedLabel, `${method} ${path} structured route label`);
        for (const sample of sampleValues) {
          assert.ok(!line.includes(sample), `${method} ${path} logged a fixture value`);
        }
      }
      responses.push(response);
    }
    return responses;
  } finally {
    Object.assign(console, originalConsole);
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

const baseResponses = await replay(baseline, 'integration');
const rawPathResponses = await replay(rawPath, 'pr32');
const safeResponses = await replay(candidate, 'pr38');
for (const [i, [method, path]] of cases.entries()) {
  assert.deepEqual(rawPathResponses[i], baseResponses[i], `${method} ${path} PR #32 response parity`);
  assert.deepEqual(safeResponses[i], baseResponses[i], `${method} ${path} PR #38 response parity`);
}
console.log(`PASS: ${cases.length} cases on each of three revisions. Verified response parity and PR #38 identifier exclusion.`);
NODE

# The audit uses current npm advisories. Run it after the replay so an audit
# failure is visible without preventing the isolated middleware evidence.
node scripts/security/ci-production-audit-gate.mjs
git diff --exit-code
test -z "$(git status --porcelain)"
printf '\nPASS: PR #38 disposable-worktree verification.\n'
