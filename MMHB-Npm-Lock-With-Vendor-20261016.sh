#!/usr/bin/env bash
# Isolated installation experiment only. No Replit Agent, build, app start or deployment.
# Replaces the two-file helper, which did not support this project's local braces package.
(
set -euo pipefail
env -i PATH="$PATH" python3 -I -S -B - <<'MMHB_VENDOR_PY'
"""Npm-lock installation qualification including the declared local vendor package. Not a build or release gate.
Only main() uses the fixed target. Test harnesses may import functions with fixtures.
No application module, lifecycle script, database, Replit Agent or deployment runs.
"""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import signal
import stat
import subprocess
import tempfile
import time
from urllib.parse import urlsplit

ROOT = Path('/home/runner/workspace')
SYSTEM_BIN = Path('/nix/store/s7awkfc4pym4zj139fsxrjs5xwf5hhnd-nodejs-24.13.0-wrapped/bin')
HEAD = '1bb84758325c07db62df23712482bbb83262c62c'
BRANCH = 'mmhb/deploy-ed35be885b6d'
PINS = {
    'package.json': '0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66',
    'package-lock.json': '8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254',
    'pnpm-lock.yaml': 'b58e4fb8a51729510d224be88eea4f4807d26cb3f3295f94d15c6750e145947f',
    'client/postcss.config.js': 'c14012cb0c28be42b5f7f84ff408983939df2597d4037c5409ee47814fc17b10',
}
WATCH = tuple(PINS) + (
    '.replit', 'pnpm-workspace.yaml', 'npm-shrinkwrap.json',
    'postcss.config.mjs', 'node_modules/.modules.yaml',
    'node_modules/.pnpm/lock.yaml', 'node_modules/autoprefixer/package.json',
)
PACKAGES = ('autoprefixer', 'postcss', 'vite', 'tailwindcss', '@tailwindcss/postcss')
MAX_FILE = 32 * 1024 * 1024
VENDOR_REL = 'vendor/braces'
VENDOR_NAME = '@mmhb/braces'
VENDOR_VERSION = '3.0.3-patch.1'
MAX_VENDOR_FILES = 256
MAX_VENDOR_DIRS = 128
MAX_VENDOR_FILE_BYTES = 1024 * 1024
MAX_VENDOR_BYTES = 8 * 1024 * 1024
MAX_LOG_BYTES = 8 * 1024 * 1024
MIN_FREE_BYTES = 256 * 1024 * 1024

class Stop(Exception):
    """Only fixed, sanitized codes are emitted to the shareable receipt."""

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def is_under(path, parent):
    return path == parent or parent in path.parents

def read_bounded(path):
    flags = os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0)
    fd = os.open(path, flags)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_size > MAX_FILE:
            raise Stop('INPUT_NOT_BOUNDED_REGULAR_FILE')
        chunks, total = [], 0
        while True:
            block = os.read(fd, 1024 * 1024)
            if not block:
                break
            total += len(block)
            if total > MAX_FILE:
                raise Stop('INPUT_SIZE_LIMIT')
            chunks.append(block)
        after = os.fstat(fd)
        fields = ('st_dev', 'st_ino', 'st_size', 'st_mtime_ns', 'st_ctime_ns')
        if any(getattr(before, k) != getattr(after, k) for k in fields):
            raise Stop('INPUT_CHANGED_DURING_READ')
        return b''.join(chunks)
    finally:
        os.close(fd)

def snapshot(root):
    result = {}
    for relative in WATCH:
        p = root / relative
        if not os.path.lexists(p):
            result[relative] = {'state': 'ABSENT'}
            continue
        real = p.resolve(strict=True)
        if not is_under(real, root):
            raise Stop('WATCHED_PATH_OUTSIDE_WORKSPACE')
        result[relative] = {'state': 'PRESENT', 'sha256': sha(read_bounded(p)),
                            'realPath': str(real.relative_to(root))}
    return result

