#!/usr/bin/env python3
"""MMHB G2 current SOURCE inventory only; not historical reconciliation.

No app/dependency imports, builds, application tests, database/network operations,
repairs, migrations, service starts, deployments, Git writes, or secret printing.
Only new evidence files in a private /tmp directory are written. Access times may
be updated by the OS. Run using the supplied hash-verifying Replit Shell launcher.
This trusts the OS, installed Python and Git; it is not a hostile-host attestation.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

VERSION = 'MMHB-G2-SOURCE-CAPTURE-1'
WORKSPACE = Path('/home/runner/workspace')
CANDIDATE_REL = '.local/qualification/g2-totp-509810b'
EXPECTED_HEAD = '509810b152f1187367b920008eccdfb9a1ec094d'
SOURCE_COUNT = 417
MAIN_SOURCE_COUNT = 415
CURRENT_SOURCE = 'bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3'
HISTORICAL_SOURCE = '7b777ffb8aa2f8b376a314b85f303ead48fbe787db31c68832de051f535c037b'
CURRENT_PACKAGE = 'e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e'
HISTORICAL_PACKAGE = '9e4166ac482db384cc5a8cfb225b0e03b0aa103ae0ff149e26a0e042d2d1d4e4'
CHANGED = {
    'server/auth/mfa.service.mjs', 'server/routes/account.mjs',
    'server/routes/auth.mjs', 'server/services/mfaRecoveryLogin.service.mjs',
    'server/services/sessionBoundary.mjs',
}
ADDED = {'server/services/mfaTotpLogin.service.mjs',
         'server/db/migrations/mfa-totp-replay.sql'}
SCOPES = ('server', 'shared', 'package.json', 'package-lock.json')
REPORTS = ('G2-CONTINUATION-EVIDENCE.md', 'G2-CLOCK-EVIDENCE.md')
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
MAX_ENTRIES = 10000


class Stop(Exception):
    """Public errors are fixed codes, never raw file contents or exception text."""


def need(condition: bool, code: str) -> None:
    if not condition:
        raise Stop(code)


def sha(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def canonical(value: object) -> bytes:
    # The manifest digest is distinct from the raw-path/raw-byte source digest.
    return (json.dumps(value, sort_keys=True, separators=(',', ':'),
                       ensure_ascii=True, allow_nan=False) + '\n').encode('ascii')


def stamp(s: os.stat_result) -> tuple:
    # atime is deliberately not an integrity claim: normal reads can change it.
    return (s.st_dev, s.st_ino, s.st_mode, s.st_nlink, s.st_uid, s.st_gid,
            s.st_size, s.st_mtime_ns, s.st_ctime_ns)


def valid_rel(name: str) -> str:
    need(isinstance(name, str) and name and not name.startswith('/') and
         '\\' not in name and all(p not in ('', '.', '..') for p in name.split('/')),
         'UNSAFE_RELATIVE_PATH')
    need(not any(ord(c) < 32 or ord(c) == 127 or 0xD800 <= ord(c) <= 0xDFFF
                 for c in name), 'UNSUPPORTED_PATH_ENCODING')
    name.encode('utf-8', 'strict')
    return name


def js_key(name: str) -> bytes:
    # Reproduces JavaScript default string ordering for accepted Unicode paths.
    return valid_rel(name).encode('utf-16-be')


def sensitive_name(name: str) -> bool:
    # Filename guard only, NOT a claim to detect all possible embedded secrets.
    parts = name.lower().split('/')
    return any(p.startswith('.env') or p in ('.ssh', '.git', 'credentials.json',
               'secrets.json', 'id_rsa', 'id_ed25519') or
               p.endswith(('.pem', '.key', '.p12', '.pfx', '.sqlite', '.sqlite3'))
               for p in parts)


def dir_fd(path: Path) -> int:
    need(path.is_absolute() and '..' not in path.parts, 'UNSAFE_DIRECTORY')
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                          dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except BaseException:
        os.close(fd)
        raise


def read_regular(root: Path, name: str, limit: int = MAX_FILE) -> tuple[bytes, tuple]:
    name = valid_rel(name)
    need(not sensitive_name(name), 'BLOCKED_SENSITIVE_FILENAME')
    parent = dir_fd(root.joinpath(*name.split('/')[:-1]))
    try:
        fd = os.open(name.split('/')[-1], os.O_RDONLY | os.O_NOFOLLOW |
                     os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, 'rb') as stream:
            before = os.fstat(stream.fileno())
            need(stat.S_ISREG(before.st_mode) and before.st_size <= limit,
                 'UNSAFE_FILE_TYPE_OR_SIZE')
            raw = stream.read(limit + 1)
            now = os.stat(name.split('/')[-1], dir_fd=parent, follow_symlinks=False)
            need(len(raw) == before.st_size and len(raw) <= limit and
                 stamp(before) == stamp(os.fstat(stream.fileno())) == stamp(now),
                 'INPUT_CHANGED_DURING_READ')
            return raw, stamp(before)
    finally:
        os.close(parent)


def inventory(root: Path) -> dict[str, tuple]:
    """Enumerate the declared source set; no ignored/generated-file exclusions."""
    out: dict[str, tuple] = {}
    dirs = 0
    def walk(fd: int, prefix: str) -> None:
        nonlocal dirs
        dirs += 1
        need(dirs <= MAX_ENTRIES, 'DIRECTORY_BUDGET_EXCEEDED')
        before = stamp(os.fstat(fd))
        names = os.listdir(fd)
        need(len(names) <= MAX_ENTRIES, 'DIRECTORY_ENTRY_BUDGET_EXCEEDED')
        for leaf in sorted(names, key=js_key):
            name = valid_rel(prefix + '/' + leaf)
            need(not sensitive_name(name), 'BLOCKED_SENSITIVE_FILENAME')
            s = os.stat(leaf, dir_fd=fd, follow_symlinks=False)
            if stat.S_ISDIR(s.st_mode):
                child = os.open(leaf, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                                dir_fd=fd)
                try:
                    need(stamp(s) == stamp(os.fstat(child)), 'DIRECTORY_CHANGED')
                    walk(child, name)
                finally:
                    os.close(child)
            else:
                need(stat.S_ISREG(s.st_mode), 'SYMLINK_OR_SPECIAL_INPUT_REFUSED')
                need(s.st_size <= MAX_FILE, 'FILE_SIZE_BUDGET_EXCEEDED')
                out[name] = stamp(s)
                need(len(out) <= MAX_ENTRIES, 'FILE_COUNT_BUDGET_EXCEEDED')
        need(before == stamp(os.fstat(fd)), 'DIRECTORY_CHANGED_DURING_LISTING')
    fd = dir_fd(root)
    try:
        for sub in ('server', 'shared'):
            child = os.open(sub, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                            dir_fd=fd)
            try:
                walk(child, sub)
            finally:
                os.close(child)
        for name in ('package.json', 'package-lock.json'):
            s = os.stat(name, dir_fd=fd, follow_symlinks=False)
            need(stat.S_ISREG(s.st_mode), 'PACKAGE_CONTROL_NOT_REGULAR')
            out[name] = stamp(s)
    finally:
        os.close(fd)
    need(sum(x[6] for x in out.values()) <= MAX_TOTAL, 'SOURCE_BYTE_BUDGET_EXCEEDED')
    return out


def source_capture(root: Path, expected_count: int, expected_sha: str) -> dict:
    before = inventory(root)
    need(len(before) == expected_count, 'SOURCE_FILE_SET_COUNT_CHANGED')
    h = hashlib.sha256()
    rows = []
    for name in sorted(before, key=js_key):
        raw, metadata = read_regular(root, name)
        need(metadata == before[name], 'SOURCE_CHANGED_SINCE_LISTING')
        h.update(name.encode('utf-8')); h.update(b'\0'); h.update(raw); h.update(b'\0')
        rows.append({'path': name, 'type': 'regular', 'bytes': len(raw),
                     'sha256': sha(raw), 'mode_octal': oct(stat.S_IMODE(metadata[2]))})
    need(inventory(root) == before, 'SOURCE_CHANGED_DURING_CAPTURE')
    digest = h.hexdigest()
    need(digest == expected_sha, 'CURRENT_SOURCE_FINGERPRINT_CHANGED')
    return {'rows': rows, 'raw_stream_sha256': digest, 'metadata': before}


def git_reader(root: Path):
    found = shutil.which('git')
    need(found is not None, 'EXISTING_GIT_REQUIRED_NO_INSTALL')
    binary = Path(found).resolve(strict=True)
    need(root not in binary.parents and binary.is_file() and
         not (binary.stat().st_mode & 0o022), 'GIT_EXECUTABLE_REQUIRES_REVIEW')
    env = {'PATH': str(binary.parent) + ':/usr/bin:/bin', 'LC_ALL': 'C',
           'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null',
           'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_LAZY_FETCH': '1',
           'GIT_TERMINAL_PROMPT': '0', 'GIT_ALLOW_PROTOCOL': ''}
    allowed = {'rev-parse', 'ls-files', 'ls-tree', '--version'}
    def g(*args: str) -> bytes:
        need(args and args[0] in allowed, 'UNAPPROVED_GIT_OPERATION')
        proc = subprocess.run(
            [str(binary), '--no-pager', '--no-replace-objects', '--no-optional-locks',
             '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
             '-c', 'core.hooksPath=/dev/null', *args],
            cwd=root, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, timeout=20, check=False)
        need(proc.returncode == 0 and len(proc.stdout) <= 8 * 1024 * 1024,
             'READ_ONLY_GIT_QUERY_FAILED')
        return proc.stdout
    return g


def parse_git_entries(raw: bytes, index: bool) -> dict:
    need(raw.endswith(b'\0'), 'GIT_LIST_FORMAT_UNSUPPORTED')
    result = {}
    for entry in raw[:-1].split(b'\0'):
        prefix, path = entry.split(b'\t', 1)
        mode, second, third = prefix.decode('ascii').split(' ')
        name = valid_rel(path.decode('utf-8', 'strict'))
        need(name in ('package.json', 'package-lock.json') or
             name.startswith(('server/', 'shared/')), 'TRACKED_SCOPE_UNEXPECTED')
        need(mode in ('100644', '100755'), 'TRACKED_INPUT_NOT_REGULAR')
        digest = second if index else third
        need((third == '0') if index else (second == 'blob'), 'UNMERGED_OR_NON_BLOB_INPUT')
        need(re.fullmatch('[0-9a-f]{40}', digest) is not None and name not in result,
             'TRACKED_IDENTITY_INVALID')
        result[name] = (mode, digest)
    return result


def main_snapshot(root: Path, g, candidate_rows: list[dict]) -> dict:
    need(g('rev-parse', '--show-toplevel').strip() == str(root).encode(), 'WRONG_GIT_ROOT')
    head = g('rev-parse', '--verify', 'HEAD^{commit}').strip().decode('ascii')
    need(head == EXPECTED_HEAD, 'MAIN_HEAD_CHANGED_DO_NOT_RESET')
    index_raw = g('ls-files', '--stage', '-z', '--', *SCOPES)
    head_raw = g('ls-tree', '-r', '-z', '--full-tree', 'HEAD', '--', *SCOPES)
    index, tree = parse_git_entries(index_raw, True), parse_git_entries(head_raw, False)
    need(index == tree, 'SCOPED_INDEX_DIFFERS_FROM_HEAD')
    need(len(index) == MAIN_SOURCE_COUNT, 'MAIN_TRACKED_SOURCE_COUNT_CHANGED')
    candidate = {row['path']: row for row in candidate_rows}
    need(set(candidate) - set(index) == ADDED and not (set(index) - set(candidate)),
         'CANDIDATE_ADDITION_OR_MISSING_SCOPE_CHANGED')
    changed, rows, metadata = set(), [], {}
    total = 0
    for name in sorted(index, key=js_key):
        raw, info = read_regular(root, name)
        total += len(raw); need(total <= MAX_TOTAL, 'MAIN_SOURCE_BYTE_BUDGET_EXCEEDED')
        git_blob = hashlib.sha1(b'blob ' + str(len(raw)).encode('ascii') + b'\0' + raw).hexdigest()
        need(git_blob == index[name][1], 'MAIN_RAW_SOURCE_DIFFERS_FROM_HEAD')
        executable = bool(info[2] & 0o111)
        need(executable == (index[name][0] == '100755'), 'MAIN_MODE_DIFFERS_FROM_HEAD')
        digest = sha(raw)
        if digest != candidate[name]['sha256']:
            changed.add(name)
        rows.append({'path': name, 'type': 'regular', 'bytes': len(raw),
                     'sha256': digest, 'git_blob_sha1': git_blob, 'git_mode': index[name][0]})
        metadata[name] = info
    need(changed == CHANGED, 'CANDIDATE_CHANGED_FILE_SCOPE_DIFFERS')
    return {'head': head, 'index_listing_sha256': sha(index_raw),
            'head_listing_sha256': sha(head_raw), 'rows': rows, 'metadata': metadata,
            'comparison': {'identical': len(index) - len(changed),
                           'changed': sorted(changed, key=js_key), 'added': sorted(ADDED, key=js_key)}}


def named_report_identities(root: Path) -> dict:
    result = {}
    for name in REPORTS:
        try:
            raw, metadata = read_regular(root, name, 2 * 1024 * 1024)
            result[name] = {'presence': 'present', 'bytes': len(raw),
                            'sha256': sha(raw), 'metadata': metadata}
        except FileNotFoundError:
            result[name] = {'presence': 'not_found_at_named_path'}
    return result


def exclusive_write(directory: Path, name: str, raw: bytes) -> str:
    need('/' not in name and valid_rel(name) == name, 'UNSAFE_OUTPUT_NAME')
    parent = dir_fd(directory)
    try:
        fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
                     0o600, dir_fd=parent)
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw); stream.flush(); os.fsync(stream.fileno())
    finally:
        os.close(parent)
    check, _ = read_regular(directory, name, 8 * 1024 * 1024)
    need(check == raw, 'NEW_EVIDENCE_READBACK_FAILED')
    return sha(raw)


def run() -> int:
    report = {'command_id': VERSION, 'status': 'STOPPED', 'G2_STATUS': 'OPEN',
              'RELEASE_DECISION': 'NO_GO', 'application_source_writes': 0,
              'application_tests_run': 0, 'builds_run': 0, 'database_actions': 0,
              'deployments': 0, 'agent_requests': 0,
              'network_operations_requested': 0,
              'package_capture': 'NOT_RUN_ROOT_UNCONFIRMED',
              'historical_provenance': 'UNRESOLVED_AS_REPORTED',
              'historical_execution_record_search': 'NOT_PERFORMED_BY_THIS_TOOL',
              'evidence_files_written': []}
    output = None
    def deadline(signum, frame):
        raise Stop('INSPECTION_DEADLINE_REACHED')
    signal.signal(signal.SIGALRM, deadline); signal.alarm(90)
    try:
        need(sys.platform.startswith('linux') and Path.cwd() == WORKSPACE,
             'RUN_IN_EXISTING_MMHB_REPLIT_SHELL_NOT_MAC_TERMINAL')
        delivery = globals().get('__verified_delivery_bytes__')
        delivery_sha = globals().get('__verified_delivery_sha256__')
        need(isinstance(delivery, bytes) and sha(delivery) == delivery_sha,
             'USE_SUPPLIED_HASH_VERIFYING_LAUNCHER')
        candidate = WORKSPACE / CANDIDATE_REL
        fd = dir_fd(candidate); os.close(fd)
        g = git_reader(WORKSPACE)
        need(g('rev-parse', '--verify', 'HEAD^{commit}').strip().decode('ascii') == EXPECTED_HEAD,
             'MAIN_HEAD_CHANGED_DO_NOT_RESET')
        first = source_capture(candidate, SOURCE_COUNT, CURRENT_SOURCE)
        baseline = main_snapshot(WORKSPACE, g, first['rows'])
        refs = named_report_identities(candidate)
        second = source_capture(candidate, SOURCE_COUNT, CURRENT_SOURCE)
        need(first == second, 'CANDIDATE_CHANGED_BETWEEN_FULL_READS')
        need(baseline == main_snapshot(WORKSPACE, g, second['rows']),
             'MAIN_SOURCE_CHANGED_BETWEEN_FULL_READS')
        need(refs == named_report_identities(candidate), 'NAMED_REPORT_CHANGED')
        manifest = {'schema': 'mmhb-current-source-inventory/v1', 'status': 'CURRENT_ONLY',
                    'root': str(candidate), 'file_count': len(first['rows']),
                    'raw_stream_sha256': first['raw_stream_sha256'],
                    'raw_stream_definition': 'SHA256(concat(UTF8(relative_path),NUL,raw_bytes,NUL)); paths sorted by UTF16 code units',
                    'scope': ['server/**', 'shared/**', 'package.json', 'package-lock.json'],
                    'exclusions_within_scope': [], 'files': first['rows']}
        baseline_manifest = {'schema': 'mmhb-main-scoped-source-inventory/v1',
                             'root': str(WORKSPACE), 'head': baseline['head'],
                             'files': baseline['rows'], 'comparison': baseline['comparison'],
                             'full_workspace_clean_reverified': False}
        os.umask(0o077)
        fd = dir_fd(Path('/tmp')); os.close(fd)
        output = Path(tempfile.mkdtemp(prefix='mmhb-g2-source-evidence-', dir='/tmp'))
        need(output.is_absolute() and WORKSPACE not in output.parents and
             output.resolve(strict=True) == output, 'OUTPUT_NOT_OUTSIDE_INPUT_ROOTS')
        report['output_directory'] = str(output)
        artifacts = {}
        payloads = {
            'source-current.manifest.json': canonical(manifest),
            'main-scoped-source.manifest.json': canonical(baseline_manifest),
            'generator.py': delivery,
            'method.json': canonical({
                'tool': VERSION, 'generator_sha256': delivery_sha,
                'python_version': sys.version.split()[0],
                'python_executable': str(Path(sys.executable).resolve()),
                'git_version': g('--version').decode('ascii').strip(),
                'invocation': 'supplied pinned launcher; python3 -I -S -B; no app imports',
                'manifest_encoding': 'ASCII compact JSON, sorted object keys, escaped Unicode, one final LF',
                'source_ordering': 'UTF16 code-unit lexical ordering; no text or path normalization',
                'integrity_stamp_excludes': ['atime'],
                'historical_source_as_reported': HISTORICAL_SOURCE,
                'current_source_expected_as_reported': CURRENT_SOURCE,
                'historical_package_as_reported': HISTORICAL_PACKAGE,
                'current_package_as_reported_NOT_RECOMPUTED': CURRENT_PACKAGE,
                'named_report_identities': {k: {a: b for a, b in v.items() if a != 'metadata'}
                                            for k, v in refs.items()},
                'limitations': ['not signed provenance', 'not historical input recovery',
                               'not a full workspace scan', 'package root not established',
                               'not a build or runtime qualification',
                               'filename guards are not comprehensive secret detection',
                               'two stable observations do not prove uninterrupted historical stability']})}
        for name, raw in payloads.items():
            artifacts[name] = exclusive_write(output, name, raw)
            report['evidence_files_written'].append(name)
        # Check again after evidence creation; a detected race never becomes success.
        need(source_capture(candidate, SOURCE_COUNT, CURRENT_SOURCE) == first,
             'CANDIDATE_CHANGED_WHILE_SAVING_EVIDENCE')
        need(main_snapshot(WORKSPACE, g, first['rows']) == baseline,
             'MAIN_CHANGED_WHILE_SAVING_EVIDENCE')
        need(named_report_identities(candidate) == refs, 'REPORT_CHANGED_WHILE_SAVING_EVIDENCE')
        report.update(status='CURRENT_SOURCE_CAPTURED_NOT_G2_ACCEPTANCE',
                      observed_main_head=baseline['head'], source_file_count=SOURCE_COUNT,
                      source_raw_stream_sha256=first['raw_stream_sha256'],
                      main_tracked_source_count=MAIN_SOURCE_COUNT,
                      source_comparison=baseline['comparison'],
                      scoped_stable_reads=True, full_workspace_clean_reverified=False,
                      artifact_sha256=artifacts,
                      captured_at_utc=datetime.now(timezone.utc).isoformat(),
                      next_action='REVIEW_MANIFEST_AND_RECOVER_EXACT_G2_PACKAGE_ROOT_FROM_EXISTING_RECEIPT;NO_BUILD_OR_TEST')
        # Only a complete final result marks a usable capture. Partial outputs stay
        # explicitly non-accepting and must not be substituted for this receipt.
        final_report = dict(report, evidence_files_written=report['evidence_files_written'] + ['result.json'])
        exclusive_write(output, 'result.json', canonical(final_report))
        report = final_report
    except BaseException as exc:
        report['status'] = 'STOPPED'
        report['reason'] = str(exc) if isinstance(exc, Stop) else type(exc).__name__
        report['next_action'] = 'RETURN_RESULT_ONLY;DO_NOT_CHANGE_EXPECTATIONS_OR_RETRY_AUTOMATICALLY'
        if output is not None:
            report['partial_output_directory'] = str(output)
    finally:
        signal.alarm(0)
    print('RESULT=' + json.dumps(report, sort_keys=True, separators=(',', ':')))
    return 0 if report['status'] == 'CURRENT_SOURCE_CAPTURED_NOT_G2_ACCEPTANCE' else 2


if __name__ == '__main__':
    raise SystemExit(run())
