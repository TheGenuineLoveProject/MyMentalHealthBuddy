#!/usr/bin/env python3
"""Prepare and test evidence copies only. Does not apply the patch to the application.

Upload this file to /home/runner/workspace, then run it from that directory.
No npm install, application imports, account queries, passwords, HTTP probes,
Git commits, pushes, merges, or deployment are performed.
"""
import difflib, hashlib, json, os, pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path('/home/runner/workspace')
EXPECTED_HEAD = '459f3956ecf5435a9f37d51c4f32c989ebcd9e7e'
EXPECTED_TREE = 'f15edf60900ffe2cb91f55809c762ab64f604af7'
EXPECTED_BRANCH = 'mmhb/deploy-ed35be885b6d'
SCRIPT_NAME = 'MMHB-Qualify-Monitor-Classification.py'
MONITOR_PINS = {'client/src/pages/admin/AdminTools.jsx': '2dd70fd140c676e284a477042e7220dffaa876e9dcb334ebcfd3545dc34d3d34', 'client/src/pages/admin/_adminToolsShared.js': '8f0bfce458055e85a6f176656b2c8f4b5fcf4a47dbc90ef72ba387501bef4a38'}
AUTH_PINS = {'server/routes/auth.mjs': 'fd4d9d7cfc75e23fc60dde5df5139ffb1fc826a338acf3c9cc7c2faba4ce362c', 'server/middleware/rateLimit.mjs': 'b8a8255e03ad0873e57b9a22ea264dfeca9a8c855fc4c4caae9e67e41e19b574', 'server/db/sslConfig.mjs': '5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa', 'server/app.mjs': 'b45e08aeac03fff78f4bb932b035ada905dad1566298e8b3537957ca553620d7', 'server/middleware/requestId.mjs': '762e7d3dd687d39ac9e34c1902784074c8b4bb0504eb14aaa5aad8f8397c2d92', 'package-lock.json': 'b7d2a18cfba708d6bc41d24fa2b18d0dba7e9cf0bea3527586aa62f7d9917112'}
CANDIDATE_PINS = {'client/src/pages/admin/AdminTools.jsx': 'd5bc2c8e05e998c8620d924841e9736b34229576ffda5e64420928cec59176ae', 'client/src/pages/admin/_adminToolsShared.js': '2f0f1438bd600901d37bcd4d1be1f150e3095f1b0aa9f33884b2439055b20d41'}
CHANGES = {'client/src/pages/admin/AdminTools.jsx': [("const STORAGE_KEY = 'glp_tools_last_check';", "const STORAGE_KEY = 'glp_tools_last_check_v2';"), ("else if (res.status === 401 || res.status === 403) status = 'healthy';", "else if (res.status === 401 || res.status === 403) status = 'warning';"), ("else if (res.status === 405) status = 'healthy';", "else if (res.status === 405) status = 'warning';")], 'client/src/pages/admin/_adminToolsShared.js': [('  "auth-gated": { suggestion: "Endpoint requires authentication (401). This is expected behavior for user-facing APIs. No remediation needed — endpoint is reachable and functioning correctly.", action: "No action needed - working as designed", knowledgeBase: "Codex", autoFixable: false, fixCommand: null },', '  "auth-gated": { suggestion: "HTTP 401 indicates that this probe was not authenticated. Functional health is not verified. Check the documented authentication flow before diagnosing a fault.", action: "Verify the documented authenticated request", knowledgeBase: "Codex", autoFixable: false, fixCommand: null },'), ('  "admin-only": { suggestion: "Admin authorization required (403). Ensure ADMIN_TOKEN secret is configured. Codex KB: Check that admin middleware validates the x-admin-token header.", action: "Verify ADMIN_TOKEN secret", knowledgeBase: "Codex", autoFixable: true, fixCommand: "verify-admin-token" },', '  "admin-only": { suggestion: "HTTP 403 indicates that this probe was denied. Functional health is not verified. The response alone does not establish an administrator-only route or a missing token.", action: "Review the documented authorization contract", knowledgeBase: "Codex", autoFixable: false, fixCommand: null },'), ('  "post-only": { suggestion: "Endpoint only accepts POST/PUT requests (405). Health check passed — endpoint is reachable. GET returns 405 but endpoint is functional.", action: "No action needed - POST-only endpoint", knowledgeBase: "Codex", autoFixable: false, fixCommand: null },', '  "post-only": { suggestion: "HTTP 405 indicates that the probe method was not allowed. Functional health is not verified. Check the Allow header and documented method; do not send a state-changing request as a health probe.", action: "Review the documented method and Allow header", knowledgeBase: "Codex", autoFixable: false, fixCommand: null },')]}