def validate_inputs(root, before):
    for relative, expected in PINS.items():
        found = before.get(relative, {})
        if found.get('sha256') != expected or found.get('realPath') != relative:
            raise Stop('REVIEWED_INPUT_CHANGED')
    if before['npm-shrinkwrap.json']['state'] != 'ABSENT':
        raise Stop('SHRINKWRAP_PRECEDENCE_REQUIRES_REVIEW')
    raw_pkg = read_bounded(root / 'package.json')
    raw_lock = read_bounded(root / 'package-lock.json')
    if sha(raw_pkg) != PINS['package.json'] or sha(raw_lock) != PINS['package-lock.json']:
        raise Stop('REVIEWED_INPUT_CHANGED')
    pkg, lock = json.loads(raw_pkg), json.loads(raw_lock)
    if pkg.get('name') != 'mymentalhealthbuddy' or lock.get('lockfileVersion') != 3:
        raise Stop('PROJECT_OR_LOCK_FORMAT_CHANGED')
    for hook in ('preinstall','install','postinstall','prepare','preprepare','postprepare','prepublish','prepack','postpack','dependencies','predependencies','postdependencies'):
        if (pkg.get('scripts') or {}).get(hook):
            raise Stop('ROOT_INSTALL_HOOK_REQUIRES_REVIEW')
    # Only the one declared and lock-bound local dependency is supported.
    if pkg.get('workspaces'):
        raise Stop('WORKSPACE_INSTALL_NEEDS_SEPARATE_SCOPE')
    local_seen = []
    for section in ('dependencies', 'devDependencies', 'optionalDependencies'):
        for name, value in (pkg.get(section) or {}).items():
            if section == 'devDependencies' and name == 'braces' and value == 'file:vendor/braces':
                local_seen.append(name)
                continue
            if not isinstance(value, str) or value.startswith(('file:', 'link:', 'workspace:', '.', '/')):
                raise Stop('UNREVIEWED_LOCAL_DEPENDENCY')
    if local_seen != ['braces'] or pkg.get('overrides', {}).get('braces') != '$braces':
        raise Stop('EXPECTED_VENDOR_BINDING_CHANGED')
    entries = lock.get('packages')
    if not isinstance(entries, dict) or not entries:
        raise Stop('LOCK_PACKAGES_MISSING')
    if entries.get('', {}).get('devDependencies', {}).get('braces') != 'file:vendor/braces':
        raise Stop('LOCK_ROOT_VENDOR_BINDING_CHANGED')
    local_entry = entries.get(VENDOR_REL, {})
    if local_entry.get('name') != VENDOR_NAME or local_entry.get('version') != VENDOR_VERSION:
        raise Stop('LOCK_VENDOR_IDENTITY_CHANGED')
    for key, item in entries.items():
        if not isinstance(item, dict):
            raise Stop('LOCK_ENTRY_INVALID')
        if key == VENDOR_REL:
            if item.get('link') or item.get('resolved'):
                raise Stop('LOCK_VENDOR_ENTRY_CHANGED')
            continue
        if key == 'node_modules/braces':
            if item.get('link') is not True or item.get('resolved') != VENDOR_REL:
                raise Stop('LOCK_VENDOR_LINK_CHANGED')
            continue
        if key:
            pp = PurePosixPath(key)
            if pp.is_absolute() or '..' in pp.parts or '\\' in key or not key.startswith('node_modules/'):
                raise Stop('NONREGISTRY_LOCK_LAYOUT_REQUIRES_REVIEW')
        if item.get('link'):
            raise Stop('UNREVIEWED_LINKED_DEPENDENCY')
        resolved = item.get('resolved')
        if resolved:
            u = urlsplit(resolved)
            public_https = u.scheme == 'https' and u.hostname == 'registry.npmjs.org' and u.port in (None,443)
            pinned_firewall_http = (u.scheme == 'http' and u.hostname == 'package-firewall.replit.internal'
                and u.port is None and u.path.startswith('/npm/') and u.path.endswith('.tgz'))
            if not (public_https or pinned_firewall_http) or u.username or u.password or u.query or u.fragment:
                raise Stop('NONHTTPS_OR_CREDENTIALED_DEPENDENCY_URL')
            if pinned_firewall_http and not re.fullmatch(r'sha512-[A-Za-z0-9+/]{86}==', str(item.get('integrity',''))):
                raise Stop('PINNED_FIREWALL_STRONG_INTEGRITY_REQUIRED')
            if not isinstance(item.get('integrity'), str) or not re.fullmatch(
                    r'(?:sha(?:1|256|384|512)-[A-Za-z0-9+/=]+)(?:\s+sha(?:1|256|384|512)-[A-Za-z0-9+/=]+)*',
                    item['integrity']):
                raise Stop('REGISTRY_INTEGRITY_REQUIRES_REVIEW')
    if entries.get('node_modules/autoprefixer', {}).get('version') != '10.5.4':
        raise Stop('AUTOPREFIXER_LOCK_VERSION_CHANGED')
    return pkg, lock, raw_pkg, raw_lock

