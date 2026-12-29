#!/usr/bin/env bash
# Inspect the exact existing guard, then run the unchanged recovery only if it passes.
(
  set -euo pipefail
  cd /home/runner/workspace
  env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_RESUME_PY'
import hashlib, json, os, re, stat, sys
from pathlib import Path

ROOT = Path('/home/runner/workspace')
HELPER_SHA = '0d961d16c1970792a60903fda2b35d64b7f47a38f6b59224d356857479f0560c'

def sha(raw): return hashlib.sha256(raw).hexdigest()

def load_controller(path):
    if path.resolve(strict=True) != path: raise ValueError('HELPER_SYMLINK_NOT_ALLOWED')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
            raise ValueError('HELPER_NOT_REGULAR_FILE')
        raw = stream.read(128 * 1024 + 1)
    if sha(raw) != HELPER_SHA: raise ValueError('RECOVERY_HELPER_CHECKSUM_MISMATCH')
    text = raw.decode('utf-8')
    start, end = "<<'MMHB_RECOVER_PY'\n", '\nMMHB_RECOVER_PY\n'
    if text.count(start) != 1 or text.count(end) != 1:
        raise ValueError('RECOVERY_HELPER_BOUNDARY_CHANGED')
    code = text.split(start, 1)[1].split(end, 1)[0]
    controller = {'__name__': 'mmhb_recovery_checked_launcher'}
    exec(compile(code, '<checksum-verified-recovery>', 'exec'), controller)
    return controller

def safe_value(raw):
    text = raw.decode('utf-8', 'replace').strip()
    if (len(text) > 180 or not re.fullmatch(r'[A-Za-z0-9_./+@()-]*', text)
        or re.search(r'(?i)(secret|credential|token|password|\.env|@.+\.)', text)):
        return 'REDACTED_SHA256_' + sha(raw)[:16]
    return text if text else 'EMPTY_VALUE'

def observe_guard(build, report):
    original = build['subprocess']
    observed = {}
    expected = {'root': str(build['ROOT']), 'head': build['HEAD'], 'branch': build['BRANCH']}
    report.update({'expected': expected, 'observed': observed})
    def run(*args, **kwargs):
        result = original.run(*args, **kwargs)
        cmd = tuple(args[0])
        key = ('head' if cmd[-3:] == ('rev-parse', '--verify', 'HEAD') else
               'branch' if cmd[-2:] == ('branch', '--show-current') else
               'root' if cmd[-2:] == ('rev-parse', '--show-toplevel') else None)
        if key is not None:
            observed[key] = {'value': safe_value(result.stdout),
                'matchesExpected': result.stdout.decode().strip() == expected[key],
                'rawOutputSha256': sha(result.stdout)}
        return result
    # Observe only this guard's calls; do not change arguments, results or its conditions.
    class Observer:
        def run(self, *args, **kwargs): return run(*args, **kwargs)
        def __getattr__(self, name): return getattr(original, name)
    build['subprocess'] = Observer()
    try:
        build['git_state'](build['ROOT'])
        report['passed'] = True
    finally:
        build['subprocess'] = original

def main():
    report = {'commandId': 'MMHB_RECOVERY_GUARD_OBSERVATION', 'status': 'STOPPED',
        'releaseDecision': 'NO_GO', 'sourceWrites': 0, 'installHelperInvoked': False,
        'frontendHelperInvoked': False, 'deployed': False,
        'nextAction': 'RETURN_RESULT_ONLY;DO_NOT_DEPLOY'}
    phase = 'LOAD_CHECKSUM_VERIFIED_RECOVERY'
    try:
        if Path.cwd() != ROOT: raise ValueError('WRONG_WORKSPACE')
        controller = load_controller(ROOT / 'MMHB-recover.sh')
        _, build, _, _ = controller['load_helpers']()
        phase = 'EXACT_EXISTING_GIT_GUARD'
        report['guardObservation'] = {}
        observe_guard(build, report['guardObservation'])
    except Exception as exc:
        message = str(exc)
        report.update({'failedGate': phase, 'errorType': type(exc).__name__,
            'reason': message if re.fullmatch(r'[A-Z_]{1,100}', message) else 'GUARD_INSPECTION_ERROR'})
        print('RESULT=' + json.dumps(report, separators=(',', ':')))
        return 2
    print('PROGRESS=EXACT_RECOVERY_GIT_GUARD_PASS;SECONDS=0', flush=True)
    # Its main() reloads the unchanged helpers and repeats ALL original preflight checks.
    # It refuses an existing recovery job; no guard, baseline or receipt is replaced.
    return controller['main']()

if __name__ == '__main__': raise SystemExit(main())
MMHB_RESUME_PY
)