REGRESSION = r'''
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = process.argv[2];
const file = 'client/src/pages/admin/AdminTools.jsx';
const sharedFile = 'client/src/pages/admin/_adminToolsShared.js';
const old = fs.readFileSync(path.join(root, 'original', file), 'utf8');
const next = fs.readFileSync(path.join(root, 'candidate', file), 'utf8');
const shared = fs.readFileSync(path.join(root, 'candidate', sharedFile), 'utf8');
const cases = [];
async function test(name, fn) { await fn(); cases.push({name, status: 'PASS'}); }
function runner(source) {
  const begin = source.indexOf('async (tool) => {', source.indexOf('const runHealthCheck'));
  const end = source.indexOf('\n  const runAllChecks', begin);
  assert(begin >= 0 && end > begin);
  return source.slice(begin, end).trim().replace(/;$/, '');
}
async function run(source, responses, tool = {id: 'fixture', endpoint: '/api/fixture'}) {
  let result;
  const requests = [], running = [];
  let pending = 0, bodyReads = 0;
  const fn = vm.runInNewContext('(' + runner(source) + ')', {
    performance, AbortController, Date,
    setTimeout: () => 1, clearTimeout: () => {},
    setRunningTools: update => running.push(update({})[tool.id]),
    setToolResults: update => { result = update({})[tool.id]; },
    fetch: async (url, options) => {
      requests.push({url, method: options.method, credentials: options.credentials,
        redirect: options.redirect, headers: options.headers, body: options.body});
      const response = responses[Math.min(pending++, responses.length - 1)];
      if (response.error) { const error = new Error('synthetic failure'); error.name = response.error; throw error; }
      return {ok: response.code >= 200 && response.code < 300, status: response.code,
        headers: {get: name => name.toLowerCase() === 'allow' ? (response.allow || null) : (response.type || 'application/json')},
        text: async () => { bodyReads++; return '<html>synthetic fallback</html>'; },
        json: async () => { bodyReads++; return {ok: true}; }};
    }
  });
  await fn(tool);
  assert(result);
  assert.deepEqual(running, [true, false]);
  for (const request of requests) {
    assert.equal(request.credentials, 'include');
    assert.equal(request.headers, undefined);
    assert.equal(request.body, undefined);
  }
  return {result, requests, bodyReads};
}
function cacheInitializer(source, stateName, values) {
  const marker = 'const [' + stateName + ', ';
  const start = source.indexOf('useState(() => {', source.indexOf(marker));
  const end = source.indexOf('\n  });', start);
  assert(start >= 0 && end > start);
  const expression = source.slice(start + 'useState('.length, end) + '\n  }';
  const match = source.match(/const STORAGE_KEY = '([^']+)';/);
  assert(match);
  return vm.runInNewContext('(' + expression + ')()', {
    STORAGE_KEY: match[1], Date, JSON, localStorage: {getItem: key => values[key] || null}
  });
}
(async () => {
  for (const code of [401, 403, 405]) await test('baseline false healthy ' + code, async () => {
    assert.equal((await run(old, [{code}])).result.status, 'healthy');
  });
  for (const [code, status, label] of [
    [200, 'healthy', 'ok'], [204, 'healthy', 'ok'], [401, 'warning', 'auth-gated'],
    [403, 'warning', 'admin-only'], [405, 'warning', 'post-only'], [404, 'error', '404'],
    [429, 'warning', 'rate-limited'], [500, 'error', 'server-error'],
    [503, 'error', 'server-error'], [418, 'warning', '418']
  ]) await test('candidate HTTP ' + code, async () => {
    const response = await run(next, [{code}]);
    assert.equal(response.result.status, status);
    assert.equal(response.result.label, label);
    assert.equal(response.result.code, code);
    assert.deepEqual(response.requests.map(row => row.method), code === 405 ? ['GET', 'HEAD'] : ['GET']);
  });
  await test('405 then successful HEAD preserves successful probe behavior', async () => {
    const response = await run(next, [{code: 405}, {code: 200}]);
    assert.equal(response.result.status, 'healthy');
    assert.deepEqual(response.requests.map(row => row.method), ['GET', 'HEAD']);
  });
  await test('200 HTML remains unchecked: content contracts are outside this repair', async () => {
    for (const source of [old, next]) {
      const response = await run(source, [{code: 200, type: 'text/html'}]);
      assert.equal(response.result.status, 'healthy');
      assert.equal(response.bodyReads, 0);
    }
  });
  for (const [error, label] of [['Error', 'unreachable'], ['AbortError', 'timeout']]) {
    await test('synthetic ' + label, async () => {
      const response = await run(next, [{error}]);
      assert.equal(response.result.status, 'error');
      assert.equal(response.result.label, label);
      assert.equal(response.result.code, 0);
    });
  }
  await test('HEAD network failure stays error', async () => {
    const response = await run(next, [{code: 405}, {error: 'Error'}]);
    assert.equal(response.result.status, 'error');
    assert.equal(response.result.label, 'unreachable');
  });
  const login = {id: 'login', endpoint: '/api/auth/login', method: 'OPTIONS', expectedAllow: 'POST'};
  for (const allow of ['POST', 'GET, POST', 'get, post']) await test('login availability only: Allow ' + allow, async () => {
    const response = await run(next, [{code: 200, allow}], login);
    assert.equal(response.result.status, 'warning');
    assert.equal(response.result.label, 'route-available; sign-in not tested');
    assert.equal(response.requests[0].method, 'OPTIONS');
    assert.equal(response.requests[0].redirect, 'manual');
  });
  for (const response of [{code: 200}, {code: 200, allow: 'GET'}, {code: 302}, {code: 404}]) {
    await test('login contract rejection ' + response.code + ' ' + (response.allow || 'no POST'), async () => {
      const result = await run(next, [response], login);
      assert.equal(result.result.status, 'error');
      assert.equal(result.result.label, 'login-route-contract-failed');
    });
  }
  await test('restricted probes excluded from actual healthy numerator', async () => {
    const toolResults = {};
    for (const code of [401, 403, 405]) toolResults[code] = (await run(next, [{code}])).result;
    const count = next.match(/const healthyCount = ([^\n]+);/);
    assert(count);
    assert.equal(vm.runInNewContext(count[1], {toolResults}), 0);
    toolResults.success = (await run(next, [{code: 200}])).result;
    assert.equal(vm.runInNewContext(count[1], {toolResults}), 1);
  });
  const legacy = {glp_tools_last_check: JSON.stringify({timestamp: Date.now(),
    lastCheck: 'legacy', results: {restricted: {status: 'healthy'}}})};
  await test('baseline loads legacy green cache', async () => {
    assert.equal(cacheInitializer(old, 'toolResults', legacy).restricted.status, 'healthy');
  });
  await test('candidate ignores legacy green cache and timestamp', async () => {
    assert.equal(Object.keys(cacheInitializer(next, 'toolResults', legacy)).length, 0);
    assert.equal(cacheInitializer(next, 'lastFullCheck', legacy), null);
  });
  await test('candidate loads its current version cache', async () => {
    const current = {glp_tools_last_check_v2: JSON.stringify({timestamp: Date.now(), lastCheck: 'current',
      results: {restricted: {status: 'warning'}}})};
    assert.equal(cacheInitializer(next, 'toolResults', current).restricted.status, 'warning');
    assert.equal(cacheInitializer(next, 'lastFullCheck', current), 'current');
  });
  const begin = shared.indexOf('export const AI_REMEDIATION = ');
  const end = shared.indexOf('\n};', begin);
  assert(begin >= 0 && end > begin);
  const entries = vm.runInNewContext('(' + shared.slice(begin + 'export const AI_REMEDIATION = '.length, end + 2) + ')');
  const fnBegin = shared.indexOf('export function getRemediation(');
  const fnEnd = shared.indexOf('\nexport const toolCategories', fnBegin);
  assert(fnBegin >= 0 && fnEnd > fnBegin);
  const remediate = vm.runInNewContext('(' + shared.slice(fnBegin + 'export '.length, fnEnd).trim() + ')', {AI_REMEDIATION: entries});
  for (const [label, code] of [['auth-gated', '401'], ['admin-only', '403'], ['post-only', '405']]) {
    await test('restricted guidance ' + code + ' cannot auto-repair', async () => {
      const advice = remediate(label, 100);
      assert.equal(advice.autoFixable, false);
      assert.equal(advice.fixCommand, null);
      assert(advice.suggestion.includes('not verified'));
      assert(!advice.suggestion.includes('ADMIN_TOKEN'));
      assert.equal(remediate(code, 100), advice);
    });
  }
  const result = {status: 'ACTUAL_MONITOR_SYNTHETIC_REGRESSION_PASS', casesPassed: cases.length,
    scope: 'EXTRACTED_ACTUAL_FUNCTIONS;MOCK_FETCH_AND_STORAGE;NO_APPLICATION_IMPORTS_OR_LIVE_REQUESTS', cases};
  fs.writeFileSync(path.join(root, 'regression-results.json'), JSON.stringify(result, null, 2) + '\n', {mode: 0o600});
  console.log(JSON.stringify({status: result.status, casesPassed: result.casesPassed}));
})().catch(error => { console.error('SYNTHETIC_TEST_FAILED: ' + error.name + ': ' + error.message); process.exit(1); });
'''

