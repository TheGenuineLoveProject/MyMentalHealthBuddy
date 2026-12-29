#!/usr/bin/env python3
"""Preserve the named completed SOURCE capture and extract package PATH references.

No app imports/execution, Git commands, network, installs, builds, database access,
package traversal, tests, repairs, migrations or deployment. Old evidence remains
untouched. New private evidence is written under an existing .git evidence folder.
Report path mentions are UNTRUSTED REFERENCES, never commands or package approval.
This trusts the installed OS/Python and is not a hostile-host attestation.
"""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import stat
import sys

WORKSPACE = Path('/home/runner/workspace')
CAPTURE = Path('/tmp/mmhb-g2-source-evidence-yw7fyczn')
CANDIDATE = WORKSPACE / '.local/qualification/g2-totp-509810b'
PARENT = WORKSPACE / '.git/mmhb-review-evidence'
ARCHIVE_NAME = 'g2-source-capture-72a1c45492fcbb95'
HEAD = '509810b152f1187367b920008eccdfb9a1ec094d'
SOURCE_SHA = 'bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3'
PINS = {
 'generator.py':'80f4fa44640104ddb862575404a6319e3f7dff1aee8556a6994ae81da02d41b0',
 'main-scoped-source.manifest.json':'4170ed0af987204aa67cf4316720b51bd51276332276b8d58f337515acb3ab35',
 'method.json':'b8f41f67838d509df6fc1aa403f8ccf4d968ca79d37c2b37d8f7d54d318fa556',
 'source-current.manifest.json':'72a1c45492fcbb95316fe4bd4e92700db90fa6a001545250cb3062ddbb7fc211',
}
REPORT_NAMES = ('G2-CONTINUATION-EVIDENCE.md', 'G2-CLOCK-EVIDENCE.md')
LIMIT = 2 * 1024 * 1024
VERSION = 'MMHB-G2-EVIDENCE-HANDOFF-1'

class Stop(Exception):
    pass

def need(ok, code):
    if not ok:
        raise Stop(code)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'),
                       ensure_ascii=True, allow_nan=False) + '\n').encode('ascii')

def parse(data):
    def unique(pairs):
        out = {}
        for key, value in pairs:
            need(key not in out, 'DUPLICATE_JSON_KEY')
            out[key] = value
        return out
    def invalid(_):
        raise Stop('INVALID_JSON_NUMBER')
    return json.loads(data, object_pairs_hook=unique, parse_constant=invalid)

def stamp(s):
    return (s.st_dev, s.st_ino, s.st_mode, s.st_nlink, s.st_uid, s.st_gid,
            s.st_size, s.st_mtime_ns, s.st_ctime_ns)

def dirfd(path):
    path = Path(path)
    need(path.is_absolute() and '..' not in path.parts, 'UNSAFE_DIRECTORY')
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            nxt = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except BaseException:
        os.close(fd)
        raise

def read(path, limit=LIMIT):
    path = Path(path)
    parent = dirfd(path.parent)
    try:
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, 'rb') as stream:
            before = os.fstat(stream.fileno())
            need(stat.S_ISREG(before.st_mode) and before.st_size <= limit, 'FILE_TYPE_OR_SIZE')
            data = stream.read(limit + 1)
            after = os.stat(path.name, dir_fd=parent, follow_symlinks=False)
            need(len(data) == before.st_size and stamp(before) == stamp(os.fstat(stream.fileno())) == stamp(after),
                 'INPUT_CHANGED_DURING_READ')
            return data, stamp(before)
    finally:
        os.close(parent)

def write_new(directory, name, raw):
    need(re.fullmatch(r'[A-Za-z0-9_.-]+', name) is not None, 'BAD_OUTPUT_NAME')
    parent = dirfd(directory)
    try:
        fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=parent)
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        os.fsync(parent)
    finally:
        os.close(parent)
    need(read(directory / name)[0] == raw, 'OUTPUT_READBACK_FAILED')

