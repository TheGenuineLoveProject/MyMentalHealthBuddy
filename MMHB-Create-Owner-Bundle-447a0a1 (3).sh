#!/bin/sh
set -eu

ROOT=/home/runner/workspace
EXPECTED_HEAD=447a0a15e002ad57eddbadb6e77cc231997ad171
EXPECTED_BRANCH=mmhb/deploy-ed35be885b6d
EXPECTED_BASE=ed35be885b6dd1d99d2a744455c67dbdd2970af1
OUTPUT=MMHB-Owner-Commits-447a0a1.bundle
TRACKED_PATCH=MMHB-Owner-Tracked-Changes-447a0a1.patch
TRACKED_MANIFEST=MMHB-Owner-Tracked-Changes-447a0a1.json
UNTRACKED_MANIFEST=MMHB-Owner-Untracked-447a0a1.json

cd "$ROOT"

actual_root=$(git rev-parse --show-toplevel)
[ "$(cd "$actual_root" && pwd -P)" = "$(pwd -P)" ] || {
  echo "OWNER_BUNDLE_STOPPED wrong project root"
  exit 1
}

actual_head=$(git rev-parse --verify HEAD)
[ "$actual_head" = "$EXPECTED_HEAD" ] || {
  echo "OWNER_BUNDLE_STOPPED checkout changed: $actual_head"
  exit 1
}

actual_branch=$(git symbolic-ref --quiet --short HEAD || true)
[ "$actual_branch" = "$EXPECTED_BRANCH" ] || {
  echo "OWNER_BUNDLE_STOPPED branch changed: ${actual_branch:-detached}"
  exit 1
}

git cat-file -e "$EXPECTED_BASE^{commit}" 2>/dev/null || {
  echo "OWNER_BUNDLE_STOPPED base commit unavailable"
  exit 1
}

git merge-base --is-ancestor "$EXPECTED_BASE" "$EXPECTED_HEAD" || {
  echo "OWNER_BUNDLE_STOPPED base is not an ancestor"
  exit 1
}

tracked_patch_temp=$(mktemp "$ROOT/.mmhb-owner-tracked-patch-XXXXXX")
trap 'rm -f "$tracked_patch_temp"' EXIT HUP INT TERM
git diff --binary --full-index HEAD -- > "$tracked_patch_temp"
chmod 600 "$tracked_patch_temp"
mv "$tracked_patch_temp" "$TRACKED_PATCH"
trap - EXIT HUP INT TERM

EXPECTED_HEAD="$EXPECTED_HEAD" \
EXPECTED_BRANCH="$EXPECTED_BRANCH" \
TRACKED_MANIFEST="$TRACKED_MANIFEST" \
node <<'MMHB_TRACKED_MANIFEST'
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const output = process.env.TRACKED_MANIFEST;
const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();
const raw = execFileSync('git', ['diff', '--name-only', '-z', 'HEAD', '--']);
const paths = raw.toString('utf8').split('\0').filter(Boolean).sort();
const entries = [];

for (const relative of paths) {
  let working = null;
  try {
    const stat = fs.lstatSync(relative);
    working = {
      type: stat.isFile() ? 'file'
        : stat.isDirectory() ? 'directory'
        : stat.isSymbolicLink() ? 'symlink'
        : 'other',
      bytes: stat.size
    };
    if (stat.isFile()) {
      working.sha256 = crypto.createHash('sha256')
        .update(fs.readFileSync(relative)).digest('hex');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  let headBlob = null;
  let indexBlob = null;
  try { headBlob = git('rev-parse', `HEAD:${relative}`); } catch {}
  try { indexBlob = git('rev-parse', `:${relative}`); } catch {}
  entries.push({path: relative, headBlob, indexBlob, working});
}

const manifest = {
  schema: 'MMHB_TRACKED_CHANGES_MANIFEST_V1',
  head: process.env.EXPECTED_HEAD,
  branch: process.env.EXPECTED_BRANCH,
  generatedAt: new Date().toISOString(),
  contentIncluded: false,
  patchIncludesContent: true,
  entries
};
const temporary = `${output}.tmp-${process.pid}`;
fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n', {
  mode: 0o600,
  flag: 'wx'
});
fs.renameSync(temporary, output);
MMHB_TRACKED_MANIFEST

if [ -e "$OUTPUT" ]; then
  git bundle verify "$OUTPUT" >/dev/null 2>&1 || {
    echo "OWNER_BUNDLE_STOPPED existing bundle is invalid"
    exit 1
  }
