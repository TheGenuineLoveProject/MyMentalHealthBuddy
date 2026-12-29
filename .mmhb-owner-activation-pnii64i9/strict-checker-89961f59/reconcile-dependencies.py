#!/usr/bin/env python3
"""Reconcile only the reviewed isolated build from the 30 approved archives.
No downloads, npm invocation, package hooks, owner writes, or process signals.
"""
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import tarfile
import tempfile
import time
import fcntl

PACKAGE = 'a2f189e3abc52533e9e02ebbf32788f713074bd8dc581d642a5a393466949e12'
LOCK = '2a9881c946c5621554ff5244621f13df820379a0dd07b3b2f8423ec4cdfdf0f4'
PLAN = '26a5f473db21b47af2672609123a62fc83e5d81d33446be5479d2b87c7895569'
OWNER = Path('/home/runner/workspace')
BUILD = Path('/tmp/mmhb-owner-resume-369-uAyc9K/build')
MAX_ARCHIVE = 128 * 1024 * 1024
MAX_PACKAGE = 512 * 1024 * 1024


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inside(root, path):
    return path == root or root in path.parents


def ordinary_dir(path):
    need(path.is_dir() and not path.is_symlink() and path.resolve() == path, 'UNSAFE_DIRECTORY:' + str(path))


def read(path, limit=MAX_ARCHIVE):
    info = path.lstat()
    need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= limit, 'UNSAFE_FILE:' + str(path))
    need(path.resolve() == path, 'LINKED_FILE_PARENT:' + str(path))
    fd = os.open(path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
    try:
        before = os.fstat(fd)
        with os.fdopen(os.dup(fd), 'rb') as stream:
            data = stream.read(limit + 1)
        stamp = lambda x: (x.st_dev, x.st_ino, x.st_size, x.st_mtime_ns, x.st_ctime_ns, x.st_mode)
        need(stamp(info) == stamp(before) == stamp(os.fstat(fd)) == stamp(path.lstat()) and len(data) == info.st_size, 'SOURCE_CHANGED')
        return data
    finally:
        os.close(fd)


def package_parts(key):
    parts = key.split('/')
    at, ancestors, name = 0, [], None
    while at < len(parts):
        need(parts[at] == 'node_modules', 'INVALID_LOCK_PATH')
        at += 1
        need(at < len(parts), 'INVALID_LOCK_PATH')
        name = parts[at]
        at += 1
        if name.startswith('@'):
            need(at < len(parts), 'INVALID_LOCK_SCOPE')
            name += '/' + parts[at]
            at += 1
        need(re.fullmatch(r'(?:@[A-Za-z0-9_.-]+/)?[A-Za-z0-9_.-]+', name) and all(p not in ('.', '..') for p in name.split('/')), 'INVALID_PACKAGE_NAME')
        ancestors.append('/'.join(parts[:at]))
    return name, ancestors


def snapshot(root):
    """Hash ordinary bytes/links without following links; used for rollback."""
    ordinary_dir(root)
    records = []
    for current, directories, files in os.walk(root, followlinks=False):
        for name in sorted(directories + files):
            path = Path(current) / name
            info = path.lstat()
            entry = {'path': path.relative_to(root).as_posix(), 'mode': stat.S_IMODE(info.st_mode)}
            if stat.S_ISLNK(info.st_mode):
                entry.update(type='link', target=os.readlink(path))
            elif stat.S_ISDIR(info.st_mode):
                entry['type'] = 'directory'
            else:
                need(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, 'SPECIAL_OR_HARDLINK')
                entry.update(type='file', sha256=sha(read(path, MAX_PACKAGE)), bytes=info.st_size)
            records.append(entry)
    return sha(json.dumps(sorted(records, key=lambda x: x['path']), sort_keys=True).encode())


def validate_tree(root):
    ordinary_dir(root)
    count = 0
    links = []
    for current, directories, files in os.walk(root, followlinks=False):
        for name in directories + files:
            path = Path(current) / name
            info = path.lstat()
            count += 1
            need(count <= 300000, 'TREE_REVIEW_BUDGET_EXCEEDED')
            if stat.S_ISLNK(info.st_mode):
                links.append(path)
            else:
                need(stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode), 'MODULE_SPECIAL_FILE')
                if stat.S_ISREG(info.st_mode):
                    need(info.st_nlink == 1, 'MODULE_HARDLINK_FORBIDDEN')
    return links


