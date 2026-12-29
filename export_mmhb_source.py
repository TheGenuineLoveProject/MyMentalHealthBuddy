#!/usr/bin/env python3
"""Create a bounded code/evidence handoff; never run the app or connect providers.

Run from the project Shell: python3 -I export_mmhb_source.py
The output is a bounded source packet, not a certified complete release package.
Version 4 includes reviewed build-resource paths while retaining whole-file
credential omissions and recording missing required build inputs.
Review its included files locally before sharing. No detector proves absence of
all credentials or private content. Existing project files are never written.
"""

import fnmatch
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
from datetime import datetime, timezone
from urllib.parse import urlsplit
import zipfile


CODE_ROOTS = ("client/src/", "server/", "shared/", "src/", "tests/", "test/",
              "scripts/", "migrations/", "drizzle/", "governance/", "vendor/braces/")
CODE_EXTENSIONS = {".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".css",
                   ".scss", ".html", ".py", ".sh", ".bash", ".sql"}
ROOT_FILES = {"package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
              "README.md", "AGENTS.md", "replit.md", ".replit", "replit.nix",
              "Dockerfile", ".dockerignore", ".gitignore"}
CONFIG_NAMES = {stem + ".config." + ext
                for stem in ("vite", "tailwind", "postcss", "drizzle", "eslint", "vitest", "playwright")
                for ext in ("js", "mjs", "cjs", "ts", "mts", "cts")}
BUILD_FILES = {
    "client/index.html", "client/src/content/wellness/core-practices.json",
    "server/db/schema.canonical.sql", "vendor/braces/package.json",
    "vitest.repair.config.mjs", "docs/API_CONTRACT_LOCK.json",
    "content/publishing/publishingRegistry.json",
    "content/publishing/drafts/socialPack_v2_1.json",
    "content/publishing/drafts/blogPack_v2_1.json",
    "content/publishing/drafts/newsletterPack_v2_1.json",
}
OPERATIONAL_STATE_FILES = {
    "data/publishing_featured.json",
    "data/publishing_status.json",
}
STATIC_JSON_ROOTS = ("client/src/content/", "client/src/i18n/", "platform/registry/",
                     "platform/schemas/registry/", "platform/clinical-safety/", "registry/")
PUBLIC_ASSET_EXTENSIONS = {".json", ".js", ".css", ".html", ".svg", ".png", ".jpg",
                           ".jpeg", ".webp", ".gif", ".ico", ".woff", ".woff2", ".ttf",
                           ".otf", ".txt", ".webmanifest"}
EVIDENCE = {
    "docs/codex-direct-qualification-2026-10-10.md",
    "docs/weekly-retry-and-late-response-continuation.md",
    "docs/meaning-billing-acceptance-continuation.md",
    "docs/combined-release-qualification-2026-10-09.md",
    "docs/combined-acceptance-2026-10-08.md",
    "docs/development-session-activation-2026-10-08.md",
    "docs/session-boundary-verification-2026-10-08.md",
    "docs/postmerge-independent-acceptance-2026-10-08.md",
    "docs/accessibility-acceptance-2026-10-09.md",
    "docs/utility-focus-crisis-acceptance-2026-10-09.md",
    "attached_assets/Pasted-Complete-the-remaining-MyMentalHealthBuddy-application-_1791501177572.txt",
}
DENY_PARTS = {".git", "node_modules", "dist", "build", "coverage", ".cache",
              "uploads", "upload", "backups", "backup", "pgdata", "logs"}
DENY_EXTENSIONS = {".pem", ".key", ".p12", ".pfx", ".db", ".sqlite", ".sqlite3",
                   ".dump", ".log", ".zip", ".tar", ".gz", ".csv", ".pdf"}
MAX_FILE = 12 * 1024 * 1024
MAX_TOTAL = 96 * 1024 * 1024
COLLECTOR_VERSION = 4
SECRET_MARKERS = re.compile(
    rb"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|"
    rb"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,}|"
    rb"sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}|"
    rb"(?:sk_live_|rk_live_)[A-Za-z0-9]{16,}|"
    rb"AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"
)
CREDENTIAL_URL = re.compile(rb"(?:postgres(?:ql)?|mysql|redis|https?)://[^\s\"'<>]+", re.I)


def git(*args):
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_NO_REPLACE_OBJECTS="1", GIT_NO_LAZY_FETCH="1",
               GIT_OPTIONAL_LOCKS="0", GIT_TERMINAL_PROMPT="0")
    result = subprocess.run(["git", "--no-replace-objects", "-c", "core.fsmonitor=false", *args],
                            env=env, capture_output=True, timeout=30)
    if result.returncode:
        raise RuntimeError("A read-only Git check failed; run from the existing project folder.")
    return result.stdout


