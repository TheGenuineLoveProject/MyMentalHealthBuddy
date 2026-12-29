#!/usr/bin/env bash
# Undo the MyMentalHealthBuddy launch patch.
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback.sh
# Restores the 10 changed files from the newest backup in .mmhb-launch-backup/
# (or the backup folder you name: bash rollback.sh .mmhb-launch-backup/20261229-101500),
# and removes the 4 files the patch added. Never touches the database, secrets, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/index.html client/src/App.jsx client/src/components/navigation/SEOContentDiscoveryRail.jsx client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/pages/Upgrade.jsx client/src/pages/Terms.tsx client/src/pages/Privacy.jsx client/src/pages/help/RefundHelp.jsx server/routes/billing.mjs)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-launch-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No launch-patch backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}"; do cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"; done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi
rmdir client/src/legal 2>/dev/null || true

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed original (it may have been edited before the patch)."; FAIL=1; }
done <<'SUMS'
1a9a0f01f9eea14b4d182a0ae0990a5ba206cd10fec1e6ee851f213a21b13b98  client/index.html
3397e14e963a678eb92c26700e698a673703224b05e2553b889749df5d7ab692  client/src/App.jsx
5183b8cdce150e6615cb9cf455921fa6aa2ec0f13d05c5c3c77cc9c21aa55fea  client/src/components/navigation/SEOContentDiscoveryRail.jsx
5282d57ae340c93f7d97abfd1f149c4d96701c685dffbdda4938c579791196d0  client/src/pages/Pricing.jsx
309a8f734d6b64c7eb784dfaa9fc0f14802f6227f70ea1bdac9c0886cb048795  client/src/pages/account/Billing.jsx
eb66fce408e98fb8cb025c5dfa635315cfd805ed9d51039853f705cd46967771  client/src/pages/Upgrade.jsx
40f73f2e221930c7d9902adba0b5204501108d9c531d18643409ee70c3d36802  client/src/pages/Terms.tsx
b802cc70c831427bf51a672a4c87e7aea51fa786952251b40650c6618bb7ba7e  client/src/pages/Privacy.jsx
d3c311e6f825388092a0d07f264fcd2e81b092472cdefe2211c753c05f4413ad  client/src/pages/help/RefundHelp.jsx
8c583a5032168d896598e69af2f4fa1f4501c0fe27c3a9b5679e8942dfb3714b  server/routes/billing.mjs
SUMS
[ -e client/src/config/launchFlags.ts ] && stop "client/src/config/launchFlags.ts is still there."

echo
if [ "$FAIL" = 0 ]; then echo "OK: launch patch removed. Files match the reviewed originals."; else echo "OK: launch patch removed (files restored from $BK)."; fi
echo "If the patched version was already published, republish to put the old version back live."