def desired_link(physical, logical, build, owner):
    raw = os.readlink(physical)
    need(raw and '\x00' not in raw, 'INVALID_LINK')
    lexical = Path(os.path.normpath(raw if os.path.isabs(raw) else str(logical.parent / raw)))
    if inside(owner, lexical):
        # Prove the existing owner target itself cannot escape through a link.
        need(lexical.exists() and inside(owner, lexical.resolve(strict=True)), 'OWNER_LINK_NOT_CONTAINED')
        target = build / lexical.relative_to(owner)
    else:
        need(inside(build, lexical), 'EXTERNAL_MODULE_LINK')
        target = lexical
    return os.path.relpath(target, logical.parent)


def link_plan(modules, build, owner):
    plans = []
    for physical in validate_tree(modules):
        logical = build / 'node_modules' / physical.relative_to(modules)
        plans.append({'path': logical.relative_to(build).as_posix(), 'before': os.readlink(physical),
                      'after': desired_link(physical, logical, build, owner)})
    return plans


def archive_package(data, target, item):
    need(not target.exists(), 'EXTRACT_TARGET_EXISTS')
    members, total, seen = [], 0, set()
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for member in archive:
            name = member.name.rstrip('/') if member.isdir() else member.name
            pieces = name.split('/')
            need(name and not name.startswith('/') and '\\' not in name and '\x00' not in name and pieces[0] == 'package' and all(p not in ('', '.', '..') for p in pieces), 'UNSAFE_TAR_PATH')
            relative = '/'.join(pieces[1:])
            need(relative not in seen, 'DUPLICATE_TAR_PATH')
            seen.add(relative)
            need(member.isdir() or member.isfile(), 'TAR_LINK_OR_SPECIAL')
            need(not getattr(member, 'sparse', None) and not member.mode & 0o7000, 'UNSAFE_TAR_MODE')
            need(member.size >= 0 and member.size <= MAX_PACKAGE, 'TAR_MEMBER_TOO_LARGE')
            total += member.size
            need(total <= MAX_PACKAGE and len(members) < 50000, 'TAR_BUDGET_EXCEEDED')
            need(relative or member.isdir(), 'PACKAGE_ROOT_NOT_DIRECTORY')
            # Archives may not bundle dependencies over the nested tree we preserve.
            need('node_modules' not in pieces[1:], 'BUNDLED_NODE_MODULES_FORBIDDEN')
            members.append((member, relative))
        kinds = {relative: member.isdir() for member, relative in members}
        for member, relative in members:
            for parent in PurePosixPath(relative).parents:
                if str(parent) != '.':
                    need(kinds.get(str(parent), True), 'TAR_FILE_PARENT_CONFLICT')
        need('package.json' in kinds and not kinds['package.json'], 'MISSING_PACKAGE_METADATA')
        target.mkdir(mode=0o700)
        for member, relative in members:
            if not relative:
                continue
            output = target / relative
            if member.isdir():
                output.mkdir(parents=True, exist_ok=True)
            else:
                output.parent.mkdir(parents=True, exist_ok=True)
                source = archive.extractfile(member)
                need(source is not None, 'TAR_CONTENT_MISSING')
                with output.open('xb') as destination:
                    remaining = member.size
                    while remaining:
                        part = source.read(min(1024 * 1024, remaining))
                        need(part, 'TRUNCATED_TAR_CONTENT')
                        destination.write(part)
                        remaining -= len(part)
                    need(not source.read(1), 'EXCESS_TAR_CONTENT')
                output.chmod(member.mode & 0o777)
        # Directories remain traversable throughout extraction.
        for member, relative in sorted(members, key=lambda pair: -len(pair[1].split('/'))):
            if member.isdir() and relative:
                (target / relative).chmod((member.mode & 0o777) | 0o700)
        target.chmod(0o755)
    package = json.loads(read(target / 'package.json'))
    name, _ = package_parts(item['path'])
    need(package.get('name') == name and package.get('version') == item['version'], 'ARCHIVE_IDENTITY_MISMATCH')
    return target