def load_capture(capture, pins, expected_head, expected_source, candidate, source_count=417, main_count=415):
    raw = {name: read(capture / name)[0] for name in pins}
    for name, expected in pins.items():
        need(sha(raw[name]) == expected, 'CAPTURE_ARTIFACT_CHANGED')
    raw['result.json'] = read(capture / 'result.json')[0]
    result, method = parse(raw['result.json']), parse(raw['method.json'])
    manifest = parse(raw['source-current.manifest.json'])
    baseline = parse(raw['main-scoped-source.manifest.json'])
    need(result.get('command_id') == 'MMHB-G2-SOURCE-CAPTURE-1' and
         result.get('status') == 'CURRENT_SOURCE_CAPTURED_NOT_G2_ACCEPTANCE' and
         result.get('G2_STATUS') == 'OPEN' and result.get('RELEASE_DECISION') == 'NO_GO',
         'CAPTURE_RECEIPT_NOT_EXPECTED')
    need(result.get('observed_main_head') == expected_head and
         result.get('source_raw_stream_sha256') == expected_source and
         result.get('source_file_count') == source_count and
         result.get('main_tracked_source_count') == main_count and
         result.get('output_directory') == str(capture) and
         result.get('artifact_sha256') == pins and result.get('scoped_stable_reads') is True,
         'CAPTURE_RECEIPT_IDENTITY_DIFFERS')
    need(manifest.get('root') == str(candidate) and
         manifest.get('raw_stream_sha256') == expected_source and
         manifest.get('file_count') == source_count and
         len(manifest.get('files', [])) == source_count and
         baseline.get('head') == expected_head and len(baseline.get('files', [])) == main_count,
         'MANIFEST_RECEIPT_DISAGREEMENT')
    need(method.get('tool') == 'MMHB-G2-SOURCE-CAPTURE-1' and
         method.get('generator_sha256') == pins['generator.py'], 'METHOD_IDENTITY_DIFFERS')
    refs = method.get('named_report_identities')
    need(isinstance(refs, dict) and set(refs) == set(REPORT_NAMES), 'NAMED_REPORT_SET_DIFFERS')
    return raw, refs

# Only path-like tokens, never surrounding free text, are emitted. Any match is
# a report reference, not authorization to traverse it or evidence of a package.
PATH_TOKEN = re.compile(r'(?<![A-Za-z0-9_./:@%+~$?=&\\-])(?:\./|/)?[A-Za-z0-9_.@+-]+(?:/[A-Za-z0-9_.@+-]+)+(?![A-Za-z0-9_./:@%+~$?=&\\-])')
INLINE_SIMPLE = re.compile(r'`([A-Za-z][A-Za-z0-9_.-]{0,63})`')
CONTEXT = re.compile(r'(?i)\b(package|packaged|packaging|build|built|bundle|artifact|output|dist|manifest|fingerprint)\b')
SECRET_LINE = re.compile(r'(?i)(?:private[ _-]?key|api[ _-]?key|authorization\s*[:=]|bearer\s|password\s*[:=]|secret\s*[:=]|token\s*[:=])')
ROOT_LABEL = re.compile(r'(?i)(?:package|artifact|bundle)[ _-]*(?:root|directory|dir|path)|(?:root|directory|dir)[ _-]*(?:of[ _-]*)?(?:package|artifact|bundle)')

def path_reference(value, workspace, candidate):
    original = value
    value = value.removeprefix('./')
    parts = value.split('/')
    need(len(value) <= 512, 'PATH_REFERENCE_TOO_LONG')
    if any(p in ('..', '.ssh', '.git') or p.lower().startswith('.env') or
           p.lower() in ('credentials.json', 'secrets.json', 'id_rsa', 'id_ed25519') or
           p.lower().endswith(('.pem','.key','.p12','.pfx','.sqlite','.sqlite3')) for p in parts):
        return None
    if value.startswith('/'):
        if not value.startswith(str(workspace) + '/'):
            return None
        scope = 'ABSOLUTE_INSIDE_ISOLATED_CANDIDATE' if value.startswith(str(candidate) + '/') else 'ABSOLUTE_INSIDE_WORKSPACE'
        if value == str(candidate):
            scope = 'ABSOLUTE_ISOLATED_CANDIDATE'
    elif value.startswith('.local/qualification/'):
        scope = 'WORKSPACE_RELATIVE_AS_WRITTEN'
    else:
        scope = 'RELATIVE_BASE_NOT_ESTABLISHED'
    return {'path_as_written': original, 'scope': scope, 'filesystem_path_checked': False}