def collect_vendor(root):
    """Capture bounded text files without following any source symlinks.

    Paths and bytes remain local. Package code is never imported or executed.
    This captures an installation input, not a security attestation of that code.
    """
    if not hasattr(os, 'O_NOFOLLOW') or not hasattr(os, 'O_DIRECTORY'):
        raise Stop('SAFE_DIRECTORY_READ_UNAVAILABLE')
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY
    opened = []
    blobs = {}
    total = 0
    directory_count = 0
    compare_fields = ('st_dev', 'st_ino', 'st_size', 'st_mtime_ns', 'st_ctime_ns')
    def same(a,b):
        return all(getattr(a,k)==getattr(b,k) for k in compare_fields)
    def visit(directory_fd, prefix, depth):
        nonlocal total, directory_count
        directory_count += 1
        if depth > 12 or directory_count > MAX_VENDOR_DIRS:
            raise Stop('VENDOR_DIRECTORY_LIMIT')
        before = os.fstat(directory_fd)
        names = sorted(os.listdir(directory_fd))
        for name in names:
            if not re.fullmatch(r'[A-Za-z0-9_.-]{1,160}', name) or name in ('.','..'):
                raise Stop('VENDOR_FILENAME_REQUIRES_REVIEW')
            lower = name.lower()
            if lower in ('node_modules','.git','.npmrc','.yarnrc','.yarnrc.yml','binding.gyp') or lower.startswith('.env'):
                raise Stop('VENDOR_PRIVATE_OR_NESTED_RUNTIME_PATH')
            if Path(lower).suffix in ('.pem','.key','.p12','.pfx','.sqlite','.sqlite3','.db'):
                raise Stop('VENDOR_SENSITIVE_FILE_TYPE')
            relative = '/'.join(prefix+(name,))
            info = os.stat(name, dir_fd=directory_fd, follow_symlinks=False)
            if stat.S_ISLNK(info.st_mode):
                raise Stop('VENDOR_SYMLINK_REQUIRES_REVIEW')
            if stat.S_ISDIR(info.st_mode):
                fd = os.open(name, flags, dir_fd=directory_fd)
                try:
                    if (os.fstat(fd).st_dev,os.fstat(fd).st_ino)!=(info.st_dev,info.st_ino):
                        raise Stop('VENDOR_CHANGED_DURING_CAPTURE')
                    visit(fd,prefix+(name,),depth+1)
                finally:
                    os.close(fd)
            elif stat.S_ISREG(info.st_mode):
                if len(blobs) >= MAX_VENDOR_FILES:
                    raise Stop('VENDOR_FILE_COUNT_LIMIT')
                fd = os.open(name, os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK, dir_fd=directory_fd)
                try:
                    first=os.fstat(fd)
                    if not stat.S_ISREG(first.st_mode) or first.st_size > MAX_VENDOR_FILE_BYTES:
                        raise Stop('VENDOR_FILE_SIZE_OR_TYPE_LIMIT')
                    if (first.st_dev,first.st_ino)!=(info.st_dev,info.st_ino):
                        raise Stop('VENDOR_CHANGED_DURING_CAPTURE')
                    chunks=[];size=0
                    while True:
                        block=os.read(fd,65536)
                        if not block:break
                        size+=len(block)
                        if size>MAX_VENDOR_FILE_BYTES:raise Stop('VENDOR_FILE_SIZE_OR_TYPE_LIMIT')
                        chunks.append(block)
                    raw=b''.join(chunks)
                    if not same(first,os.fstat(fd)):
                        raise Stop('VENDOR_CHANGED_DURING_CAPTURE')
                    raw.decode('utf-8')
                    if b'\x00' in raw:raise Stop('VENDOR_NON_TEXT_FILE')
                    total+=len(raw)
                    if total>MAX_VENDOR_BYTES:raise Stop('VENDOR_TOTAL_SIZE_LIMIT')
                    blobs[relative]=raw
                finally:
                    os.close(fd)
            else:
                raise Stop('VENDOR_SPECIAL_FILE_REQUIRES_REVIEW')
        if not same(before,os.fstat(directory_fd)):
            raise Stop('VENDOR_CHANGED_DURING_CAPTURE')
    try:
        fd=os.open(root,flags);opened.append(fd)
        for part in VENDOR_REL.split('/'):
            fd=os.open(part,flags,dir_fd=fd);opened.append(fd)
        visit(fd,(),0)
    except FileNotFoundError:
        raise Stop('VENDOR_SOURCE_MISSING') from None
    except (OSError, UnicodeError):
        raise Stop('VENDOR_SOURCE_UNSAFE_OR_UNREADABLE') from None
    finally:
        for fd in reversed(opened):os.close(fd)
    if 'package.json' not in blobs:
        raise Stop('VENDOR_PACKAGE_JSON_MISSING')
    def unique_pairs(items):
        result={}
        for k,v in items:
            if k in result:raise Stop('VENDOR_DUPLICATE_JSON_KEY')
            result[k]=v
        return result
    try:
        package=json.loads(blobs['package.json'],object_pairs_hook=unique_pairs)
    except (ValueError,UnicodeError):
        raise Stop('VENDOR_PACKAGE_JSON_INVALID') from None
    if not isinstance(package,dict) or package.get('name')!=VENDOR_NAME or package.get('version')!=VENDOR_VERSION:
        raise Stop('VENDOR_SOURCE_IDENTITY_DIFFERS_FROM_LOCK')
    inventory=[{'path':p,'bytes':len(raw),'sha256':sha(raw)} for p,raw in sorted(blobs.items())]
    summary={'path':VENDOR_REL,'name':package['name'],'version':package['version'],
             'fileCount':len(inventory),'totalBytes':total,
             'treeSha256':sha(json.dumps(inventory,sort_keys=True,separators=(',',':')).encode()),
             'files':inventory,'codeReview':'NOT_PERFORMED_BY_INSTALL_HELPER'}
    return summary,blobs,package