class GuardError(Exception):
    pass

GATE = 'SOURCE_IDENTITY'
OBSERVED = {}


def check(ok, message):
    if not ok:
        raise GuardError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(path, limit=16777216):
    check(path.is_file() and not path.is_symlink() and path.resolve() == path
          and path.stat().st_size <= limit, 'UNEXPECTED_FILE')
    return path.read_bytes()


def environment():
    # Never inherit database credentials, Node preload hooks, or alternate Git state.
    env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'LC_ALL': 'C'}
    env.update(GIT_NO_REPLACE_OBJECTS='1', GIT_OPTIONAL_LOCKS='0',
               GIT_NO_LAZY_FETCH='1', GIT_TERMINAL_PROMPT='0',
               GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL='/dev/null')
    return env


def git(*args):
    return subprocess.check_output(
        ['git', '--no-replace-objects', '--no-optional-locks',
         '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', *args],
        cwd=ROOT, env=environment(), stderr=subprocess.PIPE, timeout=30)


def snapshot():
    return {key: git(*args).decode().strip() for key, args in {
        'head': ('rev-parse', 'HEAD'),
        'tree': ('rev-parse', 'HEAD^{tree}'),
        'branch': ('branch', '--show-current'),
        'status': ('status', '--porcelain=v1', '--untracked-files=all')
    }.items()}