def extract_paths(raw, workspace, candidate):
    text = raw.decode('utf-8', 'strict')
    matches, seen = [], set()
    skipped_sensitive = 0
    for lineno, line in enumerate(text.splitlines(), 1):
        if not CONTEXT.search(line):
            continue
        if SECRET_LINE.search(line) or '://' in line or any(ord(c) < 32 and c != '\t' for c in line):
            skipped_sensitive += 1
            continue
        tokens = [m.group(0) for m in PATH_TOKEN.finditer(line)]
        tokens += [m.group(1) for m in INLINE_SIMPLE.finditer(line) if m.group(1) in ('dist','build','output','package','project')]
        for token in tokens:
            item = path_reference(token, workspace, candidate)
            if item is None:
                continue
            key = (lineno, item['path_as_written'])
            if key in seen:
                continue
            seen.add(key)
            item.update(line=lineno, package_root_label_on_same_line=bool(ROOT_LABEL.search(line)),
                        interpretation='UNVERIFIED_TEXT_REFERENCE_NOT_PACKAGE_ROOT_APPROVAL')
            matches.append(item)
            need(len(matches) <= 48, 'PATH_REFERENCE_LIMIT_REQUIRES_REVIEW')
    return {'path_references':matches, 'sensitive_or_url_lines_skipped':skipped_sensitive,
            'extraction_scope':'same-line lexical references; not a Markdown/JS parser; no referenced path opened'}

def inspect_reports(candidate, refs, workspace):
    out, watched = {}, {}
    for name in REPORT_NAMES:
        ref = refs[name]
        need(isinstance(ref, dict), 'REPORT_IDENTITY_INVALID')
        if ref.get('presence') == 'not_found_at_named_path':
            out[name] = {'state':'NOT_PRESENT_IN_CAPTURE_RECORD_NO_SEARCH_PERFORMED'}
            continue
        need(ref.get('presence') == 'present' and isinstance(ref.get('bytes'), int) and
             re.fullmatch('[0-9a-f]{64}', str(ref.get('sha256'))) is not None, 'REPORT_IDENTITY_INVALID')
        data, metadata = read(candidate / name)
        need(len(data) == ref['bytes'] and sha(data) == ref['sha256'], 'G2_REPORT_CHANGED_SINCE_SOURCE_CAPTURE')
        watched[name] = (data, metadata)
        out[name] = {'state':'MATCHES_IDENTITY_RECORDED_BY_SOURCE_CAPTURE','sha256':sha(data),
                     'bytes':len(data), **extract_paths(data, workspace, candidate)}
    for name, expected in watched.items():
        need(read(candidate / name) == expected, 'G2_REPORT_CHANGED_DURING_REFERENCE_READ')
    return out, watched

def preserve(directory, payloads, written=None):
    written = [] if written is None else written
    parent = dirfd(directory.parent)
    new = False
    try:
        info = os.fstat(parent)
        need(info.st_uid == os.geteuid() and not info.st_mode & 0o022, 'EVIDENCE_PARENT_OWNERSHIP_OR_MODE')
        try:
            os.mkdir(directory.name, 0o700, dir_fd=parent)
            new = True
            os.fsync(parent)
        except FileExistsError:
            pass
    finally:
        os.close(parent)
    folder = dirfd(directory)
    try:
        info = os.fstat(folder)
        need(info.st_uid == os.geteuid() and not info.st_mode & 0o077, 'ARCHIVE_NOT_PRIVATE')
        entries = set(os.listdir(folder))
    finally:
        os.close(folder)
    if not new:
        need(entries == set(payloads) or entries == set(payloads) | {'package-reference-review.json'},
             'EXISTING_ARCHIVE_INCOMPLETE_OR_DIFFERENT_KEEP_IT')
        need(all(read(directory / name)[0] == value for name, value in payloads.items()), 'EXISTING_ARCHIVE_BYTES_DIFFER')
        return False
    for name, value in payloads.items():
        write_new(directory, name, value)
        written.append(name)
    return True

