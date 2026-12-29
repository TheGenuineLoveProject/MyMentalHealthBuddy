#!/usr/bin/env python3
"""Observe ONE proposed current G2 package location, not recovered build history.

Reads the archived source manifest and two pinned G2 reports as data. Inspects
ONLY candidate/{server,shared,package.json,package-lock.json} and candidate/dist.
The dist location is a declared hypothesis; it is not inferred by a path regex.
Accepts the current inventory only if the whole 953-file raw-stream fingerprint
matches the current reconciliation report. Never searches alternate roots/methods.

No imports/execution of project code, subprocesses, Git, network, DB, installation,
application tests, rebuilds, deployment, or changes to existing evidence. Only new
private observation files are written in a dedicated .git evidence directory.
Reads may update atime. Assumes trusted OS/Python/filesystem, not a hostile-host
attestation, immutable snapshot, recovered build provenance or secret-free scan.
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

VERSION = 'MMHB-G2-CURRENT-PACKAGE-CHECK-1'
ROOT = Path('/home/runner/workspace')
CANDIDATE = ROOT / '.local/qualification/g2-totp-509810b'
ARCHIVE = ROOT / '.git/mmhb-review-evidence/g2-source-capture-72a1c45492fcbb95'
PARENT = ROOT / '.git/mmhb-review-evidence'
OUTPUT_NAME = 'g2-current-package-e000c47737906ab4-v1'
SOURCE_COUNT = 417
PACKAGE_COUNT = 953
SOURCE_SHA = 'bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3'
PACKAGE_SHA = 'e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e'
HISTORICAL_SOURCE_SHA = '7b777ffb8aa2f8b376a314b85f303ead48fbe787db31c68832de051f535c037b'
HISTORICAL_PACKAGE_SHA = '9e4166ac482db384cc5a8cfb225b0e03b0aa103ae0ff149e26a0e042d2d1d4e4'
SOURCE_MANIFEST_SHA = '72a1c45492fcbb95316fe4bd4e92700db90fa6a001545250cb3062ddbb7fc211'
REPORT_PINS = {
 'G2-CONTINUATION-EVIDENCE.md': ('8caaf8ea5797298a934201ceb6465c9d6a9a7d3444232a24ad93bbcd08da5374', 9133),
 'G2-CLOCK-EVIDENCE.md': ('1cda895444069b1e73a170908e6e7720ada5bbd3b2924671fe837e5de3e0eed8', 3696),
}
SOURCE_SCOPES = ('server', 'shared', 'package.json', 'package-lock.json')
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
MAX_ENTRIES = 10000
MAX_DEPTH = 32

class Stop(Exception):
    """Fixed public codes only; raw OS exception text is never printed."""

def need(ok, code):
    if not ok:
        raise Stop(code)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def encode(obj):
    return (json.dumps(obj, sort_keys=True, separators=(',', ':'),
                       ensure_ascii=True, allow_nan=False) + '\n').encode('ascii')

def parse(raw):
    def unique(pairs):
        out = {}
        for key, value in pairs:
            need(key not in out, 'DUPLICATE_JSON_KEY')
            out[key] = value
        return out
    def invalid(_):
        raise Stop('NONFINITE_JSON_NUMBER')
    return json.loads(raw, object_pairs_hook=unique, parse_constant=invalid)

def stamp(s):
    return (s.st_dev, s.st_ino, s.st_mode, s.st_nlink, s.st_uid, s.st_gid,
            s.st_size, s.st_mtime_ns, s.st_ctime_ns)

def relative(name):
    need(isinstance(name, str) and name and not name.startswith('/') and
         '\\' not in name and all(p not in ('', '.', '..') for p in name.split('/')) and
         len(name.encode('utf-8', 'surrogatepass')) <= 2048 and
         not any(ord(c) < 32 or ord(c) == 127 or 0xD800 <= ord(c) <= 0xDFFF for c in name),
         'UNSUPPORTED_RELATIVE_PATH')
    return name

def js_key(name):
    return relative(name).encode('utf-16-be')

def sensitive(name):
    # Filename guard, not a detector for secrets embedded in source or binaries.
    return any(p.startswith('.env') or p in ('.git', '.ssh', '.aws', '.pgpass',
        'credentials.json', 'secrets.json', 'id_rsa', 'id_ed25519') or
        p.endswith(('.pem', '.key', '.p12', '.pfx', '.sqlite', '.sqlite3', '.dump', '.log'))
        for p in name.lower().split('/'))

def dirfd(path):
    path = Path(path)
    need(path.is_absolute() and '..' not in path.parts, 'UNSAFE_DIRECTORY')
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in path.parts[1:]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        return fd
    except BaseException:
        os.close(fd)
        raise

def read(path, limit=MAX_FILE):
    path = Path(path)
    parent = dirfd(path.parent)
    try:
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, 'rb') as f:
            before = os.fstat(f.fileno())
            need(stat.S_ISREG(before.st_mode) and before.st_size <= limit, 'FILE_TYPE_OR_SIZE')
            raw = f.read(limit + 1)
            need(len(raw) == before.st_size and len(raw) <= limit and
                 stamp(before) == stamp(os.fstat(f.fileno())) ==
                 stamp(os.stat(path.name, dir_fd=parent, follow_symlinks=False)),
                 'FILE_CHANGED_DURING_READ')
            return raw, stamp(before)
    finally:
        os.close(parent)

def inventory(root, scopes=None):
    """Return complete bounded metadata before opening any file contents."""
    files, directories = {}, {}
    seen = 0
    def walk(fd, prefix, depth):
        nonlocal seen
        need(depth <= MAX_DEPTH, 'DIRECTORY_DEPTH_LIMIT')
        before = stamp(os.fstat(fd))
        directories[prefix] = before
        names = os.listdir(fd)
        seen += len(names)
        need(seen <= MAX_ENTRIES, 'INVENTORY_ENTRY_LIMIT')
        for leaf in sorted(names, key=js_key):
            name = relative(prefix + '/' + leaf if prefix else leaf)
            inspect_child(fd, leaf, name, depth)
        need(before == stamp(os.fstat(fd)), 'DIRECTORY_CHANGED_DURING_LISTING')
    def inspect_child(fd, leaf, name, depth):
        need(not sensitive(name), 'SENSITIVE_FILENAME_REFUSED')
        info = os.stat(leaf, dir_fd=fd, follow_symlinks=False)
        if stat.S_ISDIR(info.st_mode):
            child = os.open(leaf, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            try:
                need(stamp(info) == stamp(os.fstat(child)), 'DIRECTORY_CHANGED')
                walk(child, name, depth + 1)
            finally:
                os.close(child)
        else:
            need(stat.S_ISREG(info.st_mode), 'SYMLINK_OR_SPECIAL_FILE_REFUSED')
            need(info.st_size <= MAX_FILE, 'FILE_SIZE_LIMIT')
            files[name] = stamp(info)
            need(len(files) <= MAX_ENTRIES, 'FILE_COUNT_LIMIT')
    top = dirfd(root)
    try:
        if scopes is None:
            walk(top, '', 0)
        else:
            before = stamp(os.fstat(top))
            directories[''] = before
            for name in scopes:
                relative(name)
                need('/' not in name, 'BAD_TOP_LEVEL_SCOPE')
                if name in ('server', 'shared'):
                    need(stat.S_ISDIR(os.stat(name, dir_fd=top, follow_symlinks=False).st_mode),
                         'SOURCE_DIRECTORY_REQUIRED')
                else:
                    need(stat.S_ISREG(os.stat(name, dir_fd=top, follow_symlinks=False).st_mode),
                         'SOURCE_CONTROL_NOT_REGULAR')
                inspect_child(top, name, name, 0)
            need(before == stamp(os.fstat(top)), 'ROOT_CHANGED_DURING_LISTING')
    finally:
        os.close(top)
    need(sum(s[6] for s in files.values()) <= MAX_TOTAL, 'TOTAL_BYTE_LIMIT')
    return {'files': files, 'directories': directories}

def capture(root, count, scopes=None):
    before = inventory(root, scopes)
    need(len(before['files']) == count, 'DECLARED_FILE_COUNT_MISMATCH')
    digest = hashlib.sha256()
    rows = []
    for name in sorted(before['files'], key=js_key):
        raw, metadata = read(root / name)
        need(metadata == before['files'][name], 'FILE_CHANGED_SINCE_INVENTORY')
        digest.update(name.encode('utf-8'))
        digest.update(b'\0')
        digest.update(raw)
        digest.update(b'\0')
        rows.append({'path': name, 'type': 'regular', 'bytes': len(raw),
                     'sha256': sha(raw), 'mode_octal': oct(stat.S_IMODE(metadata[2]))})
    need(inventory(root, scopes) == before, 'TREE_CHANGED_DURING_CAPTURE')
    return {'files': rows, 'raw_stream_sha256': digest.hexdigest(), 'metadata': before}

def verify_manifest(raw, root, count, digest):
    manifest = parse(raw)
    need(isinstance(manifest, dict) and manifest.get('root') == str(root) and
         manifest.get('file_count') == count and manifest.get('raw_stream_sha256') == digest,
         'ARCHIVED_SOURCE_MANIFEST_DISAGREES')
    rows = manifest.get('files')
    need(isinstance(rows, list) and len(rows) == count, 'SOURCE_ROW_COUNT')
    names = []
    for row in rows:
        need(isinstance(row, dict) and set(row) == {'path','type','bytes','sha256','mode_octal'},
             'SOURCE_ROW_SHAPE')
        name = relative(row['path'])
        need(name in ('package.json', 'package-lock.json') or name.startswith(('server/', 'shared/')),
             'SOURCE_PATH_OUTSIDE_DECLARED_SCOPE')
        need(row['type'] == 'regular' and type(row['bytes']) is int and 0 <= row['bytes'] <= MAX_FILE and
             re.fullmatch('[a-f0-9]{64}', str(row['sha256'])) is not None and
             re.fullmatch('0o[0-7]{1,4}', str(row['mode_octal'])) is not None, 'SOURCE_ROW_VALUES')
        names.append(name)
    need(names == sorted(names, key=js_key) and len(set(names)) == count, 'SOURCE_PATH_ORDER_OR_DUPLICATE')
    return rows

def put(directory, name, raw):
    need(re.fullmatch('[a-zA-Z0-9_.-]+', name) is not None, 'BAD_EVIDENCE_FILENAME')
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
    need(read(directory / name)[0] == raw, 'EVIDENCE_READBACK_FAILED')

def save_observation(parent, folder_name, payloads, result):
    """Reuse identical output; refuse partial/conflicting output; no overwrite."""
    fd = dirfd(parent)
    created = False
    try:
        info = os.fstat(fd)
        need(info.st_uid == os.geteuid() and not info.st_mode & 0o022, 'EVIDENCE_PARENT_NOT_OWNED_OR_SAFE')
        try:
            os.mkdir(folder_name, 0o700, dir_fd=fd)
            os.fsync(fd)
            created = True
        except FileExistsError:
            pass
    finally:
        os.close(fd)
    directory = parent / folder_name
    result['output_directory'] = str(directory)
    fd = dirfd(directory)
    try:
        info = os.fstat(fd)
        need(info.st_uid == os.geteuid() and not info.st_mode & 0o077, 'EVIDENCE_DIRECTORY_NOT_PRIVATE')
        entries = set(os.listdir(fd))
    finally:
        os.close(fd)
    if not created:
        need(entries == set(payloads), 'EXISTING_PARTIAL_OR_DIFFERENT_OBSERVATION_KEEP_IT')
        need(all(read(directory / n)[0] == v for n,v in payloads.items()), 'EXISTING_OBSERVATION_DIFFERS_KEEP_IT')
    else:
        for name, raw in payloads.items():
            put(directory, name, raw)
            result['evidence_files_written'].append(name)
    need(all(read(directory / n)[0] == v for n,v in payloads.items()), 'SAVED_OBSERVATION_CHANGED')
    return not created

def observe(candidate, archive, parent, delivery, result, *, source_count=SOURCE_COUNT,
            package_count=PACKAGE_COUNT, source_sha=SOURCE_SHA, package_sha=PACKAGE_SHA,
            source_manifest_sha=SOURCE_MANIFEST_SHA, report_pins=REPORT_PINS,
            output_name=OUTPUT_NAME):
    watched = {}
    def watch(path, pin=None, size=None):
        data, metadata = read(path, 2*1024*1024)
        need((pin is None or sha(data) == pin) and (size is None or len(data) == size),
             'PINNED_EVIDENCE_CHANGED')
        watched[path] = (data, metadata)
        return data
    result['phase'] = 'VERIFY_ARCHIVED_SOURCE_AND_REPORT_IDENTITIES'
    source_raw = watch(archive / 'source-current.manifest.json', source_manifest_sha)
    expected_rows = verify_manifest(source_raw, candidate, source_count, source_sha)
    for name,(pin,size) in report_pins.items():
        watch(candidate / name, pin, size)
    # A named location to TEST, not an interpretation or recovered historical root.
    package_root = candidate / 'dist'
    result['package_location_tested'] = str(package_root)
    result['phase'] = 'OBSERVE_CURRENT_SOURCE'
    before_source = capture(candidate, source_count, SOURCE_SCOPES)
    need(before_source['raw_stream_sha256'] == source_sha and before_source['files'] == expected_rows,
         'CURRENT_SOURCE_DIFFERS_FROM_ARCHIVED_CAPTURE')
    result['phase'] = 'TEST_EXPLICIT_PACKAGE_LOCATION'
    try:
        listing = inventory(package_root)
    except FileNotFoundError:
        raise Stop('PROPOSED_PACKAGE_LOCATION_NOT_FOUND_NO_OTHER_ROOT_SEARCHED')
    result['observed_package_file_count'] = len(listing['files'])
    need(len(listing['files']) == package_count, 'PROPOSED_PACKAGE_FILE_COUNT_MISMATCH')
    need('server.mjs' in listing['files'], 'SERVER_ENTRYPOINT_NOT_PRESENT_IN_PROPOSED_PACKAGE')
    package = capture(package_root, package_count)
    need(package['metadata'] == listing, 'PACKAGE_CHANGED_SINCE_FIRST_INVENTORY')
    result['observed_package_raw_stream_sha256'] = package['raw_stream_sha256']
    need(package['raw_stream_sha256'] == package_sha,
         'PROPOSED_PACKAGE_FINGERPRINT_MISMATCH_NO_ALTERNATIVE_METHOD_TRIED')
    result['phase'] = 'REPEAT_STABILITY_CHECKS'
    after_source = capture(candidate, source_count, SOURCE_SCOPES)
    after_package = capture(package_root, package_count)
    need(after_source == before_source and after_package == package, 'SOURCE_OR_PACKAGE_CHANGED_BETWEEN_READS')
    for path, expected in watched.items():
        need(read(path, 2*1024*1024) == expected, 'PINNED_EVIDENCE_CHANGED_DURING_OBSERVATION')
    server = next(row for row in package['files'] if row['path'] == 'server.mjs')
    package_manifest = {
        'schema':'mmhb-g2-current-package-inventory/v1', 'root':str(package_root),
        'file_count':package_count, 'raw_stream_sha256':package_sha, 'files':package['files'],
        'claim':'CURRENT_INVENTORY_MATCHES_RECONCILIATION_NOT_HISTORICAL_PROVENANCE',
    }
    method = {
        'schema':'mmhb-g2-current-package-observation-method/v1', 'tool':VERSION,
        'generator_sha256':sha(delivery), 'source_manifest_sha256':source_manifest_sha,
        'root_selection':'ONE_EXPLICIT_HYPOTHESIS_CANDIDATE_DIST;NO_ALTERNATES_SEARCHED',
        'root_acceptance':'COMPLETE_CURRENT_REGULAR_FILE_SET_COUNT_AND_RAW_STREAM_DIGEST_MATCH',
        'algorithm':'SHA256(concat(UTF8(relative_path),NUL,raw_file_bytes,NUL) for each sorted file)',
        'ordering':'JavaScript-default UTF-16-code-unit ordering; valid Unicode only',
        'path_base':'package root; no dist/ prefix in package member names',
        'text_normalization':False, 'metadata_in_raw_stream_digest':False,
        'modes':'recorded separately in manifest; not part of raw stream digest',
        'exclusions':'NONE inside package; refused links/special/sensitive filenames are stops, not exclusions',
        'manifest_bytes':'ASCII compact sorted-key JSON with ensure_ascii=true and final LF',
        'historical_source_fingerprint_unresolved':HISTORICAL_SOURCE_SHA,
        'historical_package_fingerprint_unresolved':HISTORICAL_PACKAGE_SHA,
        'reported_g2_file_paths':{n:{'sha256':p,'bytes':b} for n,(p,b) in report_pins.items()},
        'raw_content_output':False, 'access_time_may_change':True,
        'limits':{'per_file_bytes':MAX_FILE,'total_bytes_per_tree':MAX_TOTAL,
                  'entries':MAX_ENTRIES,'depth':MAX_DEPTH},
        'does_not_prove':['historical package root','which source built this package',
            'complete runtime resource closure','application acceptance','production identity'],
    }
    payloads = {
        'source-current.manifest.json':source_raw,
        'package-current.manifest.json':encode(package_manifest),
        'package-capture-generator.py':delivery,
        'method.json':encode(method),
    }
    receipt = {
        'command_id':VERSION, 'status':'CURRENT_PACKAGE_CAPTURED_NOT_G2_ACCEPTANCE',
        'source_root':str(candidate), 'source_file_count':source_count,
        'source_raw_stream_sha256':source_sha, 'package_root_observed':str(package_root),
        'package_file_count':package_count, 'package_raw_stream_sha256':package_sha,
        'server_file_sha256_observed_now':server['sha256'],
        'artifact_sha256':{n:sha(v) for n,v in payloads.items()},
        'current_package_matches_reported_fingerprint':True,
        'two_observations_agree':True, 'historical_provenance':'UNRESOLVED',
        'historical_package_root_established':False, 'source_to_build_link_verified':False,
        'runtime_resource_closure_verified':False, 'main_head_reverified':False,
        'watched_source_manifest_and_reports_unchanged':True,
        'other_archive_files_rechecked':False, 'application_source_writes':0,
        'application_tests_run':0, 'builds_run':0, 'database_actions':0,
        'network_operations_requested':0, 'agent_requests':0, 'deployments':0,
        'G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
        'next_action':'REVIEW_CURRENT_MANIFESTS_AND_SUCCESSOR_QUALIFICATION_PLAN;NO_BUILD_OR_TEST_AUTHORIZED',
        'limitation':'Current filesystem observation only; no timestamp attestation or signed provenance',
    }
    payloads['result.json'] = encode(receipt)
    # Output is outside the source/package scopes and is never included in hashes.
    need(not parent.is_relative_to(candidate), 'OUTPUT_PARENT_INSIDE_CANDIDATE')
    result['phase'] = 'SAVE_PRIVATE_CURRENT_OBSERVATION'
    reused = save_observation(parent, output_name, payloads, result)
    need(inventory(candidate,SOURCE_SCOPES) == before_source['metadata'] and
         inventory(package_root) == package['metadata'], 'INPUT_METADATA_CHANGED_BEFORE_FINAL_RESULT')
    for path, expected in watched.items():
        need(read(path, 2*1024*1024) == expected, 'EVIDENCE_CHANGED_BEFORE_FINAL_RESULT')
    result.update(receipt, observation_reused=reused, phase='COMPLETE')
    return result

def main():
    result = {'command_id':VERSION,'status':'STOPPED','G2_STATUS':'OPEN','RELEASE_DECISION':'NO_GO',
              'evidence_files_written':[],'application_source_writes':0,'application_tests_run':0,
              'builds_run':0,'database_actions':0,'network_operations_requested':0,
              'agent_requests':0,'deployments':0,'historical_provenance':'UNRESOLVED',
              'historical_package_root_established':False,'source_to_build_link_verified':False,
              'main_head_reverified':False,'runtime_resource_closure_verified':False}
    def deadline(*_):
        raise Stop('OBSERVATION_TIME_LIMIT')
    signal.signal(signal.SIGALRM, deadline)
    signal.alarm(120)
    os.umask(0o077)
    try:
        need(sys.platform.startswith('linux') and Path.cwd() == ROOT,
             'RUN_IN_EXISTING_MMHB_REPLIT_SHELL')
        delivery = globals().get('__verified_delivery_bytes__')
        need(isinstance(delivery,bytes) and sha(delivery) == globals().get('__verified_delivery_sha256__'),
             'USE_VERIFIED_DELIVERY_LAUNCHER')
        observe(CANDIDATE,ARCHIVE,PARENT,delivery,result)
        code = 0
    except BaseException as error:
        result.update(status='STOPPED', reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      next_action='RETURN_RESULT;PRESERVE_ALL_EVIDENCE;DO_NOT_CHANGE_PINS_ROOTS_OR_EXCLUSIONS')
        code = 2
    finally:
        signal.alarm(0)
    print('RESULT='+json.dumps(result,sort_keys=True,separators=(',',':')))
    return code

if __name__ == '__main__':
    raise SystemExit(main())