def qualify():
    global GATE, OBSERVED
    os.umask(0o077)
    check(ROOT.is_dir() and ROOT.resolve() == ROOT and pathlib.Path.cwd().resolve() == ROOT,
          'WRONG_WORKSPACE')
    script = ROOT / SCRIPT_NAME
    check(pathlib.Path(__file__).resolve() == script, 'WRONG_SCRIPT_LOCATION')
    read(script, 1048576)
    check((ROOT/'.git').is_dir() and not (ROOT/'.git').is_symlink()
          and (ROOT/'.git').resolve() == ROOT/'.git', 'UNEXPECTED_GIT_DIRECTORY')
    check(json.loads(read(ROOT/'package.json')).get('name') == 'mymentalhealthbuddy',
          'PROJECT_IDENTITY_DIFFERS')
    check(git('rev-parse', '--show-toplevel').decode().strip() == str(ROOT), 'GIT_WORKSPACE_DIFFERS')
    check(read(ROOT/'package.json') == git('show', 'HEAD:package.json'), 'PACKAGE_SOURCE_DIFFERS')
    before = snapshot()
    OBSERVED = {key: before[key] for key in ('head', 'tree', 'branch')}
    check(before['head'] == EXPECTED_HEAD and before['tree'] == EXPECTED_TREE
          and before['branch'] == EXPECTED_BRANCH, 'SOURCE_IDENTITY_DIFFERS')
    GATE = 'CHECKOUT_SCOPE'
    check(before['status'] in ('', '?? '+SCRIPT_NAME), 'UNEXPECTED_CHECKOUT_CHANGES')
    GATE = 'EIGHT_SOURCE_PINS'
    originals = {}
    for name, pin in {**AUTH_PINS, **MONITOR_PINS}.items():
        raw = read(ROOT/name)
        check(sha(raw) == pin and raw == git('show', EXPECTED_HEAD+':'+name),
              'SOURCE_PIN_DIFFERS')
        originals[name] = raw
    GATE = 'CANDIDATE_ANCHORS'
    candidate = {}
    for name in MONITOR_PINS:
        text = originals[name].decode('utf8')
        for old, new in CHANGES[name]:
            check(text.count(old) == 1, 'PATCH_ANCHOR_DIFFERS')
            text = text.replace(old, new, 1)
        candidate[name] = text.encode('utf8')
        check(sha(candidate[name]) == CANDIDATE_PINS[name], 'CANDIDATE_DIGEST_DIFFERS')
    GATE = 'NODE_AVAILABLE'
    node = shutil.which('node', path=environment()['PATH'])
    check(node is not None, 'NODE_UNAVAILABLE')
    GATE = 'EVIDENCE_DIRECTORY'
    evidence = ROOT/'.git/mmhb-review-evidence'
    if evidence.exists() or evidence.is_symlink():
        check(evidence.is_dir() and not evidence.is_symlink() and evidence.resolve() == evidence,
              'UNEXPECTED_EVIDENCE_DIRECTORY')
    else:
        evidence.mkdir(mode=0o700)
    out = pathlib.Path(tempfile.mkdtemp(prefix='monitor-classification-', dir=evidence))
    result = {'status': 'STOPPED', 'observedSource': OBSERVED,
              'applicationApplied': False, 'frontendBuildTested': False,
              'browserTested': False, 'deployed': False, 'releaseQualified': False,
              'accountQueries': 0, 'sourceFilesWritten': 0, 'credentialsPrinted': False}
    try:
        for name in MONITOR_PINS:
            for kind, raw in [('original', originals[name]), ('candidate', candidate[name])]:
                target = out/kind/name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(raw)
        (out/'regression.cjs').write_text(REGRESSION)
        patch = ''.join(''.join(difflib.unified_diff(
            originals[name].decode().splitlines(True), candidate[name].decode().splitlines(True),
            fromfile='a/'+name, tofile='b/'+name)) for name in MONITOR_PINS)
        (out/'monitor-classification.patch').write_text(patch)
        GATE = 'ACTUAL_MONITOR_SYNTHETIC_TESTS'
        with (out/'regression.log').open('wb') as log:
            process = subprocess.run([node, str(out/'regression.cjs'), str(out)],
                cwd=out, env=environment(), stdout=log, stderr=subprocess.STDOUT, timeout=30)
        check(process.returncode == 0, 'SYNTHETIC_TEST_FAILURE')
        tests = json.loads(read(out/'regression-results.json'))
        check(tests['status'] == 'ACTUAL_MONITOR_SYNTHETIC_REGRESSION_PASS'
              and tests['casesPassed'] == 32 and len(tests['cases']) == 32
              and all(case['status'] == 'PASS' for case in tests['cases']),
              'TEST_EVIDENCE_DIFFERS')
        GATE = 'CHECKPOINT_FILES'
        hashes = {str(path.relative_to(out)): sha(read(path))
                  for path in sorted(out.rglob('*')) if path.is_file()}
        for name in MONITOR_PINS:
            check(hashes['original/'+name] == MONITOR_PINS[name]
                  and hashes['candidate/'+name] == CANDIDATE_PINS[name], 'CHECKPOINT_PIN_DIFFERS')
        check({'regression.cjs', 'regression.log', 'regression-results.json',
               'monitor-classification.patch'}.issubset(hashes), 'CHECKPOINT_FILE_MISSING')
        (out/'SHA256SUMS').write_text(''.join(f'{pin}  {name}\n' for name, pin in hashes.items()))
        check(all(sha(read(out/name)) == pin for name, pin in hashes.items()), 'CHECKPOINT_CHANGED')
        result.update(status='MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS', casesPassed=32,
                      candidateSha256=CANDIDATE_PINS, evidenceFileSha256=hashes,
                      nextGate='ISOLATED_FRONTEND_LINT_BUILD_AND_BROWSER_VERIFICATION')
    except Exception:
        result['failedGate'] = GATE
    finally:
        result['primaryCheckoutPreserved'] = (snapshot() == before and
            all(read(ROOT/name) == raw for name, raw in originals.items()))
        if not result['primaryCheckoutPreserved']:
            result.update(status='STOPPED', failedGate='PRIMARY_CHECKOUT_CHANGED')
        (out/'summary.json').write_text(json.dumps(result, indent=2)+'\n')
        # Verify required files after checkpointing; success never depends on a missing launcher.
        check((out/'summary.json').is_file(), 'SUMMARY_MISSING')
        print('EVIDENCE_DIRECTORY='+str(out))
        print('RESULT='+json.dumps(result, separators=(',', ':')))
    return 0 if result['status'] == 'MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS' else 2


def main():
    try:
        return qualify()
    except Exception:
        print('RESULT='+json.dumps({'status': 'STOPPED', 'failedGate': GATE,
            'observedSource': OBSERVED, 'applicationApplied': False,
            'accountQueries': 0, 'deployed': False, 'credentialsPrinted': False}, separators=(',', ':')))
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