def validate_vendor_contract(package,lock):
    # Local preparation hooks have executed despite ignore-scripts in a real
    # npm 10.9.2 negative-control fixture. Reject them BEFORE any npm execution.
    lifecycle = {'preinstall','install','postinstall','prepare','preprepare','postprepare',
                 'prepublish','prepublishOnly','prepack','postpack',
                 'predependencies','dependencies','postdependencies'}
    scripts = package.get('scripts') or {}
    if not isinstance(scripts,dict):raise Stop('VENDOR_SCRIPTS_CONTRACT_INVALID')
    if any(scripts.get(name) for name in lifecycle) or package.get('gypfile'):
        raise Stop('VENDOR_INSTALL_OR_PREPARE_HOOK_REQUIRES_REVIEW')
    locked=lock['packages'][VENDOR_REL]
    for section in ('dependencies','optionalDependencies','peerDependencies'):
        if (package.get(section) or {}) != (locked.get(section) or {}):
            raise Stop('VENDOR_DEPENDENCY_CONTRACT_DIFFERS_FROM_LOCK')
    if package.get('workspaces'):
        raise Stop('VENDOR_WORKSPACES_NOT_SUPPORTED')
    for section in ('dependencies','optionalDependencies','peerDependencies','devDependencies'):
        values=package.get(section) or {}
        if not isinstance(values,dict):raise Stop('VENDOR_DEPENDENCY_CONTRACT_INVALID')
        for value in values.values():
            if not isinstance(value,str) or value.startswith(('file:','link:','workspace:', '.', '/')):
                raise Stop('VENDOR_NESTED_LOCAL_DEPENDENCY_NOT_SUPPORTED')