def eligible(path):
    p = PurePosixPath(path)
    if p.is_absolute() or ".." in p.parts or "\\" in path:
        return False
    parts = tuple(s.casefold() for s in p.parts)
    if any(s in DENY_PARTS or s.startswith(".env") for s in parts):
        return False
    if path in OPERATIONAL_STATE_FILES:
        return False
    if p.suffix.casefold() in DENY_EXTENSIONS or p.name.casefold() in {"id_rsa", "id_ed25519"}:
        return False
    if path in EVIDENCE:
        return True
    if path in {"client/AGENTS.md", "platform/AGENTS.md", "platform/schemas/AGENTS.md",
                "content/AGENTS.md", "content/publishing/AGENTS.md", "vendor/AGENTS.md"}:
        return True
    if path in BUILD_FILES:
        return True
    if path.startswith(STATIC_JSON_ROOTS) and p.suffix.casefold() == ".json":
        return True
    if path.startswith("client/public/") and p.suffix.casefold() in PUBLIC_ASSET_EXTENSIONS:
        return True
    if p.name == "AGENTS.md" and path.startswith(CODE_ROOTS):
        return True
    if path.startswith("docs/governance/") and p.suffix.casefold() == ".md":
        return True
    if len(p.parts) == 1 and (path in ROOT_FILES or path in CONFIG_NAMES or fnmatch.fnmatchcase(path, "tsconfig*.json")):
        return True
    if path in {"client/package.json", "client/package-lock.json", "server/package.json", "server/package-lock.json"}:
        return True
    if p.suffix.casefold() == ".sql":
        return path.startswith(("migrations/", "drizzle/")) or (path.startswith(CODE_ROOTS) and "/migrations/" in path)
    return path.startswith(CODE_ROOTS) and p.suffix.casefold() in CODE_EXTENSIONS


def suspected_secret(data):
    if SECRET_MARKERS.search(data):
        return True
    for match in CREDENTIAL_URL.finditer(data):
        try:
            url = urlsplit(match.group().decode("utf-8"))
            if url.password is not None:
                # Only explicit placeholders bypass this common-credential check.
                # A local hostname does not establish that a password is synthetic.
                value = url.password
                placeholder = re.fullmatch(r"\$\{[A-Za-z_][A-Za-z0-9_]*\}", value) is not None or value.upper() in {"PASSWORD", "REDACTED", "EXAMPLE"}
                if not placeholder:
                    return True
        except (UnicodeError, ValueError):
            return True
    return False


def regular_path(root, relative):
    p = root / relative
    for component in (p, *p.parents):
        if component == root:
            break
        if component.is_symlink():
            raise RuntimeError("A selected path contains a symlink; review it locally before collecting source.")
    if not p.exists():
        return None
    if not p.is_file() or not p.resolve().is_relative_to(root):
        raise RuntimeError("A selected path is not a regular file inside the project.")
    return p


def read_bounded(path):
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    descriptor = os.open(path, flags)
    with os.fdopen(descriptor, "rb") as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise RuntimeError("A selected source descriptor is not a regular file.")
        data = handle.read(MAX_FILE + 1)
    if len(data) > MAX_FILE:
        raise RuntimeError("A selected source file exceeds the 12 MiB bound; collect it separately after review.")
    return data, stat.S_IMODE(info.st_mode) & 0o777


