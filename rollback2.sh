#!/usr/bin/env bash
# Undo MyMentalHealthBuddy patch #2.
# Run in the Replit Shell:  cd /home/runner/workspace && bash rollback2.sh
# Restores the changed files from the newest backup in .mmhb-patch2-backup/
# (or the backup folder you name: bash rollback2.sh .mmhb-patch2-backup/20261229-120000-1234),
# and removes the file the patch added. Patch #1 stays in place.
# Never touches the database, secrets, Replit AI, or publishing.
set -u
ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/content/routes/marketingRoutes.js client/index.html client/src/App.jsx client/src/routes/AliasRedirectRoutes.jsx client/src/pages/CrisisResources.jsx client/src/pages/SafetyCenter.jsx client/src/components/CrisisStabilizer.jsx client/src/lib/safety.ts client/src/pages/dashboard/Overview.jsx client/src/config/featureAccess.js server/routes/billing.mjs server/routes/webhook.mjs server/services/email.mjs server/ai/provider.mjs client/src/legal/AutoRenewDisclosure.tsx client/src/pages/Pricing.jsx client/src/pages/Upgrade.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx client/src/pages/HealingLibraryPage.jsx client/src/content/learn.js client/src/pages/LearnDetail.jsx)
EXTRA=(client/src/content/routes.js)
stop() { echo; echo "STOP: $*"; exit 1; }

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found."
BK="${1:-$(cat .mmhb-patch2-backup/LATEST 2>/dev/null)}"
[ -n "$BK" ] && [ -d "$BK" ] || stop "No patch #2 backup found, so there is nothing to undo."
for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] || stop "Backup is missing $f. Nothing changed."; done

for f in "${MODIFIED[@]}" "${EXTRA[@]}"; do
  [ -f "$BK/$f" ] || continue
  cp -p "$BK/$f" "$f" || stop "Could not restore $f."; echo "  restored $f"
done
if [ -f "$BK/created-files.txt" ]; then
  while read -r f; do [ -n "$f" ] && rm -f "$f" && echo "  removed  $f"; done < "$BK/created-files.txt"
fi

FAIL=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed copy (it may have been edited before patch #2)."; FAIL=1; }
done <<'SUMS'
2696d01b3bf87be9addf195d843dd66054838dd1b7cab2048b5c75b23248e9ae  client/src/content/routes/marketingRoutes.js
9d5da183a0d9bdb0e2e14363d9f39194a431800f0e9414fa43f0261b6da8d7dd  client/index.html
da910a458ab5d7fba7a8ef76b9dfe748c5b78a748204d437f32abeff504763fd  client/src/App.jsx
ce5d6ea65b2405efc9641f296d76c079dfb92aa78457a1887d761f49b3f7c497  client/src/routes/AliasRedirectRoutes.jsx
c4595d77cddeb6572a8527e107c58ccb0b070341528eaedd544508eb6ef6e0a3  client/src/pages/CrisisResources.jsx
45c781b803abf47b442a8315dd4f9330853d6424e6936347951108146299f273  client/src/pages/SafetyCenter.jsx
9f12ba7f17de09883d38d87bf8be74c02cd6de89bf74737949b5800e5fb01f2a  client/src/components/CrisisStabilizer.jsx
09085446096afccb64b7c252cebe26288259b92a1a2d116ee7aa7f3688193e89  client/src/lib/safety.ts
b1613437b6c550e51a79d196699e7c262e9f7036a5a7b5c1b12473ede8eaf76b  client/src/pages/dashboard/Overview.jsx
ffeed761dff81b37b881f77041315f7e60f542d5fba6cbc0916bc24de8bff16c  client/src/config/featureAccess.js
b3b89304ddcb02af5f5780d66bbf60554895ecd2a953d54dba7fcc201749b177  server/routes/billing.mjs
5f09d685e57e53a79e959e650b8e2b6a60abda89e1b089e07ad6a16672095ba7  server/routes/webhook.mjs
815fba3d724995e1f809f861be476b32facbad298b99bae1284bb225804929df  server/services/email.mjs
8db4a9ae6c46a1118275b1db601495905bbdd0850e92f26fc5aa0257e9370860  server/ai/provider.mjs
a861fe9adc0bc058944d3d42b64d2ed0ad936abccc054411294efc9fcb0a0770  client/src/legal/AutoRenewDisclosure.tsx
bea8bfe865ad8d06b436bed989eaeda2877108f230336335e9a788a12219b4c0  client/src/pages/Pricing.jsx
17f484eb490f9aa2f21a3d46b3d576deb736e9a2845584b8792aac19bbade977  client/src/pages/Upgrade.jsx
21ac4d9627947b5ffe5cfaaa3811c2e550aaf28b21fb5fa512afa583fbc403ca  client/src/pages/account/Billing.jsx
b84220eb59c8140d0f5eaa06fed40b3b529323bb086d319ff239e08258db1671  client/src/sections/PricingFAQ.jsx
3ee1afe26d7ac98299e614daaff82c4dd564aa4e1faa86ed51eb7153413c59a9  client/src/pages/HealingLibraryPage.jsx
5ce4c9c53fa2a5234e2f97aacc96fa4f8ec53db44103b8031a250a27c68490ac  client/src/content/learn.js
b248c945220dc408a4a2bdc05bcf3824d2185e0e415713ae3bd13e52b46ed45b  client/src/pages/LearnDetail.jsx
SUMS
[ -e client/src/config/promo.js ] && stop "client/src/config/promo.js is still there."

for f in server/routes/billing.mjs server/routes/webhook.mjs server/services/email.mjs server/ai/provider.mjs; do
  node --check "$f" >/dev/null 2>&1 || echo "  NOTE: $f fails a syntax check after restore."
done

echo
if [ "$FAIL" = 0 ]; then echo "OK: patch #2 removed. Files match the reviewed copies (patch #1 state)."; else echo "OK: patch #2 removed (files restored from $BK)."; fi
echo "If patch #2 was already published, republish to put the previous version back live."
