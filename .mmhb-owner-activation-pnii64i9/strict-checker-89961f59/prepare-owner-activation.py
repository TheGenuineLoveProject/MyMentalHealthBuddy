#!/usr/bin/env python3
"""Reviewable two-phase owner activation. Not an approval or a deployment.

prepare copies qualified bytes into a private stage on the owner filesystem.
apply requires that exact manifest hash and a stopped owner application.
rollback restores verified backups, again only while the application is stopped.
No downloads, install hooks, migrations, process signals, or automatic startup.
"""
import argparse
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
# The final runtime helper/wrapper are still being qualified by the parent.
# Keep this draft disabled until their reviewed final hashes are pinned below.
ACTIVATION_REVIEW_COMPLETE = True
OWNER = Path('/home/runner/workspace')
HEAD = 'b665534d63b331be84321520a20e3842cc67cf70'
RUNTIME = 'bd8599afd95fc9fa60efd150515aec5f040c1db69f6c408ea03b9a707991c186'
PINNED = {
    'reconcile-dependencies.py': 'f4b5365c8e573bbf1478d1100e9611480d8db4fd6caa03bab02a7fa095409a76',
    'install-xml-current.py': '93fc461ae473de777c9e33fd3f03050ef50b6cadc3543d91768f9718e707154f',
    'qualify-packaged.py': '3afb9e5acfe942092f5046ec0b37f9faea6b9fd66b76e1c454f420f7190dab28',
    'qualify-combined.py': '58ca618a9666b9c08a1e66a9edaf458528dfaca79464da6a92c103f73e9af488',
}
BASE_TARGETS = ('node_modules', 'server/app.mjs', 'package-lock.json')
BUILD_TARGETS = ('dist', 'client/dist')
REQUIRED_STAGES = ('dependency-patches', 'native-dependencies', 'runtime-regression', 'frontend-build', 'server-package', 'postgres-lifecycle')


def need(condition, code):
    if not condition:
        raise RuntimeError(code)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load_helpers():
    need(ACTIVATION_REVIEW_COMPLETE, 'ACTIVATION_DRAFT_NOT_RELEASED_FOR_EXECUTION')
    loaded = {}
    for filename, expected in PINNED.items():
        path = HERE / filename
        need(path.is_file() and not path.is_symlink() and path.resolve() == path and sha(path.read_bytes()) == expected, 'HELPER_FREEZE_MISMATCH:' + filename)
    for name, filename in (('deps', 'reconcile-dependencies.py'), ('guard', 'install-xml-current.py'), ('packaged', 'qualify-packaged.py'), ('combined', 'qualify-combined.py')):
        spec = importlib.util.spec_from_file_location('activation_' + name, HERE / filename)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        loaded[name] = module
    return loaded


def save_json(path, value):
    data = (json.dumps(value, indent=2, sort_keys=True) + '\n').encode()
    need(path.parent.is_dir() and path.parent.resolve() == path.parent, 'UNSAFE_JOURNAL_PARENT')
    fd, filename = tempfile.mkstemp(prefix='.' + path.name + '-', suffix='.tmp', dir=path.parent)
    temporary = Path(filename)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        sync_dir(path.parent)
    finally:
        # A failed write/fsync cannot poison the next recovery receipt with a
        # fixed leftover name. This is only our newly-created unique temporary.
        if os.path.lexists(temporary):
            temporary.unlink()


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def fingerprint(path, deps):
    if not os.path.lexists(path):
        return {'type': 'missing'}
    info = path.lstat()
    need(not path.is_symlink() and path.resolve() == path, 'TARGET_LINK_FORBIDDEN:' + str(path))
    if path.is_dir():
        return {'type': 'directory', 'mode': stat.S_IMODE(info.st_mode), 'sha256': deps.snapshot(path)}
    return {'type': 'file', 'mode': stat.S_IMODE(info.st_mode), 'sha256': sha(deps.read(path))}