def main():
    root = Path(os.fsdecode(git("rev-parse", "--show-toplevel")).strip()).resolve()
    os.chdir(root)
    head = git("rev-parse", "HEAD").decode().strip()
    branch = git("rev-parse", "--abbrev-ref", "HEAD").decode().strip()
    status_before = git("status", "--porcelain=v1", "-z", "--untracked-files=all")
    raw_paths = git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    paths = sorted(set(raw_paths.decode("utf-8").rstrip("\0").split("\0")))
    selected = [p for p in paths if p and eligible(p)]
    excluded = [p for p in paths if p and not eligible(p)]
    files, missing, flagged, total, scanned_total = [], [], [], 0, 0
    for relative in selected:
        path = regular_path(root, relative)
        if path is None:
            missing.append(relative)
            continue
        if path.stat().st_size > MAX_FILE:
            raise RuntimeError("A selected source file exceeds the 12 MiB bound; collect it separately after review.")
        data, mode = read_bounded(path)
        scanned_total += len(data)
        if scanned_total > MAX_TOTAL:
            raise RuntimeError("The selected source exceeds the 96 MiB bound; narrow the repair packet first.")
        if suspected_secret(data):
            flagged.append({"path": relative, "reason": "common credential pattern; entire file omitted"})
            continue
        total += len(data)
        files.append((relative, data, mode))
    names = {x[0] for x in files}
    if "package.json" not in names or not any(p.startswith("client/src/") for p in names):
        raise RuntimeError("Required package.json or frontend source is missing or credential-flagged; no ZIP was created. Provide a separately reviewed source packet.")
    if git("rev-parse", "HEAD").decode().strip() != head or git("status", "--porcelain=v1", "-z", "--untracked-files=all") != status_before:
        raise RuntimeError("Git state changed during collection; pause edits and retry.")
    for relative, data, mode in files:
        path = regular_path(root, relative)
        if path is None or read_bounded(path) != (data, mode):
            raise RuntimeError("Selected source changed during collection; pause edits and retry.")
    if (git("rev-parse", "HEAD").decode().strip() != head
            or git("status", "--porcelain=v1", "-z", "--untracked-files=all") != status_before
            or git("ls-files", "-z", "--cached", "--others", "--exclude-standard") != raw_paths):
        raise RuntimeError("Source inventory changed during final validation; pause edits and retry.")
    entries = [{"path": p, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest(), "mode": oct(m)} for p, b, m in files]
    inventory = json.dumps(entries, ensure_ascii=True, sort_keys=True, separators=(",", ":")).encode()
    now = datetime.now(timezone.utc)
    manifest = {
        "collector_version": COLLECTOR_VERSION,
        "purpose": "bounded code/build-resource handoff, not application acceptance or a certified release package",
        "created_utc": now.isoformat(), "head": head, "branch": branch,
        "collection": "current working bytes of selected tracked and nonignored untracked files, omitting credential-flagged files in full",
        "entries": entries, "selected_missing_files": missing, "excluded_file_count": len(excluded),
        "credential_flagged_files": flagged, "credential_flagged_file_count": len(flagged),
        "required_build_inputs_not_collected": sorted(BUILD_FILES - names),
        "operational_state_files_not_collected": sorted(OPERATIONAL_STATE_FILES),
        "required_local_vendor_source_present": any(p.startswith("vendor/braces/") and PurePosixPath(p).suffix.casefold() in CODE_EXTENSIONS for p in names),
        "exclusion_policy": "Positive code/config/evidence scope; credential/dependency/build/runtime/archive paths denied. Excluded filenames not disclosed.",
        "inventory_sha256": hashlib.sha256(inventory).hexdigest(),
        "inventory_algorithm": "SHA-256 of ASCII canonical JSON entries, sorted by path; keys sorted; separators comma/colon",
        "limits": ["Working-file collection with change rechecks is best-effort, not an atomic filesystem snapshot",
                   "Does not reproduce a previously reported candidate fingerprint",
                   "Ignored files are not collected; intended ignored source needs separate explicit review",
                   "Static build resources are included by explicit positive scope; arbitrary runtime/customer JSON and database dumps are not collected",
                   "Mutable publishing state is deliberately excluded; run its tests in the existing project and share sanitized output, or provide separately reviewed non-sensitive fixtures",
                   "Unselected assets, code, data fixtures and configuration may still be needed; build-input presence is not runtime closure",
                   "Credential-flagged files are omitted in full; this partial packet cannot qualify omitted scripts or code",
                   "Common-secret checks cannot certify absence of all credentials/private content",
                   "No application tests, provider access or deployment performed"],
    }
    archive = root / ("MMHB_Source_Handoff_" + now.strftime("%Y%m%dT%H%M%S%fZ_") + head[:7] + ".zip")
    created = False
    try:
        with archive.open("x+b") as handle:
            created = True
            archive_identity = os.fstat(handle.fileno())
            os.fchmod(handle.fileno(), 0o600)
            with zipfile.ZipFile(handle, "w", compression=zipfile.ZIP_DEFLATED) as z:
                for relative, data, mode in files:
                    info = zipfile.ZipInfo("source/" + relative)
                    info.create_system = 3
                    info.external_attr = (stat.S_IFREG | mode) << 16
                    info.compress_type = zipfile.ZIP_DEFLATED
                    z.writestr(info, data)
                z.writestr("SOURCE_HANDOFF.json", json.dumps(manifest, ensure_ascii=True, indent=2) + "\n")
            handle.seek(0)
            with zipfile.ZipFile(handle) as z:
                if z.testzip() is not None or set(z.namelist()) != {"source/" + p for p in names} | {"SOURCE_HANDOFF.json"}:
                    raise RuntimeError("ZIP validation failed.")
    except Exception:
        if created and archive.exists():
            current = archive.lstat()
            if (current.st_dev, current.st_ino) == (archive_identity.st_dev, archive_identity.st_ino):
                archive.unlink()
        raise
    print("MMHB source handoff helper v" + str(COLLECTOR_VERSION))
    print("Created: " + archive.name)
    print("Source files: " + str(len(files)) + "; bytes: " + str(total))
    print("Credential-flagged files omitted: " + str(len(flagged)) + "; paths only recorded in SOURCE_HANDOFF.json")
    print("Latest Weekly Reflection ledger: " + ("included" if "docs/weekly-retry-and-late-response-continuation.md" in names else "MISSING; provide it separately"))
    print("Review the included files locally, download this ZIP, and attach it in ChatGPT.")
    print("Source, Git history, installed dependencies, databases and deployments were not modified.")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, subprocess.TimeoutExpired, UnicodeError) as exc:
        print("STOP: " + str(exc), file=sys.stderr)
        sys.exit(1)
