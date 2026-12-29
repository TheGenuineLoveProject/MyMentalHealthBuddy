#!/usr/bin/env bash
# Undo MyMentalHealthBuddy patch #6 (Wellness Library, PDF guides, books).
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback6.sh
# Restores the changed files from the newest backup in .mmhb-patch6-backup/
# (or the backup folder you name: bash rollback6.sh .mmhb-patch6-backup/20261229-150000-1234)
# and removes the files patch #6 added. Patches #1-#5 and the Replit Agent's work stay.
# Never touches the database, secrets, Replit AI, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/App.jsx client/src/routes/lazyRoutes.jsx client/src/pages/LearnHub.jsx client/public/sitemap.xml server/spaPaths.generated.mjs)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-patch6-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No patch #6 backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}"; do
  cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"
done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi
rmdir client/public/files/guides client/public/files client/src/components/learn 2>/dev/null || true
rm -f .mmhb-patch6-backup/LATEST

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed copy (it may have been edited before patch #6)."; FAIL=1; }
done <<'SUMS'
4520469ed39a6f99c693511c750309ba5f031f01666b693fea91267c7c03bc4f  client/src/App.jsx
7237bca77f9356673cba52b8e12327073c2d59d92256778163b199e9ac500198  client/src/routes/lazyRoutes.jsx
cae5fc944366accf1d196ef4a9477a403082b276da75b5a5a13945aefd11a387  client/src/pages/LearnHub.jsx
9c4f0039e7d07fbf33d091f5a1d45571ae8dd21e9eba15359c78cc83356c704e  client/public/sitemap.xml
7d5cc220d25a268db1b938d09056fdebcaeafda0811f9fdc39cac618f8c0fffd  server/spaPaths.generated.mjs
SUMS
[ -e client/src/content/library.js ] && stop "client/src/content/library.js is still there."
grep -q "LearnLibraryIndex" client/src/App.jsx && stop "client/src/App.jsx still has the patch #6 routes."
node --check server/spaPaths.generated.mjs >/dev/null 2>&1 || echo "  NOTE: server/spaPaths.generated.mjs fails a syntax check after restore."

echo
if [ "$FAIL" = 0 ]; then echo "OK: patch #6 removed. Files match the reviewed copies."; else echo "OK: patch #6 removed (files restored from $BK)."; fi
echo "If patch #6 was already published, republish to put the previous version back live."