def copy_vendor(project,blobs):
    target=project/VENDOR_REL
    target.mkdir(parents=True,mode=0o700)
    for relative,raw in blobs.items():
        dest=target/relative
        dest.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        with dest.open('xb') as f:f.write(raw)

def verify_installed_vendor(project,expected):
    found,_,_=collect_vendor(project)
    if found['treeSha256']!=expected['treeSha256']:
        raise Stop('ISOLATED_VENDOR_BYTES_CHANGED')
    alias=project/'node_modules/braces/package.json'
    if alias.resolve(strict=True)!=(project/VENDOR_REL/'package.json').resolve(strict=True):
        raise Stop('INSTALLED_BRACES_NOT_BOUND_TO_COPIED_VENDOR')
    if sha(read_bounded(alias))!=next(f['sha256'] for f in expected['files'] if f['path']=='package.json'):
        raise Stop('INSTALLED_VENDOR_METADATA_CHANGED')
    return {'name':VENDOR_NAME,'version':VENDOR_VERSION,'treeSha256':expected['treeSha256'],
            'resolvedWithinTemporaryVendor':True,'copiedVendorUnchanged':True}

def tool_info(path, root):
    try:
        real = path.resolve(strict=True)
        st = real.stat()
    except (FileNotFoundError, PermissionError):
        raise Stop('SYSTEM_TOOL_UNAVAILABLE') from None
    if is_under(real, root) or not str(real).startswith('/nix/store/'):
        raise Stop('SYSTEM_TOOL_BINDING_REQUIRES_REVIEW')
    if not stat.S_ISREG(st.st_mode) or not os.access(real, os.X_OK) or st.st_mode & 0o022:
        raise Stop('SYSTEM_TOOL_PERMISSIONS_UNSAFE')
    # Bound hashing of ordinary Nix executables; do not read arbitrary PATH wrappers.
    if st.st_size > 256 * 1024 * 1024:
        raise Stop('SYSTEM_TOOL_SIZE_LIMIT')
    h = hashlib.sha256()
    with real.open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return {'path': str(path), 'realPath': str(real), 'sha256': h.hexdigest()}

def git_state(root, git_bin, env):
    def run(*args):
        cmd = [git_bin, '--no-pager', '--no-replace-objects', '--no-optional-locks',
               '-c', 'core.fsmonitor=false', *args]
        return subprocess.run(cmd, cwd=root, env=env, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL, timeout=30, check=True).stdout
    top = run('rev-parse', '--show-toplevel').decode().strip()
    head = run('rev-parse', 'HEAD').decode().strip()
    branch = run('branch', '--show-current').decode().strip()
    if Path(top) != root or head != HEAD or branch != BRANCH:
        raise Stop('PROJECT_IDENTITY_CHANGED')
    # Raw status remains local and is never displayed; no file contents are read here.
    status = run('status', '--porcelain=v1', '-z', '--untracked-files=all')
    return {'head': head, 'branch': branch, 'statusSha256': sha(status)}

