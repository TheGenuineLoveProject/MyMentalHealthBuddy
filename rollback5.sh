#!/usr/bin/env bash
# Undo MyMentalHealthBuddy patch #5.
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback5.sh
# Restores the changed files from the newest backup in .mmhb-patch5-backup/
# (or the backup folder you name: bash rollback5.sh .mmhb-patch5-backup/20261229-120000-1234).
# Patches #1-#4 and the Replit Agent's work stay.
# Never touches the database, secrets, Replit AI, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/App.jsx client/src/components/lumi/LumiPresenceLayer.css client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx server/routes/billing.mjs server/services/email.mjs)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-patch5-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No patch #5 backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}"; do
  cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"
done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi
rm -f .mmhb-patch5-backup/LATEST

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed copy (it may have been edited before patch #5)."; FAIL=1; }
done <<'SUMS'
914ebbcaaf0ac92cc2e2b5e4377ace96a49c76205943c8661fa593c986ba01bb  client/src/App.jsx
8ed0bc17856e87f383e18e7a64b2c3ad2139bccbaf2349d981d2df43ae9e134f  client/src/components/lumi/LumiPresenceLayer.css
7083b4277055a68c16735e3bf1202ab8e4e7c56fc295db262b335550c49bb8b3  client/src/pages/Pricing.jsx
2d973c1da8eb1e0550ae4421523542a9d586c0faaef2ef82c2f89688665a65e5  client/src/pages/account/Billing.jsx
72a2e38398386508fc9f9ca2db674c43d7ee111fc683290f666ff05ca444c773  client/src/sections/PricingFAQ.jsx
1b475d4321bcbe65b2a6798cffc02ef7cfb5d075aca1ec525c7134176ee76685  server/routes/billing.mjs
93296a272d8ca164857a1d5c4a36baf8422aa4bdef6b322124575d0a193a1d29  server/services/email.mjs
SUMS
grep -q "grid-pricing-tiers" client/src/pages/Pricing.jsx && stop "client/src/pages/Pricing.jsx still has the patch #5 change."

for f in server/routes/billing.mjs server/services/email.mjs; do
  node --check "$f" >/dev/null 2>&1 || echo "  NOTE: $f fails a syntax check after restore."
done

echo
if [ "$FAIL" = 0 ]; then echo "OK: patch #5 removed. Files match the reviewed copies."; else echo "OK: patch #5 removed (files restored from $BK)."; fi
echo "If patch #5 was already published, republish to put the previous version back live."