def bridge(capture, candidate, workspace, parent, pins, delivery, result,
           expected_head=HEAD, expected_source=SOURCE_SHA, source_count=417, main_count=415,
           archive_name=ARCHIVE_NAME):
    raw, refs = load_capture(capture, pins, expected_head, expected_source, candidate, source_count, main_count)
    directory = parent / archive_name
    result['archive_directory'] = str(directory)
    payloads = {('source-capture.result.json' if n == 'result.json' else n):v for n,v in raw.items()}
    payloads['handoff-generator.py'] = delivery
    preservation = {
        'schema':'mmhb-g2-capture-preservation/v1','original_capture_directory':str(capture),
        'original_capture_file_sha256':{name:sha(value) for name,value in raw.items()},
        'receipt_hash_observed_now_not_independently_pinned_before':'result.json',
        'pinned_artifact_hashes_from_user_report':pins,
        'source_raw_stream_sha256_as_recorded':expected_source,
        'historical_provenance':'UNRESOLVED','current_source_reread':False,
        'package_capture':False, 'release_decision':'NO_GO',
        'limitation':'workspace-local private copy; not an off-workspace backup or signed attestation',
    }
    payloads['preservation.json'] = encode(preservation)
    result['partial_archive_may_exist'] = True
    created = preserve(directory, payloads, result['new_evidence_files_written'])
    result['source_capture_preserved'] = True
    result['archive_reused'] = not created
    result['partial_archive_may_exist'] = False
    # These are only the two already recorded reports, not build logs or a tree search.
    reports, watched = inspect_reports(candidate, refs, workspace)
    review = {'schema':'mmhb-g2-package-path-references/v1','reports':reports,
              'package_root_confirmed':False,'package_files_read':0,
              'historical_procedure_recovered':False,'release_decision':'NO_GO'}
    review_raw = encode(review)
    try:
        saved = read(directory / 'package-reference-review.json')[0]
        need(saved == review_raw, 'SAVED_REFERENCE_REVIEW_DIFFERS_KEEP_EVIDENCE')
    except FileNotFoundError:
        write_new(directory, 'package-reference-review.json', review_raw)
        result['new_evidence_files_written'].append('package-reference-review.json')
    for name, value in raw.items():
        need(read(capture / name)[0] == value, 'ORIGINAL_CAPTURE_CHANGED_DURING_HANDOFF')
    for name, value in payloads.items():
        need(read(directory / name)[0] == value, 'ARCHIVE_CHANGED_DURING_HANDOFF')
    for name, expected in watched.items():
        need(read(candidate / name) == expected, 'G2_REPORT_CHANGED_BEFORE_FINAL_RESULT')
    result.update(status='SOURCE_CAPTURE_PRESERVED_PACKAGE_REFERENCES_REVIEWED_NOT_ACCEPTANCE',
                  source_raw_stream_sha256_as_recorded=expected_source,
                  package_reference_review=review,
                  original_capture_files_unchanged=True, archive_bytes_rechecked=True,
                  next_action='REVIEW_REFERENCED_PACKAGE_ROOT_AND_SCOPE;DO_NOT_BUILD_TEST_OR_DEPLOY')
    return result

def main():
    result = {'command_id':VERSION,'status':'STOPPED','G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
              'source_capture_preserved':False,'new_evidence_files_written':[],
              'application_source_writes':0,'application_tests_run':0,'builds_run':0,
              'database_actions':0,'deployments':0,'agent_requests':0,'network_operations_requested':0,
              'package_root_confirmed':False,'package_files_read':0,
              'main_head_currently_reverified':False,'source_contents_currently_reverified':False,
              'historical_provenance':'UNRESOLVED'}
    def deadline(*_):
        raise Stop('HANDOFF_TIME_LIMIT')
    signal.signal(signal.SIGALRM, deadline)
    signal.alarm(45)
    os.umask(0o077)
    try:
        need(sys.platform.startswith('linux') and Path.cwd() == WORKSPACE,
             'RUN_IN_EXISTING_MMHB_REPLIT_SHELL')
        delivery = globals().get('__verified_delivery_bytes__')
        need(isinstance(delivery, bytes) and sha(delivery) == globals().get('__verified_delivery_sha256__'),
             'USE_HASH_VERIFYING_LAUNCHER')
        bridge(CAPTURE,CANDIDATE,WORKSPACE,PARENT,PINS,delivery,result)
        code = 0
    except BaseException as error:
        result.update(status='STOPPED',reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      next_action='RETURN_RESULT;KEEP_ORIGINAL_AND_NEW_EVIDENCE;DO_NOT_CHANGE_HASHES')
        code = 2
    finally:
        signal.alarm(0)
    print('RESULT='+json.dumps(result,sort_keys=True,separators=(',',':')))
    return code

if __name__ == '__main__':
    raise SystemExit(main())