def execute(cmd, cwd, env, log, timeout):
    # Sampled limits, not an OS sandbox or a hard total-disk quota.
    with log.open('wb') as output:
        proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                stdout=output, stderr=subprocess.STDOUT, start_new_session=True)
        start=time.monotonic();next_progress=start+15
        try:
            while True:
                remaining=timeout-(time.monotonic()-start)
                if remaining<=0:raise subprocess.TimeoutExpired(cmd,timeout)
                try:
                    result=proc.wait(timeout=min(0.5,remaining))
                except subprocess.TimeoutExpired:
                    result=None
                if log.stat().st_size>MAX_LOG_BYTES:raise Stop('CHILD_LOG_LIMIT')
                if shutil.disk_usage(cwd).free<MIN_FREE_BYTES:raise Stop('FREE_DISK_FLOOR_REACHED')
                if result is not None:return result
                if timeout>=60 and time.monotonic()>=next_progress:
                    print('PROGRESS=ISOLATED_INSTALL_RUNNING;SECONDS='+str(int(time.monotonic()-start)),flush=True)
                    next_progress=time.monotonic()+15
        except BaseException:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.wait(timeout=5)
            except ProcessLookupError:
                pass
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait(timeout=5)
            raise

def classify_log(log):
    # Raw logs can include registry URLs: return known npm error codes only.
    with log.open('rb') as f:
        tail = f.read(2 * 1024 * 1024).decode('utf-8', 'replace')
    known = ('EUSAGE','ELOCKVERIFY','ERESOLVE','EINTEGRITY','E401','E403','E404',
             'ENOTFOUND','EAI_AGAIN','ETIMEDOUT','ECONNRESET','ECONNREFUSED','ENOSPC',
             'CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE')
    return [code for code in known if re.search(r'\b' + code + r'\b', tail)]

