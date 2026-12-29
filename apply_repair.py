#!/usr/bin/env python3
"""Add the qualified Tailwind PostCSS configuration. Default: preview only."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess

ROOT = Path('/home/runner/workspace')
HEAD = '1bb84758325c07db62df23712482bbb83262c62c'
BRANCH = 'mmhb/deploy-ed35be885b6d'
PINS = {
    'package.json': '0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66',
    'package-lock.json': '8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254',
    'vite.config.js': '4b0866ecaacafc2f497010f37c40de9377766f554ca06989efd3ff027a4fff5e',
    'tailwind.config.js': 'c36c20564f4f62effe1c5a802804df682d7e4da519d643e99dfde2955569d880',
    'client/src/index.css': '05514d57a4a4071b6e034e15f7f8169fdbdf5a227e0ae3017884e52faeee196e',
}
PAYLOAD = b"export default {\n  plugins: {\n    '@tailwindcss/postcss': {},\n  },\n};\n"
TARGET = 'postcss.config.mjs'
CONFIGS = {'.postcssrc', 'postcss.config.json', 'postcss.config.yaml', 'postcss.config.yml'}
CONFIGS.update('.postcssrc.' + e for e in ('json', 'yaml', 'yml', 'ts', 'cts', 'mts', 'js', 'cjs', 'mjs'))
CONFIGS.update('postcss.config.' + e for e in ('ts', 'cts', 'mts', 'js', 'cjs', 'mjs'))


def check(ok, code):
    if not ok:
        raise RuntimeError(code)


def git(*args):
    env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'LC_ALL': 'C',
           'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null',
           'GIT_NO_REPLACE_OBJECTS': '1', 'GIT_NO_LAZY_FETCH': '1',
           'GIT_OPTIONAL_LOCKS': '0', 'GIT_TERMINAL_PROMPT': '0'}
    return subprocess.check_output(
        ['git', '--no-pager', '--no-replace-objects', '--no-optional-locks',
         '-c', 'core.fsmonitor=false', *args], cwd=ROOT, env=env,
        stderr=subprocess.PIPE, timeout=20).decode().strip()


def read(relative):
    p = ROOT / relative
    check(p.resolve() == p and not p.is_symlink(), 'LINKED_PATH:' + relative)
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        check(stat.S_ISREG(os.fstat(stream.fileno()).st_mode), 'NOT_REGULAR:' + relative)
        raw = stream.read(4 * 1024 * 1024 + 1)
        check(len(raw) <= 4 * 1024 * 1024, 'FILE_TOO_LARGE:' + relative)
        return raw


def exists(p):
    return os.path.lexists(p)


def inspect():
    check(Path.cwd() == ROOT and ROOT.resolve() == ROOT, 'WORKSPACE_IDENTITY')
    check(git('rev-parse', '--show-toplevel') == str(ROOT), 'GIT_ROOT')
    check(git('rev-parse', 'HEAD') == HEAD, 'HEAD_CHANGED')
    check(git('branch', '--show-current') == BRANCH, 'BRANCH_CHANGED')
    for name, expected in PINS.items():
        check(hashlib.sha256(read(name)).hexdigest() == expected, 'SOURCE_CHANGED:' + name)
    package = json.loads(read('package.json'))
    check(package.get('name') == 'mymentalhealthbuddy', 'PACKAGE_IDENTITY')
    check('postcss' not in package, 'PACKAGE_POSTCSS_CONFIG_EXISTS')
    check(not exists(ROOT / 'client/package.json'), 'CLIENT_PACKAGE_BOUNDARY_EXISTS')
    check((ROOT / 'client').resolve() == ROOT / 'client', 'LINKED_CLIENT')
    for folder in ('', 'client'):
        for name in sorted(CONFIGS):
            if not folder and name == TARGET:
                continue
            check(not exists(ROOT / folder / name), 'EXISTING_POSTCSS_CONFIG:' + str(Path(folder) / name))
    if exists(ROOT / TARGET):
        check(read(TARGET) == PAYLOAD, 'DIFFERENT_TARGET_EXISTS')
        return True
    return False


def execute(apply=False):
    already = inspect()
    result = {'status': 'ALREADY_APPLIED' if already else 'PREVIEW_PASS',
              'sourceCommit': HEAD, 'target': TARGET,
              'targetSha256': hashlib.sha256(PAYLOAD).hexdigest(),
              'sourcePinsVerified': len(PINS), 'existingFilesOverwritten': 0,
              'filesAdded': 0, 'accountQueries': 0, 'buildRun': False, 'deployed': False}
    if not apply or already:
        return result
    check(not inspect(), 'TARGET_APPEARED_DURING_REVIEW')
    target = ROOT / TARGET
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o644)
    identity = os.fstat(fd)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(PAYLOAD)
            stream.flush()
            os.fsync(stream.fileno())
        check(inspect(), 'POSTWRITE_VERIFICATION_FAILED')
    except Exception:
        # Remove only our exact newly-created file; never remove a concurrent edit.
        now = target.lstat()
        if (now.st_dev, now.st_ino) == (identity.st_dev, identity.st_ino) and read(TARGET) == PAYLOAD:
            target.unlink()
        raise
    result.update(status='CONFIG_ADDED_BUILD_PENDING', filesAdded=1)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    try:
        print('RESULT=' + json.dumps(execute(args.apply)))
    except Exception as error:
        reason = str(error) if isinstance(error, RuntimeError) else type(error).__name__
        print('RESULT=' + json.dumps({'status': 'STOPPED', 'reason': reason,
                                     'deployed': False, 'accountQueries': 0}))
        raise SystemExit(2)
