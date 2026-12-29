#!/usr/bin/env bash
# Undo MyMentalHealthBuddy patch #3b.
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback3b.sh
# Restores the changed files from the newest backup in .mmhb-patch3b-backup/
# (or the backup folder you name: bash rollback3b.sh .mmhb-patch3b-backup/20261229-120000-1234),
# and removes the 2 files the patch added. Patches #1, #2 and the Replit Agent's work stay.
# Never touches the database, secrets, Replit AI, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(server/routes/billing.mjs server/services/email.mjs server/app.mjs client/public/sitemap.xml client/src/App.jsx client/src/main.jsx client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx client/src/config/featureAccess.js)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-patch3b-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No patch #3b backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}"; do
  cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"
done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi
rm -f .mmhb-patch3b-backup/LATEST

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed copy (it may have been edited before patch #3b)."; FAIL=1; }
done <<'SUMS'
4136a8ec20561e1842fa088c891bbff42f10592567389e358bcc891f310ea77d  server/routes/billing.mjs
b26e6ee2a7952c95a3cad51a44e082b2de3bec79ae84ff98341c83fbd6ed952c  server/services/email.mjs
3cff7052310d5422964599b755a689e2f9df9b76ae48adcd48cb9f674021b6d6  server/app.mjs
c382c8522ee04b36f9198f45c03884204383a5aa68e3b8b9c08c98e5371068ce  client/public/sitemap.xml
3729b9010f2f1b3c613a571c23a94963768814fab5c7903c45751526906bd7db  client/src/App.jsx
9674669a5c4fcd420f4152cbe6165403244083449ef95a99b4ccad14d066f725  client/src/main.jsx
ed929825583c1c80c72ec4059f6bca61f621bc865e4b7e4aa90fbbe012a2c1fc  client/src/pages/Pricing.jsx
a93b57b30a89d477175c8f81237302d5560cf0b8954ec841537d2c6878b68c96  client/src/pages/account/Billing.jsx
ddc19f45d5b3a8c9783304b6b929fb1ff417df1bb8cc89c3f7e3490d88544c5c  client/src/sections/PricingFAQ.jsx
b31f96d21462ca893b4ce7de6bee7c699d9003b0fa26c547a981f4f28bd0d665  client/src/config/featureAccess.js
SUMS
[ -e client/src/pages/PageNotFound.jsx ] && stop "client/src/pages/PageNotFound.jsx is still there."

for f in server/routes/billing.mjs server/services/email.mjs server/app.mjs; do
  node --check "$f" >/dev/null 2>&1 || echo "  NOTE: $f fails a syntax check after restore."
done

echo
if [ "$FAIL" = 0 ]; then echo "OK: patch #3b removed. Files match the reviewed copies."; else echo "OK: patch #3b removed (files restored from $BK)."; fi
echo "If patch #3b was already published, republish to put the previous version back live."