def ensure_parent(base, parent, created=None):
    ordinary_dir(base)
    need(inside(base, parent), 'PARENT_ESCAPES_BASE')
    current = base
    for part in parent.relative_to(base).parts:
        current = current / part
        if not os.path.lexists(current):
            current.mkdir(mode=0o755)
            if created is not None:
                created.append(current)
        ordinary_dir(current)


def stage_roots(build, work, items, archive_data, owner):
    paths = sorted(items, key=lambda x: (len(x.split('/')), x))
    roots = [path for path in paths if not any(path.startswith(parent + '/') for parent in paths if parent != path)]
    staged = {}
    for index, root in enumerate(roots):
        source = build / root
        if os.path.lexists(source):
            ordinary_dir(source)
        staged_root = work / ('staged-%02d' % index)
        archive_package(archive_data[root], staged_root, items[root])
        nested = source / 'node_modules'
        if os.path.lexists(nested):
            ordinary_dir(nested)
            shutil.copytree(nested, staged_root / 'node_modules', symlinks=True)
        staged[root] = staged_root
        for path in paths:
            if not path.startswith(root + '/'):
                continue
            destination = staged_root / Path(path).relative_to(root)
            ensure_parent(staged_root, destination.parent)
            fresh = work / ('nested-' + str(paths.index(path)))
            archive_package(archive_data[path], fresh, items[path])
            if os.path.lexists(destination):
                ordinary_dir(destination)
                if os.path.lexists(destination / 'node_modules'):
                    ordinary_dir(destination / 'node_modules')
                    shutil.copytree(destination / 'node_modules', fresh / 'node_modules', symlinks=True)
                shutil.rmtree(destination)
            os.replace(fresh, destination)
        for physical in validate_tree(staged_root):
            logical = build / root / physical.relative_to(staged_root)
            relative = desired_link(physical, logical, build, owner)
            physical.unlink()
            physical.symlink_to(relative)
    return staged


def platform_match(rule, value):
    if rule is None:
        return True
    need(isinstance(rule, list) and all(isinstance(x, str) for x in rule), 'INVALID_PLATFORM_CONSTRAINT')
    if '!' + value in rule:
        return False
    positive = [x for x in rule if not x.startswith('!')]
    return not positive or value in positive or 'any' in positive


def inventory_lock(build, lock):
    records, excluded, failures = [], [], []
    packages = lock['packages']
    for path, entry in sorted(packages.items()):
        if not path.startswith('node_modules/'):
            continue
        name, ancestors = package_parts(path)
        mismatch = None
        for ancestor in ancestors:
            need(ancestor in packages, 'MISSING_LOCK_ANCESTOR')
            parent = packages[ancestor]
            for field, value in (('os', 'linux'), ('cpu', 'x64'), ('libc', 'glibc')):
                if not platform_match(parent.get(field), value):
                    mismatch = {'path': path, 'excludedBy': ancestor, 'field': field, 'target': value}
                    break
            if mismatch:
                break
        if mismatch:
            excluded.append(mismatch)
            continue
        target = build / path
        try:
            if entry.get('link'):
                expected = build / entry['resolved']
                need(inside(build, expected.resolve(strict=True)) and target.is_symlink() and target.resolve(strict=True) == expected.resolve(strict=True), 'LOCK_LINK_MISMATCH')
                actual = json.loads(read((expected / 'package.json').resolve(strict=True)))
                target_lock = packages[entry['resolved']]
                need(actual.get('version') == target_lock.get('version') and actual.get('name') == target_lock.get('name', name), 'LOCK_LINK_IDENTITY_MISMATCH')
                records.append({'path': path, 'link': entry['resolved'], 'name': actual['name'], 'version': actual['version']})
                continue
            ordinary_dir(target)
            actual = json.loads(read(target / 'package.json'))
            need(actual.get('version') == entry.get('version') and actual.get('name') == entry.get('name', name), 'LOCK_IDENTITY_MISMATCH')
            records.append({'path': path, 'name': actual['name'], 'version': actual['version']})
        except (OSError, ValueError, RuntimeError) as error:
            failures.append({'path': path, 'code': str(error)})
    return {'platform': {'os': 'linux', 'cpu': 'x64', 'libc': 'glibc'}, 'checked': records, 'excludedByPlatformAncestry': excluded, 'failures': failures}


