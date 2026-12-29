#!/usr/bin/env bash
# Undo MyMentalHealthBuddy patch #4.
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback4.sh
# Restores the changed files from the newest backup in .mmhb-patch4-backup/
# (or the backup folder you name: bash rollback4.sh .mmhb-patch4-backup/20261229-120000-1234).
# Patches #1, #2, #3b and the Replit Agent's work stay.
# Never touches the database, secrets, Replit AI, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/legal/AutoRenewDisclosure.tsx client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx server/routes/billing.mjs server/routes/feed.mjs server/routes/webhook.mjs server/services/email.mjs server/tests/chatQuota.test.mjs server/utils/chatQuota.mjs)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-patch4-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No patch #4 backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}"; do
  cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"
done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi
rm -f .mmhb-patch4-backup/LATEST

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed copy (it may have been edited before patch #4)."; FAIL=1; }
done <<'SUMS'
e4a5d69a5008782f7b26b1e7a1242849006014232ba99a7250baeac41659e89f  client/src/legal/AutoRenewDisclosure.tsx
c7b266f4725bcf291e8722df8b72d182aaa36d7459d591fb605a6fddf94ea223  client/src/pages/Pricing.jsx
e7827cb4408eec3676825281d0f29e4451f35f329e3bb3bc486793b227dafc66  client/src/pages/account/Billing.jsx
da3d4451b68b37317025f91e72a148a9240e4c85eec5b8f73bb7461064fac935  client/src/sections/PricingFAQ.jsx
bdd400673d2289d00c9eb4a1fca8b4975515788f702e888654110b29842152f4  server/routes/billing.mjs
f318c15a8fb459518905ec80382a38e58063c0105c48caa9729df165ad96a7ba  server/routes/feed.mjs
b88f3d4ec4d6dc80db7565242053396835b085fd5011619be1163e119ceecdc7  server/routes/webhook.mjs
bab4d2df10ae552109f02c71761eca4df8e39c3380b7fec69be3ca602bc2386d  server/services/email.mjs
9961eb6c67dccf3f4f2ee759fc967b0f0db5d13e07d549a2b705548d19edcca5  server/tests/chatQuota.test.mjs
b74365d8a12693be3edbad1dc20fc802943829e39a76b0486c62be6e61630c66  server/utils/chatQuota.mjs
SUMS
grep -q "sendTrialEndingReminder" server/services/email.mjs && stop "server/services/email.mjs still has the patch #4 reminder."

for f in server/routes/billing.mjs server/routes/feed.mjs server/routes/webhook.mjs server/services/email.mjs server/utils/chatQuota.mjs; do
  node --check "$f" >/dev/null 2>&1 || echo "  NOTE: $f fails a syntax check after restore."
done

echo
if [ "$FAIL" = 0 ]; then echo "OK: patch #4 removed. Files match the reviewed copies."; else echo "OK: patch #4 removed (files restored from $BK)."; fi
echo "If patch #4 was already published, republish to put the previous version back live."
