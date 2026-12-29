(
  set -euo pipefail
  cd /home/runner/workspace
  env -i PATH="$PATH" python3 -I - <<'MMHB_PREFLIGHT'
#!/usr/bin/env python3
"""Read-only prerequisites and input receipts. Never start an application or DB."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import sys

root = Path.cwd()
blocked = []
print("PREFLIGHT_ONLY=true")
eligible = os.geteuid() != 0
print("INITDB_USER_ELIGIBLE=" + ("YES" if eligible else "NO_ROOT_USER"))
if not eligible:
    blocked.append("non-root PostgreSQL fixture user")

for name in ("node", "python3", "initdb", "pg_ctl", "postgres",
             "createdb", "psql", "openssl", "curl"):
    present = shutil.which(name) is not None
    print("TOOL_" + name + "=" + ("PRESENT" if present else "MISSING"))
    if not present:
        blocked.append(name)

files = (
    "dist/server.mjs",
    "dist/schema.canonical.sql",
    "dist/client/dist/index.html",
    "scripts/security/isolated-network-barrier.mjs",
    "migrations/manual/20261008_revocable_sessions.sql",
    "package.json",
    "package-lock.json",
)
for relative in files:
    target = root / relative
    try:
        valid = target.is_file() and target.resolve() == target and target.stat().st_size > 0
        if not valid:
            raise ValueError("missing, linked or empty")
        before = target.stat()
        digest = hashlib.sha256()
        with target.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1048576), b""):
                digest.update(chunk)
        after = target.stat()
        if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns,
            before.st_ctime_ns) != (after.st_dev, after.st_ino, after.st_size,
                                   after.st_mtime_ns, after.st_ctime_ns):
            raise ValueError("changed during read")
        print("FILE=" + relative + " SHA256=" + digest.hexdigest())
    except (OSError, ValueError, RuntimeError):
        print("FILE=" + relative + " RESULT=MISSING_LINKED_EMPTY_OR_CHANGED")
        blocked.append(relative)

hook = root / "scripts/check-contract-routes.sh"
try:
    hook_present = hook.is_file() and hook.resolve() == hook
except (OSError, RuntimeError):
    hook_present = False
print("PRETEST_FILE=" + ("PRESENT_REVIEW_REQUIRED" if hook_present else "MISSING_OR_LINKED"))
try:
    manifest = root / "package.json"
    if not (manifest.is_file() and manifest.resolve() == manifest):
        raise ValueError("ordinary manifest required")
    package = json.loads(manifest.read_text(encoding="utf-8"))
    pretest = package.get("scripts", {}).get("pretest")
    print("NPM_PRETEST_DEFINED=" + ("YES" if pretest else "NO"))
except (OSError, ValueError, RuntimeError, AttributeError, TypeError):
    print("NPM_PRETEST_DEFINED=UNREADABLE")
    blocked.append("package manifest review")
print("NPM_HOOK_REVIEW=NOT_EXECUTED")
print("APPLICATION_PREFLIGHT_RESULT=" +
      ("BLOCKED" if blocked else "PREREQUISITES_PRESENT"))
if blocked:
    print("MISSING_OR_REVIEW_REQUIRED=" + ",".join(blocked))
print("APPLICATION_NOT_STARTED=true")
sys.exit(1 if blocked else 0)
MMHB_PREFLIGHT
)