def confined_links(build):
    modules = build / 'node_modules'
    pending, visited, targets, records = [modules], set(), {}, []
    while pending:
        root = pending.pop()
        if root in visited:
            continue
        visited.add(root)
        for path in validate_tree(root):
            need(not os.path.isabs(os.readlink(path)), 'ABSOLUTE_LINK_REMAINS')
            need(path.exists() and inside(build, path.resolve(strict=True)), 'RECONCILED_LINK_ESCAPES_OR_MISSING')
            target = path.resolve(strict=True)
            info = target.stat()
            need(stat.S_ISDIR(info.st_mode) or (stat.S_ISREG(info.st_mode) and info.st_nlink == 1), 'LINK_TARGET_NOT_ORDINARY')
            records.append({'path': path.relative_to(build).as_posix(), 'target': os.readlink(path), 'resolved': target.relative_to(build).as_posix()})
            if not inside(modules, target):
                if target.is_dir():
                    targets[target.relative_to(build).as_posix()] = snapshot(target)
                    pending.append(target)
                else:
                    targets[target.relative_to(build).as_posix()] = sha(read(target, MAX_PACKAGE))
    return {'links': sorted(records, key=lambda x: x['path']), 'outsideModuleTargets': targets}


def validation_fingerprint(build, lock):
    links = confined_links(build)
    inventory = inventory_lock(build, lock)
    need(not inventory['failures'], 'POST_REPAIR_LOCK_INVENTORY_FAILED')
    return {'nodeModulesTreeSha256': snapshot(build / 'node_modules'),
            'moduleLinksSha256': sha(json.dumps(links, sort_keys=True).encode()),
            'lockInventorySha256': sha(json.dumps(inventory, sort_keys=True).encode()),
            'moduleLinks': links, 'inventory': inventory}


def validate_current(build, receipt):
    """Read-only wrapper gate: rejects any drift since reconciliation."""
    build = Path(build).absolute()
    ordinary_dir(build)
    need(str(build) == receipt.get('build') and receipt.get('status') == 'ISOLATED_DEPENDENCIES_RECONCILED', 'RECEIPT_CONTEXT_MISMATCH')
    need(sha(read(build / 'package.json')) == receipt.get('packageSha256') == PACKAGE and sha(read(build / 'package-lock.json')) == receipt.get('lockSha256') == LOCK, 'MANIFEST_RECEIPT_MISMATCH')
    current = validation_fingerprint(build, json.loads(read(build / 'package-lock.json')))
    for field in ('nodeModulesTreeSha256', 'moduleLinksSha256', 'lockInventorySha256'):
        need(current[field] == receipt.get(field), 'CURRENT_DEPENDENCY_DRIFT:' + field)
    return {'status': 'CURRENT_DEPENDENCY_TREE_VERIFIED', 'build': str(build),
            **{field: current[field] for field in ('nodeModulesTreeSha256', 'moduleLinksSha256', 'lockInventorySha256')},
            'checkedLockPackages': len(current['inventory']['checked'])}