else
  temporary=$(mktemp "$ROOT/.mmhb-owner-bundle-XXXXXX")
  trap 'rm -f "$temporary"' EXIT HUP INT TERM
  git bundle create "$temporary" HEAD "^$EXPECTED_BASE"
  git bundle verify "$temporary" >/dev/null
  chmod 600 "$temporary"
  mv "$temporary" "$OUTPUT"
  trap - EXIT HUP INT TERM
fi

bundle_head=$(git bundle list-heads "$OUTPUT" | awk 'NR == 1 { print $1 }')
[ "$bundle_head" = "$EXPECTED_HEAD" ] || {
  echo "OWNER_BUNDLE_STOPPED bundle head mismatch: $bundle_head"
  exit 1
}

bundle_hash=$(sha256sum "$OUTPUT" | awk '{ print $1 }')
bundle_bytes=$(wc -c < "$OUTPUT" | tr -d ' ')
commit_count=$(git rev-list --count "$EXPECTED_BASE..$EXPECTED_HEAD")
tracked_patch_hash=$(sha256sum "$TRACKED_PATCH" | awk '{ print $1 }')
tracked_patch_bytes=$(wc -c < "$TRACKED_PATCH" | tr -d ' ')
tracked_manifest_hash=$(sha256sum "$TRACKED_MANIFEST" | awk '{ print $1 }')
tracked_manifest_bytes=$(wc -c < "$TRACKED_MANIFEST" | tr -d ' ')
tracked_count=$(node -e \
  "const m=require('./$TRACKED_MANIFEST'); console.log(m.entries.length)")

EXPECTED_HEAD="$EXPECTED_HEAD" \
EXPECTED_BRANCH="$EXPECTED_BRANCH" \
UNTRACKED_MANIFEST="$UNTRACKED_MANIFEST" \
node <<'MMHB_UNTRACKED_MANIFEST'
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const output = process.env.UNTRACKED_MANIFEST;
const raw = execFileSync('git', [
  'ls-files', '--others', '--exclude-standard', '-z'
]);
const paths = raw.toString('utf8').split('\0').filter(Boolean).sort();
const entries = [];

for (const relative of paths) {
  if (relative === output) continue;
  const stat = fs.lstatSync(relative);
  const type = stat.isFile() ? 'file'
    : stat.isDirectory() ? 'directory'
    : stat.isSymbolicLink() ? 'symlink'
    : 'other';
  const entry = {
    path: relative,
    type,
    bytes: stat.size,
    likelyGeneratedEvidence: /^MMHB-(Owner|Collect|Create)-/.test(relative)
  };
  if (stat.isFile()) {
    entry.sha256 = crypto.createHash('sha256')
      .update(fs.readFileSync(relative)).digest('hex');
  }
  entries.push(entry);
}

const manifest = {
  schema: 'MMHB_UNTRACKED_MANIFEST_V1',
  head: process.env.EXPECTED_HEAD,
  branch: process.env.EXPECTED_BRANCH,
  generatedAt: new Date().toISOString(),
  contentIncluded: false,
  entries
};
const temporary = `${output}.tmp-${process.pid}`;
fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n', {
  mode: 0o600,
  flag: 'wx'
});
fs.renameSync(temporary, output);
MMHB_UNTRACKED_MANIFEST

manifest_hash=$(sha256sum "$UNTRACKED_MANIFEST" | awk '{ print $1 }')
manifest_bytes=$(wc -c < "$UNTRACKED_MANIFEST" | tr -d ' ')
untracked_count=$(node -e \
  "const m=require('./$UNTRACKED_MANIFEST'); console.log(m.entries.length)")

printf '%s\n' \
  'OWNER_BUNDLE_READY' \
  "FILE=$OUTPUT" \
  "HEAD=$EXPECTED_HEAD" \
  "BRANCH=$EXPECTED_BRANCH" \
  "BASE=$EXPECTED_BASE" \
  "COMMITS=$commit_count" \
  "BYTES=$bundle_bytes" \
  "SHA256=$bundle_hash" \
  "TRACKED_PATCH=$TRACKED_PATCH" \
  "TRACKED_COUNT=$tracked_count" \
  "TRACKED_PATCH_BYTES=$tracked_patch_bytes" \
  "TRACKED_PATCH_SHA256=$tracked_patch_hash" \
  "TRACKED_MANIFEST=$TRACKED_MANIFEST" \
  "TRACKED_MANIFEST_BYTES=$tracked_manifest_bytes" \
  "TRACKED_MANIFEST_SHA256=$tracked_manifest_hash" \
  "UNTRACKED_MANIFEST=$UNTRACKED_MANIFEST" \
  "UNTRACKED_COUNT=$untracked_count" \
  "UNTRACKED_MANIFEST_BYTES=$manifest_bytes" \
  "UNTRACKED_MANIFEST_SHA256=$manifest_hash"
