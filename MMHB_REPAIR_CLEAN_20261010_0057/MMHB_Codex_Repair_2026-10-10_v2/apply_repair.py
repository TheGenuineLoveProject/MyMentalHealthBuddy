#!/usr/bin/env python3
"""Apply this reviewed development patch only when exact source hashes match.

Default is a read-only preview. No installs, Git writes, app processes, network,
database access, secret changes, or deployments occur. --apply writes only the
listed development files and retains owner-only backups. This is not an atomic
filesystem transaction; concurrent edits cause a stop and guarded rollback.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys
import tempfile
import uuid

HEX = re.compile(r"[0-9a-f]{64}")
MAX_FILE = 8 * 1024 * 1024

def digest(data):
    return hashlib.sha256(data).hexdigest()

def safe_path(root, relative):
    pure = PurePosixPath(relative)
    if not relative or pure.is_absolute() or '..' in pure.parts or '\\' in relative or str(pure) != relative:
        raise RuntimeError('Invalid patch path; nothing was applied.')
    target = root.joinpath(*pure.parts)
    for item in [target, *target.parents]:
        if item == root:
            break
        if item.is_symlink():
            raise RuntimeError('A patch target or ancestor is a symlink; nothing was applied.')
        if item.exists() and item != target and not item.is_dir():
            raise RuntimeError('A patch ancestor is not a directory; nothing was applied.')
    return target

def current(target):
    try:
        flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0)
        descriptor = os.open(target, flags)
    except FileNotFoundError:
        return None, None
    with os.fdopen(descriptor, 'rb') as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise RuntimeError('A patch target is not a regular file.')
        data = handle.read(MAX_FILE + 1)
        if len(data) > MAX_FILE:
            raise RuntimeError('A patch target exceeds the safety bound.')
        return data, stat.S_IMODE(info.st_mode)

def atomic_write(target, data, mode):
    name = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, prefix='.mmhb-repair-', delete=False) as handle:
            name = Path(handle.name)
            os.fchmod(handle.fileno(), mode)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(name, target)
        name = None
    finally:
        if name is not None:
            name.unlink(missing_ok=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path.cwd(), help='existing MMHB project folder')
    parser.add_argument('--apply', action='store_true', help='apply after the exact-file preview succeeds')
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    kit = Path(__file__).resolve().parent
    if not root.is_dir() or not safe_path(root, 'package.json').is_file():
        raise RuntimeError('Run from the existing project root containing package.json, or use --root.')
    raw, _ = current(safe_path(kit, 'PATCH_MANIFEST.json'))
    manifest = json.loads(raw)
    entries = manifest.get('changes')
    if manifest.get('format_version') not in (1, 2) or not isinstance(entries, list) or not 1 <= len(entries) <= 64:
        raise RuntimeError('Unsupported patch manifest.')
    operations = []
    names = set()
    for entry in entries:
        relative = entry['path']
        if relative in names:
            raise RuntimeError('Duplicate patch target.')
        names.add(relative)
        target = safe_path(root, relative)
        payload = safe_path(kit, 'payload/' + relative)
        expected = entry.get('before_sha256')
        accepted = entry.get('accepted_before_sha256', [expected])
        after = entry.get('after_sha256')
        if (
            not isinstance(after, str)
            or not HEX.fullmatch(after)
            or not isinstance(accepted, list)
            or not accepted
            or any(value is not None and (not isinstance(value, str) or not HEX.fullmatch(value)) for value in accepted)
            or len(set(accepted)) != len(accepted)
        ):
            raise RuntimeError('Invalid patch digest.')
        replacement, _ = current(payload)
        if replacement is None or digest(replacement) != after:
            raise RuntimeError('Patch payload integrity check failed: ' + relative)
        previous, mode = current(target)
        observed = digest(previous) if previous is not None else None
        if observed == after:
            print('ALREADY_UPDATED ' + relative)
            continue
        if observed not in accepted:
            raise RuntimeError('Source differs from the reviewed file; preserve it and reconcile before applying: ' + relative)
        if previous is not None and accepted == [None]:
            raise RuntimeError('A new-file target already exists: ' + relative)
        operations.append((relative, target, previous, replacement, mode if mode is not None else 0o644, after))
        print(('WILL_UPDATE ' if previous is not None else 'WILL_ADD ') + relative)
    if not args.apply:
        print('PREVIEW_ONLY: no files changed. Review the package, then repeat with --apply.')
        return
    if not operations:
        print('ALREADY_APPLIED: every listed file has the reviewed bytes; no files changed.')
        return
    # Retain only source versions for the listed changes, never whole-project data.
    backup_root = safe_path(root, 'mmhb-codex-backups')
    backup_root.mkdir(mode=0o700, exist_ok=True)
    if backup_root.stat().st_mode & 0o077:
        raise RuntimeError('The existing backup folder is not owner-only; no source file was changed.')
    backup = backup_root / (datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S_') + uuid.uuid4().hex[:12])
    backup.mkdir(mode=0o700)
    backup_entries = []
    for relative, _, previous, _, mode, _ in operations:
        backup_entries.append({'path': relative, 'existed': previous is not None,
                               'sha256': digest(previous) if previous is not None else None, 'mode': mode})
        if previous is not None:
            saved = safe_path(backup, relative)
            saved.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
            with saved.open('xb') as handle:
                os.fchmod(handle.fileno(), 0o600)
                handle.write(previous)
    with (backup / 'BACKUP_MANIFEST.json').open('x') as handle:
        os.fchmod(handle.fileno(), 0o600)
        json.dump({'changes': backup_entries}, handle, indent=2)
    applied = []
    created_dirs = []
    try:
        # Check every target once more before any source write.
        for relative, target, previous, _, _, _ in operations:
            safe_path(root, relative)
            observed, _ = current(target)
            if observed != previous:
                raise RuntimeError('Source changed after preview: ' + relative)
        for relative, target, previous, replacement, mode, after in operations:
            safe_path(root, relative)
            observed, _ = current(target)
            if observed != previous:
                raise RuntimeError('Source changed during application: ' + relative)
            missing_dirs = []
            ancestor = target.parent
            while ancestor != root and not ancestor.exists():
                missing_dirs.append(ancestor)
                ancestor = ancestor.parent
            for directory in reversed(missing_dirs):
                directory.mkdir(mode=0o755)
                created_dirs.append(directory)
            atomic_write(target, replacement, mode)
            applied.append((relative, target, previous, mode, after))
    except Exception:
        for relative, target, previous, mode, after in reversed(applied):
            try:
                safe_path(root, relative)
                observed, _ = current(target)
                if observed is None or digest(observed) != after:
                    print('ROLLBACK_SKIPPED_CHANGED_FILE ' + relative, file=sys.stderr)
                    continue
                if previous is None:
                    target.unlink()
                else:
                    atomic_write(target, previous, mode)
            except Exception:
                print('ROLLBACK_REQUIRES_REVIEW ' + relative, file=sys.stderr)
        for directory in reversed(created_dirs):
            try:
                directory.rmdir()
            except OSError:
                pass
        print('Preserved backup: ' + str(backup.relative_to(root)), file=sys.stderr)
        raise
    print('APPLIED development files only. Backup: ' + str(backup.relative_to(root)))
    print('No installation, Git commit, test execution, migration, activation, or deployment was performed.')

if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, RuntimeError) as error:
        print('STOP: ' + str(error), file=sys.stderr)
        sys.exit(1)