def sync_dir(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def atomic_link(path, target):
    temporary = path.with_name(path.name + '.mmhb-link-' + next(tempfile._get_candidate_names()))
    need(not os.path.lexists(temporary), 'TEMP_LINK_EXISTS')
    temporary.symlink_to(target)
    try:
        os.replace(temporary, path)
        sync_dir(path.parent)
    finally:
        if os.path.lexists(temporary):
            temporary.unlink()


def stopped(build, proc=Path('/proc')):
    need(proc.is_dir(), 'LINUX_PROC_REQUIRED')
    for folder in proc.iterdir():
        if not folder.name.isdigit() or int(folder.name) == os.getpid():
            continue
        try:
            if folder.stat().st_uid != os.getuid():
                continue
            cwd = Path(os.readlink(folder / 'cwd'))
            command = (folder / 'cmdline').read_bytes().split(b'\0')
            direct = any(arg and os.path.isabs(os.fsdecode(arg)) and inside(build, Path(os.fsdecode(arg))) for arg in command)
            need(not inside(build, cwd) and not direct, 'ISOLATED_BUILD_PROCESS_RUNNING:' + folder.name)
        except (FileNotFoundError, ProcessLookupError):
            continue


def install(build, owner, work, staged, links, lock, guard=lambda: None, expected_modules=None):
    journal, link_journal, created_parents = [], [], []
    hidden = build / 'node_modules/.package-lock.json'
    hidden_before = read(hidden) if os.path.lexists(hidden) else None
    protected = {path: read(path) for path in (build / 'package.json', build / 'package-lock.json', owner / 'package.json', owner / 'package-lock.json')}
    def unchanged():
        need(all(read(path) == content for path, content in protected.items()), 'PROTECTED_MANIFEST_CHANGED')
    def rollback():
        for item in reversed(link_journal):
            path = build / item['path']
            need(path.is_symlink() and os.readlink(path) in (item['before'], item['after']), 'ROLLBACK_LINK_CHANGED')
            if os.readlink(path) != item['before']:
                atomic_link(path, item['before'])
        backup_hidden = work / 'hidden-lock-before.json'
        if backup_hidden.exists():
            need(not os.path.lexists(hidden), 'ROLLBACK_HIDDEN_LOCK_CONFLICT')
            os.replace(backup_hidden, hidden)
        for entry in reversed(journal):
            current, backup = build / entry['path'], Path(entry['backup'])
            if backup.exists():
                need(snapshot(backup) == entry['before'], 'ROLLBACK_BACKUP_CHANGED')
                if os.path.lexists(current):
                    need(snapshot(current) == entry['after'], 'ROLLBACK_INSTALLED_TREE_CHANGED')
                    os.replace(current, work / ('failed-' + str(journal.index(entry))))
                os.replace(backup, current)
            elif entry['before'] is None and os.path.lexists(current):
                need(snapshot(current) == entry['after'], 'ROLLBACK_NEW_TREE_CHANGED')
                os.replace(current, work / ('failed-' + str(journal.index(entry))))
            need((snapshot(current) if os.path.lexists(current) else None) == entry['before'], 'ROLLBACK_TREE_NOT_RESTORED')
        for parent in reversed(created_parents):
            ordinary_dir(parent)
            parent.rmdir()
        need((read(hidden) if os.path.lexists(hidden) else None) == hidden_before, 'ROLLBACK_METADATA_NOT_RESTORED')
        if expected_modules is not None:
            need(snapshot(build / 'node_modules') == expected_modules, 'ROLLBACK_FULL_TREE_NOT_RESTORED')
        unchanged()
    try:
        unchanged()
        if expected_modules is not None:
            need(snapshot(build / 'node_modules') == expected_modules, 'MODULE_TREE_CHANGED_DURING_STAGING')
        for index, (relative, fresh) in enumerate(staged.items()):
            guard()
            destination = build / relative
            ensure_parent(build / 'node_modules', destination.parent, created_parents)
            before = snapshot(destination) if os.path.lexists(destination) else None
            entry = {'path': relative, 'before': before, 'after': snapshot(fresh), 'backup': str(work / ('before-%02d' % index))}
            journal.append(entry)  # recorded before the first fallible mutation
            if before is not None:
                os.replace(destination, Path(entry['backup']))
            os.replace(fresh, destination)
            sync_dir(destination.parent)
        for item in links:
            if any(item['path'] == root or item['path'].startswith(root + '/') for root in staged):
                continue
            guard()
            path = build / item['path']
            need(path.is_symlink() and os.readlink(path) == item['before'], 'LINK_SOURCE_DRIFT')
            if item['before'] != item['after']:
                link_journal.append(item)
                atomic_link(path, item['after'])
        if hidden_before is not None:
            need(read(hidden) == hidden_before, 'HIDDEN_LOCK_CHANGED')
            os.replace(hidden, work / 'hidden-lock-before.json')
        current = validation_fingerprint(build, lock)
        unchanged()
        return {'status': 'ISOLATED_DEPENDENCIES_RECONCILED', 'replacedRoots': journal, 'rebasedLinks': links,
                **current, 'rollback': 'NOT_REQUIRED', 'hiddenLockRetainedInBackup': hidden_before is not None}
    except BaseException as error:
        report = {'status': 'RECONCILIATION_FAILED', 'error': str(error), 'rollback': 'INCOMPLETE', 'journal': journal}
        try:
            rollback()
            report['rollback'] = 'RESTORED_BYTES_VERIFIED'
        except BaseException as rollback_error:
            report['rollbackError'] = str(rollback_error)
        (work / 'rollback-receipt.json').write_text(json.dumps(report, indent=2) + '\n')
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', required=True)
    parser.add_argument('--build', default=str(BUILD))
    args = parser.parse_args()
    run, build, owner = Path(args.run).absolute(), Path(args.build).absolute(), OWNER
    ordinary_dir(run)
    ordinary_dir(build)
    ordinary_dir(owner)
    need(re.fullmatch(r'/home/runner/mmhb-combined-369-[A-Za-z0-9_-]+', str(run)) and build == BUILD and not inside(owner, run) and not inside(owner, build), 'EXPLICIT_ISOLATED_CONTEXT_REQUIRED')
    need(sha(read(build / 'package.json')) == PACKAGE and sha(read(build / 'package-lock.json')) == LOCK, 'CURRENT_MANIFEST_GUARD_FAILED')
    plan_bytes = read(run / 'dependency-fetch-plan.json')
    need(sha(plan_bytes) == PLAN, 'APPROVED_PLAN_MISMATCH')
    plan = json.loads(plan_bytes)
    receipt = json.loads(read(run / 'approved-download-receipt.json'))
    need(receipt.get('status') == 'APPROVED_DEPENDENCY_DOWNLOADS_PASS' and receipt.get('planSha256') == PLAN and receipt.get('approvedCount') == 30 and receipt.get('failures') == [], 'APPROVED_RECEIPT_REQUIRED')
    items = {item['path']: item for item in plan['artifacts']}
    downloads = {item['path']: item for item in receipt['verified']}
    need(len(items) == len(downloads) == len(plan['artifacts']) == len(receipt['verified']) == 30 and set(items) == set(downloads), 'APPROVED_ARTIFACT_SET_MISMATCH')
    lock = json.loads(read(build / 'package-lock.json'))
    archive_data = {}
    for relative, item in items.items():
        package_parts(relative)
        pinned = lock['packages'][relative]
        need(all(pinned.get(field) == item[field] for field in ('version', 'resolved', 'integrity')) and not pinned.get('link'), 'APPROVED_LOCK_ENTRY_MISMATCH')
        need(item['integrity'].startswith('sha512-'), 'SHA512_REQUIRED')
        expected = base64.b64decode(item['integrity'][7:], validate=True)
        need(len(expected) == 64, 'INVALID_SRI')
        archive = run / 'approved-downloads' / (expected.hex() + '.tgz')
        saved = downloads[relative]
        need(saved['archive'] == str(archive) and saved['version'] == item['version'] and saved['sha512'] == expected.hex(), 'DOWNLOAD_RECEIPT_MISMATCH')
        data = read(archive)
        need(hashlib.sha512(data).digest() == expected and sha(data) == saved['sha256'] and len(data) == saved['bytes'], 'ARCHIVE_INTEGRITY_MISMATCH')
        archive_data[relative] = data
    lockfile = run / 'reconciliation.guard'
    with lockfile.open('a+') as exclusive:
        fcntl.flock(exclusive.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        stopped(build)
        links = link_plan(build / 'node_modules', build, owner)
        before_modules = snapshot(build / 'node_modules')
        work = Path(tempfile.mkdtemp(prefix='mmhb-reconcile-', dir=build.parent))
        work.chmod(0o700)
        (run / 'reconciliation-work.json').write_text(json.dumps({'work': str(work)}) + '\n')
        staged = stage_roots(build, work, items, archive_data, owner)
        result = install(build, owner, work, staged, links, lock, guard=lambda: stopped(build), expected_modules=before_modules)
        result.update(work=str(work), build=str(build), approvedArtifacts=30, hooksRun=False, downloadsPerformed=False,
                      activeApplicationModified=False, packageSha256=PACKAGE, lockSha256=LOCK, finishedAt=time.time(),
                      nativeProbes='SEPARATE_REQUIRED_GATE')
        (run / 'reconciliation-receipt.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps({key: result[key] for key in ('status', 'work', 'approvedArtifacts', 'hooksRun', 'activeApplicationModified')}), flush=True)


if __name__ == '__main__':
    main()