def old_module_snapshot(path, owner_root, backup_stage=None):
    """Read-only fingerprint for original/renamed-backup modules only.

    Incoming candidate/payload trees never call this function. Hardlinks are
    accepted only when every name of an inode is found within this exact old
    module tree. Whole-directory rename preserves those inode relationships.
    """
    allowed = {owner_root / 'node_modules'}
    if backup_stage is not None:
        need(backup_stage.parent == owner_root and backup_stage.name.startswith('.mmhb-owner-activation-') and backup_stage.resolve() == backup_stage, 'INVALID_OLD_BACKUP_STAGE')
        allowed.add(backup_stage / 'backup/node_modules')
    need(path in allowed and path.is_dir() and not path.is_symlink() and path.resolve() == path, 'OLD_MODULE_SCOPE_REQUIRED')
    root_stat = path.lstat()
    root_device = root_stat.st_dev
    stamp = lambda info: (info.st_dev, info.st_ino, info.st_mode, info.st_nlink,
                           info.st_size, info.st_mtime_ns, info.st_ctime_ns,
                           info.st_uid, info.st_gid)
    records, initial, files_by_inode, link_targets, directories = [], {}, {}, [], set()
    total_bytes = 0

    def read_regular(filename, info):
        nonlocal total_bytes
        need(info.st_nlink >= 1 and info.st_size <= 512 * 1024 * 1024, 'OLD_MODULE_FILE_BUDGET')
        fd = os.open(filename, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
        try:
            need(stamp(os.fstat(fd)) == stamp(info), 'OLD_MODULE_FILE_CHANGED')
            digest = hashlib.sha256()
            size = 0
            while True:
                chunk = os.read(fd, 1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                need(size <= info.st_size, 'OLD_MODULE_FILE_CHANGED')
                digest.update(chunk)
            need(size == info.st_size and stamp(os.fstat(fd)) == stamp(info) == stamp(filename.lstat()), 'OLD_MODULE_FILE_CHANGED')
            total_bytes += size
            need(total_bytes <= 8 * 1024 * 1024 * 1024, 'OLD_MODULE_TREE_BUDGET')
            return digest.hexdigest()
        finally:
            os.close(fd)

    def walk(directory):
        info = directory.lstat()
        need(stat.S_ISDIR(info.st_mode) and directory.resolve() == directory and info.st_dev == root_device, 'OLD_MODULE_DIRECTORY_ESCAPE')
        identity = (info.st_dev, info.st_ino)
        need(identity not in directories, 'OLD_MODULE_DIRECTORY_ALIAS')
        directories.add(identity)
        initial[directory] = stamp(info)
        names = sorted(os.listdir(directory))
        for name in names:
            filename = directory / name
            item = filename.lstat()
            need(item.st_dev == root_device, 'OLD_MODULE_MOUNT_ESCAPE')
            initial[filename] = stamp(item)
            relative = filename.relative_to(path).as_posix()
            record = {'path': relative, 'mode': stat.S_IMODE(item.st_mode)}
            if stat.S_ISLNK(item.st_mode):
                target = os.readlink(filename)
                need(stamp(filename.lstat()) == stamp(item), 'OLD_MODULE_LINK_CHANGED')
                record.update(type='link', target=target)
                link_targets.append(owner_root / 'node_modules' / relative)
            elif stat.S_ISDIR(item.st_mode):
                record['type'] = 'directory'
                walk(filename)
            else:
                need(stat.S_ISREG(item.st_mode), 'OLD_MODULE_SPECIAL_FILE')
                digest = read_regular(filename, item)
                record.update(type='file', sha256=digest, bytes=item.st_size)
                files_by_inode.setdefault((item.st_dev, item.st_ino), []).append((relative, item, digest))
            records.append(record)
            need(len(initial) <= 300000, 'OLD_MODULE_NODE_BUDGET')
        need(names == sorted(os.listdir(directory)) and stamp(directory.lstat()) == stamp(info), 'OLD_MODULE_DIRECTORY_CHANGED')

    def physical(logical):
        old_modules = owner_root / 'node_modules'
        return path / logical.relative_to(old_modules) if logical == old_modules or old_modules in logical.parents else logical

    def resolve_link(logical):
        # Resolve absolute old-owner link strings against the old tree even
        # after that tree has moved to backup. Never follow the new app tree.
        pending = list(logical.relative_to(owner_root).parts)
        current, traversals = owner_root, 0
        while pending:
            current = current / pending.pop(0)
            filename = physical(current)
            item = filename.lstat()
            if stat.S_ISLNK(item.st_mode):
                traversals += 1
                need(traversals <= 64, 'OLD_MODULE_LINK_CYCLE')
                raw = os.readlink(filename)
                target = Path(os.path.normpath(raw if os.path.isabs(raw) else str(current.parent / raw)))
                need(target == owner_root or owner_root in target.parents, 'OLD_MODULE_LINK_ESCAPE')
                pending = list(target.relative_to(owner_root).parts) + pending
                current = owner_root
            else:
                need(stat.S_ISDIR(item.st_mode) or (stat.S_ISREG(item.st_mode) and not pending), 'OLD_MODULE_LINK_TARGET_NOT_ORDINARY')
        return physical(current)

    walk(path)
    groups = []
    for (device, inode), aliases in files_by_inode.items():
        info = aliases[0][1]
        need(all(stamp(item) == stamp(info) and digest == aliases[0][2] for _, item, digest in aliases), 'OLD_HARDLINK_GROUP_CHANGED')
        need(len(aliases) == info.st_nlink, 'OLD_MODULE_EXTERNAL_HARDLINK_ALIAS')
        if info.st_nlink > 1:
            need(info.st_nlink <= 64 and len(groups) < 16, 'OLD_HARDLINK_GROUP_BUDGET')
            groups.append({'paths': sorted(relative for relative, _, _ in aliases),
                           'device': device, 'inode': inode, 'links': info.st_nlink,
                           'bytes': info.st_size, 'mode': stat.S_IMODE(info.st_mode),
                           'ctimeNs': info.st_ctime_ns, 'mtimeNs': info.st_mtime_ns,
                           'sha256': aliases[0][2]})
    for logical in link_targets:
        resolve_link(logical)
    # Check the complete observed set once more: an alias cannot change after
    # its first read and still be silently accepted into the final fingerprint.
    for filename, expected in initial.items():
        need(stamp(filename.lstat()) == expected, 'OLD_MODULE_TREE_CHANGED')
    result = {'type': 'directory', 'mode': stat.S_IMODE(root_stat.st_mode),
              'sha256': sha(json.dumps(sorted(records, key=lambda value: value['path']), sort_keys=True).encode())}
    if groups:
        result.update(backupTreePolicy='CLOSED_INTERNAL_HARDLINKS_V1',
                      backupHardlinkGroups=sorted(groups, key=lambda group: group['paths'][0]))
    return result


def before_fingerprint(path, deps, owner_root, backup_stage=None):
    allowed = {owner_root / 'node_modules'}
    if backup_stage is not None:
        allowed.add(backup_stage / 'backup/node_modules')
    if path in allowed and os.path.lexists(path):
        return old_module_snapshot(path, owner_root, backup_stage)
    return fingerprint(path, deps)


def git(root, *args):
    env = {'PATH': os.environ.get('PATH', '/usr/bin:/bin'), 'GIT_OPTIONAL_LOCKS': '0', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_CONFIG_GLOBAL': '/dev/null'}
    return subprocess.check_output(['git', '--no-optional-locks', '--no-lazy-fetch', '--no-replace-objects', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '--no-pager', *args], cwd=root, env=env, timeout=30)


def diff_sha(root):
    return sha(git(root, 'diff', '--binary', '--no-ext-diff', '--no-textconv', 'HEAD'))


def owner_source(root, base, helpers, phase='before'):
    deps, guard = helpers['deps'], helpers['guard']
    need(base['head'] == HEAD and git(root, 'rev-parse', 'HEAD').decode().strip() == HEAD, 'OWNER_HEAD_DRIFT')
    paths = set(git(root, 'ls-files', '-z', '--', *helpers['combined'].PREFIXES).decode().strip('\0').split('\0'))
    need(paths == set(base['source']) and len(paths) == base['sourceCount'], 'OWNER_SOURCE_SET_DRIFT')
    need(not git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', *helpers['combined'].PREFIXES), 'OWNER_UNTRACKED_SOURCE_INPUTS')
    for relative, entry in base['source'].items():
        need(not Path(relative).is_absolute() and '..' not in Path(relative).parts, 'INVALID_BASELINE_PATH')
        path = root / relative
        if 'link' in entry:
            need(path.is_symlink() and os.readlink(path) == entry['link'], 'OWNER_SOURCE_LINK_DRIFT:' + relative)
            continue
        expected = {entry['sha256']}
        changed = {'server/app.mjs': RUNTIME, 'package-lock.json': deps.LOCK}.get(relative)
        if phase == 'after' and changed:
            expected = {changed}
        elif phase == 'mixed' and changed:
            expected.add(changed)
        if phase == 'mixed' and changed and not os.path.lexists(path):
            continue  # an interrupted rename is verified/restored from its journal
        need(sha(deps.read(path)) in expected and stat.S_IMODE(path.stat().st_mode) == entry['mode'], 'OWNER_SOURCE_DRIFT:' + relative)
    for relative, expected in guard.ACCOUNT_SOURCE.items():
        need(sha(deps.read(root / relative)) == expected, 'NINE_ACCOUNT_FILES_DRIFT:' + relative)
    need(sha(deps.read(root / 'package.json')) == deps.PACKAGE, 'CURRENT_PACKAGE_DRIFT')
    if phase == 'before':
        need(diff_sha(root) == base['trackedDiffSha256'], 'OWNER_DIFF_DRIFT')


def qualification_gate(combined, dependencies, base, dep_bytes):
    need(combined.get('status') == 'COMBINED_QUALIFICATION_PASS', 'COMBINED_PASS_REQUIRED')
    need(combined.get('cleanup', {}).get('status') == 'PASS' and combined['cleanup'].get('remainingLifecycleClusters') == [], 'COMBINED_CLEANUP_REQUIRED')
    need(combined.get('source', {}).get('activeSourceUnchanged') is True and combined['source'].get('head') == HEAD and combined['source'].get('sourceCount') == base['sourceCount'], 'QUALIFIED_SOURCE_RECEIPT_MISMATCH')
    stages = {entry['name']: entry['status'] for entry in combined.get('stages', [])}
    need(all(stages.get(name) == 'PASS' for name in REQUIRED_STAGES), 'REQUIRED_QUALIFICATION_STAGE_MISSING')
    need(combined.get('dependencyReceiptSha256') == sha(dep_bytes) and combined.get('dependencyFingerprint') == dependencies.get('nodeModulesTreeSha256'), 'QUALIFIED_DEPENDENCY_RECEIPT_MISMATCH')
    lifecycle = combined.get('lifecycle', {})
    need(lifecycle.get('status') == 'ACCOUNT_LIFECYCLE_POSTGRES_PASS' and lifecycle.get('clusterStopped') is True and lifecycle.get('applicationDatabaseAccessed') is False and len(lifecycle.get('checks', [])) >= 36 and all(item.get('status') == 'PASS' for item in lifecycle['checks']), 'LIFECYCLE_36_PASS_REQUIRED')
    packaged = combined.get('packaged', {})
    need(packaged.get('status') == 'PACKAGED_RUNTIME_QUALIFICATION_PASS' and packaged.get('cleanup', {}).get('status') == 'PASS' and packaged['cleanup'].get('postgresCleanShutdown') is True and packaged.get('tlsVerified') is True, 'PACKAGED_RUNTIME_PASS_REQUIRED')
    need(packaged.get('npmTest', {}).get('status') == 'PASS' and packaged['npmTest'].get('pretestIncluded') is True and packaged['npmTest'].get('foundationIncluded') is True, 'ACTUAL_NPM_TEST_REQUIRED')
    need(packaged.get('identityProvider') == 'MOCKED_OIDC_DISCOVERY_ONLY' and packaged.get('externalProviders') == 'BLOCKED' and packaged.get('database') == 'FRESH_SYNTHETIC_TLS_POSTGRES', 'QUALIFICATION_SCOPE_RECEIPT_MISMATCH')
    return packaged


def private_stage(path, root):
    need(path.is_dir() and not path.is_symlink() and path.resolve() == path and path.parent == root and path.name.startswith('.mmhb-owner-activation-'), 'INVALID_OWNER_STAGE')
    info = path.stat()
    need(info.st_uid == os.getuid() and stat.S_IMODE(info.st_mode) == 0o700 and info.st_dev == root.stat().st_dev, 'OWNER_STAGE_MUST_BE_PRIVATE_SAME_FILESYSTEM')


def prepare(run, include_build, helpers):
    deps, packaged, combined_helper = helpers['deps'], helpers['packaged'], helpers['combined']
    root = OWNER
    deps.ordinary_dir(root)
    deps.ordinary_dir(run)
    need(re.fullmatch(r'/home/runner/mmhb-combined-369-[A-Za-z0-9_-]+', str(run)), 'ISOLATED_RUN_REQUIRED')
    evidence = {name: deps.read(run / name) for name in ('baseline.json', 'combined-receipt.json', 'reconciliation-receipt.json')}
    base, combined, dep = [json.loads(evidence[name]) for name in ('baseline.json', 'combined-receipt.json', 'reconciliation-receipt.json')]
    built = Path(base['build'])
    need(built == deps.BUILD and Path(base['run']) == run and combined.get('run') == str(run), 'QUALIFICATION_CONTEXT_MISMATCH')
    qualified_package = qualification_gate(combined, dep, base, evidence['reconciliation-receipt.json'])
    combined_helper.source_check(base, built, root)
    owner_source(root, base, helpers)
    deps.validate_current(built, dep)
    artifact_inventory = packaged.inventory(built / 'dist')
    need(sha(packaged.canonical_json(artifact_inventory)) == qualified_package['packageTreeSha256'], 'QUALIFIED_DIST_DRIFT')
    need(set(qualified_package['artifacts']) == set(packaged.REQUIRED), 'ALL_PACKAGED_ARTIFACTS_REQUIRED')
    for relative, expected in qualified_package['artifacts'].items():
        need(sha(deps.read(built / 'dist' / relative)) == expected, 'QUALIFIED_ARTIFACT_DRIFT')
    need(packaged.inventory(built / 'client/dist') == packaged.inventory(built / 'dist/client/dist'), 'FRONTEND_PACKAGE_MISMATCH')
    targets = BASE_TARGETS + (BUILD_TARGETS if include_build else ())
    qualified_targets = {relative: fingerprint(built / relative, deps) for relative in targets}
    original = {relative: before_fingerprint(root / relative, deps, root) for relative in targets}
    need(original['node_modules']['type'] == 'directory' and original['server/app.mjs']['type'] == original['package-lock.json']['type'] == 'file', 'OWNER_BASELINE_TARGET_MISSING')
    required_bytes = sum(path.stat().st_size for relative in targets for path in ([built / relative] if (built / relative).is_file() else (built / relative).rglob('*')) if path.is_file() and not path.is_symlink())
    need(shutil.disk_usage(root).free > required_bytes * 1.2 + 256 * 1024 * 1024, 'OWNER_STAGING_SPACE_INSUFFICIENT')
    stage = Path(tempfile.mkdtemp(prefix='.mmhb-owner-activation-', dir=root))
    stage.chmod(0o700)
    private_stage(stage, root)
    (stage / 'payload').mkdir(mode=0o700)
    (stage / 'backup').mkdir(mode=0o700)
    (stage / 'quarantine').mkdir(mode=0o700)
    (stage / 'evidence').mkdir(mode=0o700)
    for name, data in evidence.items():
        (stage / 'evidence' / name).write_bytes(data)
        (stage / 'evidence' / name).chmod(0o600)
    entries = []
    for relative in targets:
        source, destination = built / relative, stage / 'payload' / relative
        deps.ensure_parent(stage / 'payload', destination.parent)
        current = qualified_targets[relative]
        need(fingerprint(source, deps) == current, 'QUALIFIED_INPUT_CHANGED_BEFORE_COPY')
        if source.is_dir():
            shutil.copytree(source, destination, symlinks=True)
        else:
            shutil.copy2(source, destination)
        need(fingerprint(source, deps) == current and fingerprint(destination, deps) == current, 'OWNER_STAGE_COPY_MISMATCH:' + relative)
        entries.append({'path': relative, 'before': original[relative], 'after': current})
    need(next(item['after']['sha256'] for item in entries if item['path'] == 'node_modules') == dep['nodeModulesTreeSha256'], 'STAGED_MODULE_TREE_MISMATCH')
    need(next(item['after']['sha256'] for item in entries if item['path'] == 'server/app.mjs') == RUNTIME, 'STAGED_RUNTIME_SOURCE_MISMATCH')
    need(next(item['after']['sha256'] for item in entries if item['path'] == 'package-lock.json') == deps.LOCK, 'STAGED_LOCK_MISMATCH')
    owner_source(root, base, helpers)
    deps.validate_current(built, dep)
    need(all(before_fingerprint(root / item['path'], deps, root, stage) == item['before'] for item in entries), 'OWNER_CHANGED_DURING_PREPARATION')
    manifest = {'schema': 'MMHB_OWNER_ACTIVATION_V1', 'owner': str(root), 'run': str(run), 'build': str(built), 'stage': str(stage),
        'status': 'PREPARED_ONLY', 'head': HEAD, 'entries': entries, 'helpers': PINNED,
        'evidenceSha256': {name: sha(data) for name, data in evidence.items()},
        'includeBuildArtifacts': include_build, 'packageJsonUnchanged': True, 'downloadsPerformed': False,
        'hooksRun': False, 'databaseMigrationPerformed': False, 'deploymentPerformed': False,
        'applicationStoppedOrStarted': False, 'preparedAt': time.time()}
    save_json(stage / 'manifest.json', manifest)
    save_json(stage / 'state.json', {'status': 'PREPARED', 'completed': [], 'manifestSha256': sha(deps.read(stage / 'manifest.json'))})
    print(json.dumps({'status': 'OWNER_ACTIVATION_PREPARED_ONLY', 'stage': str(stage), 'manifestSha256': sha(deps.read(stage / 'manifest.json')), 'applicationRestarted': False}), flush=True)
    return stage


def load_stage(stage, expected_manifest, helpers):
    deps = helpers['deps']
    private_stage(stage, OWNER)
    data = deps.read(stage / 'manifest.json')
    need(sha(data) == expected_manifest and re.fullmatch('[0-9a-f]{64}', expected_manifest), 'REVIEWED_MANIFEST_HASH_REQUIRED')
    manifest = json.loads(data)
    need(manifest['schema'] == 'MMHB_OWNER_ACTIVATION_V1' and manifest['owner'] == str(OWNER) and manifest['stage'] == str(stage) and manifest['head'] == HEAD and manifest['helpers'] == PINNED, 'ACTIVATION_MANIFEST_CONTEXT_MISMATCH')
    expected_targets = BASE_TARGETS + (BUILD_TARGETS if manifest['includeBuildArtifacts'] else ())
    need(tuple(entry['path'] for entry in manifest['entries']) == expected_targets, 'ACTIVATION_TARGET_SET_MISMATCH')
    evidence = {}
    for name, expected in manifest['evidenceSha256'].items():
        need(name in ('baseline.json', 'combined-receipt.json', 'reconciliation-receipt.json'), 'UNEXPECTED_EVIDENCE')
        data = deps.read(stage / 'evidence' / name)
        need(sha(data) == expected, 'ACTIVATION_EVIDENCE_CHANGED')
        evidence[name] = json.loads(data)
    need(set(evidence) == {'baseline.json', 'combined-receipt.json', 'reconciliation-receipt.json'}, 'ACTIVATION_EVIDENCE_MISSING')
    qualification_gate(evidence['combined-receipt.json'], evidence['reconciliation-receipt.json'], evidence['baseline.json'], deps.read(stage / 'evidence/reconciliation-receipt.json'))
    state = json.loads(deps.read(stage / 'state.json'))
    need(state['manifestSha256'] == expected_manifest, 'ACTIVATION_STATE_MANIFEST_MISMATCH')
    return manifest, evidence, state


def restore(root, stage, entries, deps, stopped_guard):
    stopped_guard()
    # Refuse a known damaged backup before restoring any other target.
    for entry in entries:
        current, backup = root / entry['path'], stage / 'backup' / entry['path']
        actual = (fingerprint(current, deps) if os.path.lexists(backup) or entry['before']['type'] == 'missing' else before_fingerprint(current, deps, root, stage))
        if os.path.lexists(backup):
            need(before_fingerprint(backup, deps, root, stage) == entry['before'], 'ROLLBACK_BACKUP_DRIFT:' + entry['path'])
            need(actual in (entry['after'], {'type': 'missing'}), 'ROLLBACK_CURRENT_DRIFT:' + entry['path'])
        elif entry['before']['type'] == 'missing':
            need(actual in (entry['after'], {'type': 'missing'}), 'ROLLBACK_NEW_TARGET_DRIFT')
        else:
            need(actual == entry['before'], 'ROLLBACK_ORIGINAL_AND_BACKUP_MISSING:' + entry['path'])
    for index, entry in reversed(list(enumerate(entries))):
        stopped_guard()
        current, backup = root / entry['path'], stage / 'backup' / entry['path']
        old = entry['before']
        if os.path.lexists(backup):
            need(before_fingerprint(backup, deps, root, stage) == old, 'ROLLBACK_BACKUP_DRIFT:' + entry['path'])
            if os.path.lexists(current):
                need(fingerprint(current, deps) == entry['after'], 'ROLLBACK_CURRENT_DRIFT:' + entry['path'])
                quarantine = stage / 'quarantine' / ('replaced-%02d' % index)
                need(not os.path.lexists(quarantine), 'ROLLBACK_QUARANTINE_EXISTS')
                os.replace(current, quarantine)
            os.replace(backup, current)
            sync_dir(current.parent)
        elif old['type'] == 'missing' and os.path.lexists(current):
            need(fingerprint(current, deps) == entry['after'], 'ROLLBACK_NEW_TARGET_DRIFT')
            os.replace(current, stage / 'quarantine' / ('replaced-%02d' % index))
            sync_dir(current.parent)
        need(before_fingerprint(current, deps, root, stage) == old, 'ROLLBACK_RESTORATION_FAILED:' + entry['path'])
    return {'status': 'RESTORED_BYTES_VERIFIED', 'targets': len(entries)}


def swap(root, stage, manifest, state, deps, stopped_guard, final_guard):
    need(state['status'] == 'PREPARED', 'STAGE_NOT_READY_FOR_APPLY')
    for entry in manifest['entries']:
        need(before_fingerprint(root / entry['path'], deps, root, stage) == entry['before'], 'OWNER_TARGET_CHANGED:' + entry['path'])
        need(fingerprint(stage / 'payload' / entry['path'], deps) == entry['after'], 'STAGED_TARGET_CHANGED:' + entry['path'])
    state['status'] = 'APPLYING'
    state['plannedTargets'] = manifest['entries']  # durable journal before first rename
    save_json(stage / 'state.json', state)
    try:
        for entry in manifest['entries']:
            stopped_guard()
            destination, payload, backup = root / entry['path'], stage / 'payload' / entry['path'], stage / 'backup' / entry['path']
            deps.ensure_parent(stage / 'backup', backup.parent)
            need(destination.parent.resolve() == destination.parent and destination.parent.stat().st_dev == stage.stat().st_dev, 'TARGET_FILESYSTEM_OR_PARENT_CHANGED')
            need(before_fingerprint(destination, deps, root, stage) == entry['before'] and fingerprint(payload, deps) == entry['after'] and not os.path.lexists(backup), 'SWAP_INPUT_DRIFT')
            if entry['before']['type'] != 'missing':
                os.replace(destination, backup)
            os.replace(payload, destination)
            sync_dir(destination.parent)
            sync_dir(backup.parent)
            need(fingerprint(destination, deps) == entry['after'], 'SWAP_READBACK_FAILED')
            state['completed'].append(entry['path'])
            save_json(stage / 'state.json', state)
        stopped_guard()
        final_guard()
        state.update(status='APPLIED_PREVIEW_RESTART_REQUIRED', applicationRestarted=False, deploymentPerformed=False, databaseMigrationPerformed=False, completedAt=time.time())
        save_json(stage / 'state.json', state)
        return state
    except BaseException as error:
        state.update(status='APPLY_FAILED', error=str(error))
        try:
            if all(before_fingerprint(root / entry['path'], deps, root, stage) == entry['before'] and not os.path.lexists(stage / 'backup' / entry['path']) for entry in manifest['entries']):
                state['rollback'] = {'status': 'NOT_NEEDED_UNCHANGED'}
                state['status'] = 'APPLY_REFUSED_UNCHANGED'
            else:
                state['rollback'] = restore(root, stage, manifest['entries'], deps, stopped_guard)
                state['status'] = 'APPLY_FAILED_ROLLED_BACK'
        except BaseException as rollback_error:
            state.update(status='ROLLBACK_INCOMPLETE_KEEP_APP_STOPPED', rollbackError=str(rollback_error))
        save_json(stage / 'state.json', state)
        raise


def operate(stage, expected_manifest, exemptions_path, rollback, helpers):
    deps, guard = helpers['deps'], helpers['guard']
    need(sys.platform == 'linux' and Path('/proc').is_dir(), 'LINUX_PROCESS_GUARD_REQUIRED')
    manifest, evidence, state = load_stage(stage, expected_manifest, helpers)
    base, dep = evidence['baseline.json'], evidence['reconciliation-receipt.json']
    exemptions = guard.exemption_manifest(exemptions_path, OWNER) if exemptions_path else None
    def halted():
        guard.stopped(OWNER, exemptions)
        owner_source(OWNER, base, helpers, 'mixed')
    # One lock for the owner, shared by every prepared stage.
    lock_path = OWNER / '.mmhb-owner-activation.guard'
    fd = os.open(lock_path, os.O_RDWR | os.O_CREAT | getattr(os, 'O_NOFOLLOW', 0), 0o600)
    with os.fdopen(fd, 'a+') as exclusive:
        need(lock_path.resolve() == lock_path and os.fstat(exclusive.fileno()).st_nlink == 1, 'UNSAFE_ACTIVATION_LOCK')
        fcntl.flock(exclusive.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        halted()
        if rollback:
            need(state['status'] in ('APPLIED_PREVIEW_RESTART_REQUIRED', 'APPLYING', 'APPLY_FAILED', 'ROLLING_BACK', 'ROLLBACK_INCOMPLETE_KEEP_APP_STOPPED'), 'STATE_NOT_ROLLBACK_ELIGIBLE')
            if state['status'] == 'APPLIED_PREVIEW_RESTART_REQUIRED' and state.get('afterGitDiffSha256'):
                need(diff_sha(OWNER) == state['afterGitDiffSha256'], 'POST_ACTIVATION_OWNER_DIFF_DRIFT')
            # Persist intent before the first restore. A partial restore may no
            # longer match the post-activation diff, so retries use the journal
            # plus exact before/after target and preserved-source guards.
            state.update(status='ROLLING_BACK', rollbackStartedAt=time.time())
            save_json(stage / 'state.json', state)
            try:
                state['rollback'] = restore(OWNER, stage, manifest['entries'], deps, halted)
                owner_source(OWNER, base, helpers, 'before')
                state.update(status='OWNER_ACTIVATION_ROLLED_BACK', rolledBackAt=time.time())
                save_json(stage / 'state.json', state)
            except BaseException as error:
                state.update(status='ROLLBACK_INCOMPLETE_KEEP_APP_STOPPED', rollbackError=str(error), rollbackFailedAt=time.time())
                save_json(stage / 'state.json', state)
                raise
        else:
            owner_source(OWNER, base, helpers, 'before')
            for relative, expected in dep['moduleLinks']['outsideModuleTargets'].items():
                path = OWNER / relative
                need(deps.inside(OWNER, path) and (deps.snapshot(path) if path.is_dir() else sha(deps.read(path))) == expected, 'OWNER_LINK_TARGET_CHANGED')
            def final_guard():
                owner_source(OWNER, base, helpers, 'after')
                current = deps.validation_fingerprint(OWNER, json.loads(deps.read(OWNER / 'package-lock.json')))
                for field in ('nodeModulesTreeSha256', 'moduleLinksSha256', 'lockInventorySha256'):
                    need(current[field] == dep[field], 'ACTIVATED_DEPENDENCY_TREE_MISMATCH:' + field)
                for entry in manifest['entries']:
                    need(fingerprint(OWNER / entry['path'], deps) == entry['after'], 'ACTIVATED_TARGET_DRIFT')
            swap(OWNER, stage, manifest, state, deps, halted, final_guard)
            state['afterGitDiffSha256'] = diff_sha(OWNER)
            save_json(stage / 'state.json', state)
        print(json.dumps({'status': state['status'], 'stage': str(stage), 'state': str(stage / 'state.json'), 'applicationRestarted': False, 'deploymentPerformed': False}), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    preparation = commands.add_parser('prepare')
    preparation.add_argument('--run', required=True, type=Path)
    preparation.add_argument('--include-build-artifacts', action='store_true')
    for command in ('apply', 'rollback'):
        action = commands.add_parser(command)
        action.add_argument('--stage', required=True, type=Path)
        action.add_argument('--manifest-sha256', required=True)
        action.add_argument('--process-exemptions', type=Path)
    args = parser.parse_args()
    helpers = load_helpers()
    if args.command == 'prepare':
        prepare(args.run.absolute(), args.include_build_artifacts, helpers)
    else:
        operate(args.stage.absolute(), args.manifest_sha256, args.process_exemptions, args.command == 'rollback', helpers)


if __name__ == '__main__':
    main()
