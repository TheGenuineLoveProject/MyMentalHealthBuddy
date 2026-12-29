#!/usr/bin/env bash
(
  set -euo pipefail
  cd /home/runner/workspace || exit 1
  command python3 -I -S -B - <<'PY'
import hashlib, json, os, re, stat, sys
from pathlib import Path

# Read metadata only. Never run npm, pnpm, project code or build commands.
r = {"commandId": "MMHB_READONLY_LOCK_CONFIG", "status": "STOPPED",
     "sourceWrites": 0, "packagesInstalled": 0, "buildRun": False,
     "deployed": False, "nextAction": "STOP_AND_REVIEW"}
gate = "PYTHON_TOML_SUPPORT"
try:
    import tomllib
    root = Path("/home/runner/workspace")
    gate = "WORKSPACE_IDENTITY"
    if Path.cwd() != root:
        raise ValueError()
    pins = {
        "package.json": "0871fdd98163a0c00a7aec2e7c09cbaaed809d4d1a75f032909dd39d6640bb66",
        "package-lock.json": "8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254",
        "pnpm-lock.yaml": "b58e4fb8a51729510d224be88eea4f4807d26cb3f3295f94d15c6750e145947f",
        ".replit": "3f29c35cda71ef88d4160a2823eaa278febcb7b6f981ddf73ee406f1108c6ce2",
        "client/postcss.config.js": "c14012cb0c28be42b5f7f84ff408983939df2597d4037c5409ee47814fc17b10"
    }
    def read_file(name):
        p = root / name
        if not os.path.lexists(p):
            return None
        if not p.resolve().is_relative_to(root):
            raise ValueError()
        fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as f:
            if not stat.S_ISREG(os.fstat(f.fileno()).st_mode):
                raise ValueError()
            data = f.read(4 * 1024 * 1024 + 1)
        if len(data) > 4 * 1024 * 1024:
            raise ValueError()
        return data
    def digest(data):
        return hashlib.sha256(data).hexdigest() if data is not None else None
    def value_hash(value):
        return digest(json.dumps(value, sort_keys=True, separators=(",", ":")).encode())

    gate = "METADATA_READ"
    names = list(pins) + ["node_modules/.modules.yaml", "node_modules/.pnpm/lock.yaml"]
    before = {name: read_file(name) for name in names}
    gate = "PACKAGE_IDENTITY"
    package = json.loads(before["package.json"])
    if package.get("name") != "mymentalhealthbuddy":
        raise ValueError()
    r["files"] = {name: {"sha256": digest(before[name]),
        "matchesReviewed": digest(before[name]) == pin} for name, pin in pins.items()}
    manager = package.get("packageManager")
    r["declaredPackageManager"] = manager if manager is None or (
        isinstance(manager, str) and re.fullmatch(r"(?:npm|pnpm|yarn)@\d+\.\d+\.\d+", manager)
    ) else "UNREVIEWED_VALUE_NOT_PRINTED"
    gate = "NPM_LOCK_METADATA"
    lock = json.loads(before["package-lock.json"])
    r["npmLockVersion"] = lock.get("lockfileVersion") if type(lock.get("lockfileVersion")) is int else "NOT_IDENTIFIED"
    version = lock.get("packages", {}).get("node_modules/autoprefixer", {}).get("version")
    r["npmAutoprefixer"] = version if isinstance(version, str) and re.fullmatch(
        r"\d+\.\d+\.\d+", version) else "NOT_IDENTIFIED"
    r["pnpmAutoprefixer"] = "10.6.1(postcss@8.5.29)" if (
        r["files"]["pnpm-lock.yaml"]["matchesReviewed"]
    ) else "NOT_INFERRED_FROM_CHANGED_OR_MISSING_LOCK"
    gate = "INSTALLED_PNPM_METADATA"
    modules = (before["node_modules/.modules.yaml"] or b"").decode("utf-8")
    matches = re.findall(r"(?m)^packageManager: ['\"]?(pnpm@\d+\.\d+\.\d+)['\"]?\s*$", modules)
    r["installedManagerMarker"] = matches[0] if len(matches) == 1 else "NOT_IDENTIFIED"
    installed_lock = before["node_modules/.pnpm/lock.yaml"]
    r["installedPnpmLockSha256"] = digest(installed_lock)
    r["installedPnpmLockEqualsRoot"] = (installed_lock == before["pnpm-lock.yaml"]
        if installed_lock is not None and before["pnpm-lock.yaml"] is not None else None)
    gate = "REPLIT_CONFIG_METADATA"
    config = tomllib.loads(before[".replit"].decode("utf-8"))
    deployment = config.get("deployment", {})
    r["deploymentBuildMatchesReviewed"] = value_hash(deployment.get("build")) == (
        "08ef2df93fae2c38ef881af1177ba42fce2ceccf2046301ec30ecfac1e0d4712")
    r["deploymentRunMatchesReviewed"] = value_hash(deployment.get("run")) == (
        "6dbcb6dcb7766bcb0c358fd5a66c461d4b063bd5acea204b7a37cc959789afec")
    r["configPresenceOnly"] = {name: os.path.lexists(root / name) for name in (
        ".npmrc", "npm-shrinkwrap.json", "pnpm-workspace.yaml", ".pnpmfile.cjs")}
    gate = "WATCHED_METADATA_STABILITY"
    r["watchedMetadataUnchanged"] = all(read_file(name) == data for name, data in before.items())
    if not r["watchedMetadataUnchanged"]:
        raise ValueError()
    r["status"] = "READ_ONLY_METADATA_CAPTURED"
except Exception as exc:
    r["failedGate"] = gate
    r["errorType"] = type(exc).__name__
print("RESULT=" + json.dumps(r, separators=(",", ":")))
sys.exit(0 if r["status"] == "READ_ONLY_METADATA_CAPTURED" else 2)
PY
)