def qualify():
    root = ROOT
    record = {
        'commandId': 'MMHB_NPM_LOCK_WITH_VENDOR', 'status': 'STOPPED',
        'releaseDecision': 'NO_GO', 'scope': 'DEPENDENCY_INSTALL_ONLY',
        'startedAtUtc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'npmExecuted': False, 'installAttempted': False, 'installExitCode': None,
        'lifecycleScriptsEnabled': False, 'buildRun': False, 'testsRun': False,
        'applicationStarted': False, 'databaseConnected': False, 'deployed': False,
        'liveSourceWritesRequested': 0, 'watchedInputsUnchanged': None, 'watchedVendorUnchanged': None,
        'gitStatusUnchanged': None, 'fullWorkspacePreservationVerified': False,
        'environment': 'CLEAN_TEMP_HOME_NO_PRODUCTION_SECRETS',
    }
    before = before_git = before_vendor = None
    work = None
    git_bin = None
    base_env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'),
                'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null',
                'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_LAZY_FETCH': '1', 'GIT_TERMINAL_PROMPT': '0'}
    try:
        os.umask(0o077)
        if root.resolve(strict=True) != root:
            raise Stop('WORKSPACE_PATH_CHANGED')
        git_bin = shutil.which('git', path=base_env['PATH'])
        if not git_bin or is_under(Path(git_bin).resolve(), root):
            raise Stop('SYSTEM_GIT_UNAVAILABLE')
        before_git = git_state(root, git_bin, base_env)
        before = snapshot(root)
        pkg, lock, raw_pkg, raw_lock = validate_inputs(root, before)
        before_vendor, vendor_blobs, vendor_package = collect_vendor(root)
        validate_vendor_contract(vendor_package, lock)
        record['localVendor'] = before_vendor
        record['deploymentConfigurationReview'] = 'FULL_CONFIG_DIFFERENCE_PENDING;NOT_A_DEPLOYMENT_GATE'
        record['dependencySecurityAudit'] = 'NOT_RUN;NOT_A_RELEASE_PASS'
        record['source'] = before_git
        record['inputSha256'] = {p: before[p]['sha256'] for p in PINS}
        record['declaredPackageManager'] = pkg.get('packageManager')
        node, npm = SYSTEM_BIN / 'node', SYSTEM_BIN / 'npm'
        record['tools'] = {'node': tool_info(node, root), 'npm': tool_info(npm, root)}
        # The temporary install is a lockfile comparison, not a production manager choice.
        tmp_root = Path('/tmp').resolve(strict=True)
        if is_under(tmp_root, root) or shutil.disk_usage(tmp_root).free < 3 * 1024 * 1024 * 1024:
            raise Stop('ISOLATED_DISK_SPACE_OR_LOCATION_UNSUITABLE')
        work = Path(tempfile.mkdtemp(prefix='mmhb-npm-vendor-20261016-', dir=tmp_root))
        project, home, cache = work / 'project', work / 'home', work / 'cache'
        for p in (project, home, cache):
            p.mkdir(mode=0o700)
        record['evidenceDirectory'] = str(work)
        (project / 'package.json').write_bytes(raw_pkg)
        (project / 'package-lock.json').write_bytes(raw_lock)
        copy_vendor(project, vendor_blobs)
        for name in ('user.npmrc', 'global.npmrc'):
            (work / name).write_bytes(b'')
        env = {'PATH': str(SYSTEM_BIN) + ':/usr/bin:/bin', 'HOME': str(home),
               'TMPDIR': str(work), 'LANG': 'C.UTF-8', 'CI': 'true',
               'NPM_CONFIG_USERCONFIG': str(work / 'user.npmrc'),
               'NPM_CONFIG_GLOBALCONFIG': str(work / 'global.npmrc'),
               'NPM_CONFIG_CACHE': str(cache), 'NPM_CONFIG_UPDATE_NOTIFIER': 'false',
               'NPM_CONFIG_IGNORE_SCRIPTS': 'true', 'NPM_CONFIG_AUDIT': 'false',
               'NPM_CONFIG_FUND': 'false', 'NPM_CONFIG_STRICT_SSL': 'true',
               'NPM_CONFIG_REPLACE_REGISTRY_HOST': 'never',
               'NPM_CONFIG_REGISTRY': 'https://registry.npmjs.org/'}
        for label, exe in (('node', node), ('npm', npm)):
            if label == 'npm':
                record['npmExecuted'] = True
            log = work / (label + '-version.private.log')
            if execute([str(exe), '--version'], project, env, log, 30):
                raise Stop('SYSTEM_TOOL_VERSION_FAILED')
            value = read_bounded(log).decode().strip()
            if not re.fullmatch(r'v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?', value):
                raise Stop('SYSTEM_TOOL_VERSION_UNEXPECTED')
            record['tools'][label]['version'] = value
        if record['tools']['node']['version'] != 'v24.13.0':
            raise Stop('NODE_RUNTIME_CHANGED')
        command = [str(npm), 'ci', '--ignore-scripts', '--include=dev', '--include=optional',
                   '--no-audit', '--no-fund', '--progress=false', '--fetch-retries=0',
                   '--fetch-timeout=60000']
        record['installArguments'] = command[1:]
        if collect_vendor(root)[0]['treeSha256'] != before_vendor['treeSha256'] or snapshot(root) != before:
            raise Stop('SOURCE_CHANGED_BEFORE_INSTALL')
        record['installAttempted'] = True
        log = work / 'npm-ci.private.log'
        record['installExitCode'] = execute(command, project, env, log, 1200)
        record['npmErrorCodes'] = classify_log(log)
        if record['installExitCode']:
            raise Stop('ORIGINAL_LOCK_INSTALL_FAILED')
        if any(sha(read_bounded(project / p)) != PINS[p] for p in ('package.json', 'package-lock.json')):
            raise Stop('ISOLATED_MANIFEST_OR_LOCK_CHANGED')
        installed = {}
        for name in PACKAGES:
            key = 'node_modules/' + name
            expected = lock['packages'].get(key, {}).get('version')
            if not expected:
                raise Stop('FOCUSED_LOCK_ENTRY_MISSING')
            metadata = project / key / 'package.json'
            if not is_under(metadata.resolve(strict=True), project):
                raise Stop('ISOLATED_DEPENDENCY_PATH_ESCAPED')
            raw = read_bounded(metadata)
            obj = json.loads(raw)
            if obj.get('name') != name or obj.get('version') != expected:
                raise Stop('INSTALLED_PACKAGE_DIFFERS_FROM_LOCK')
            installed[name] = {'version': obj['version'], 'metadataSha256': sha(raw)}
        record['installedFocusedPackages'] = installed
        record['isolatedLockUnchanged'] = True
        record['installedLocalPackage'] = verify_installed_vendor(project, before_vendor)
        # Capture next build inputs without running their commands or loading configs.
        record['buildScriptReview'] = {
            key: {'length': len(val), 'sha256': sha(val.encode())}
            for key, val in pkg.get('scripts', {}).items()
            if isinstance(val, str) and ('build' in key or key in ('pretest', 'test'))
        }
        record['status'] = 'ISOLATED_ORIGINAL_LOCK_WITH_VENDOR_PASS'
        record['nextRequiredAction'] = 'REVIEW_INSTALL_RECEIPT_AND_PLAN_EXACT_SOURCE_BUILD;DO_NOT_DEPLOY'
    except Stop as exc:
        record['reason'] = str(exc)
    except subprocess.TimeoutExpired:
        record['reason'] = 'CHILD_PROCESS_TIMEOUT'
    except KeyboardInterrupt:
        record['reason'] = 'OWNER_INTERRUPTED'
    except Exception:
        record['reason'] = 'BOUNDED_QUALIFICATION_ERROR'
    finally:
        if before is not None:
            try:
                record['watchedInputsUnchanged'] = snapshot(root) == before
            except Exception:
                record['watchedInputsUnchanged'] = False
        if before_vendor is not None:
            try:
                record['watchedVendorUnchanged'] = collect_vendor(root)[0]['treeSha256'] == before_vendor['treeSha256']
            except Exception:
                record['watchedVendorUnchanged'] = False
        if before_git is not None:
            try:
                record['gitStatusUnchanged'] = git_state(root, git_bin, base_env) == before_git
            except Exception:
                record['gitStatusUnchanged'] = False
        if record['watchedInputsUnchanged'] is False or record['gitStatusUnchanged'] is False or record['watchedVendorUnchanged'] is False:
            record['status'] = 'STOPPED'
            record['preservationReason'] = 'WATCHED_INPUT_OR_GIT_STATE_CHANGED_REVIEW_REQUIRED'
        if work is not None:
            try:
                (work / 'receipt.json').write_text(json.dumps(record, indent=2) + '\n')
            except Exception:
                record['status'] = 'STOPPED'
                record['receiptWriteFailed'] = True
        # The detailed vendor inventory stays in receipt.json. Share only summary hashes.
        shared = dict(record)
        if isinstance(shared.get('localVendor'), dict):
            shared['localVendor'] = {k:v for k,v in shared['localVendor'].items() if k != 'files'}
        print('RESULT=' + json.dumps(shared, separators=(',', ':')))
    return 0 if record['status'] == 'ISOLATED_ORIGINAL_LOCK_WITH_VENDOR_PASS' else 1

if __name__ == '__main__':
    raise SystemExit(qualify())


MMHB_VENDOR_PY
)
