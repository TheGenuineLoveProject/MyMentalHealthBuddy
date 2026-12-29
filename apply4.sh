#!/usr/bin/env bash
# MyMentalHealthBuddy patch #4.
# Pricing-view beacon sends the existing CSRF token, leftover genuineloveproject.com links
# point to www.mymentalhealthbuddy.com, guests default to 3 AI messages/day (same as Free),
# and the opt-in Pro free period is limited to 90-180 days (off by default), with the promo
# wording restored on Pricing, Billing, the FAQ and the auto-renewal notice, plus a
# trial-ending reminder email for the customer.subscription.trial_will_end webhook event.
#
# Run in the Replit Shell of the "MyMentalHealthBuddy" app:
#   cd /home/runner/workspace && bash apply4.sh
#
# Checks the 10 target files (sha256 of the copies read fresh from the workspace on Dec 29
# ~12:20 PM PT, after patch #3b; the authoritative check is that every changed spot still
# matches), backs them up to .mmhb-patch4-backup/<time>/, applies the patch (10 files changed),
# syntax-checks the server files, runs the chat quota tests, and runs a Vite build into /tmp
# (not into dist/).
# Never: installs packages, touches the database, changes secrets or Stripe, calls Replit AI,
# or publishes.
# Prints OK at the end, or STOP with the reason (and puts the files back).
set -u

ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/legal/AutoRenewDisclosure.tsx client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx server/routes/billing.mjs server/routes/feed.mjs server/routes/webhook.mjs server/services/email.mjs server/tests/chatQuota.test.mjs server/utils/chatQuota.mjs)
BK=""

stop() { echo; echo "STOP: $*"; exit 1; }

restore() {
  [ -n "$BK" ] || return 0
  echo "Restoring the original files from $BK ..."
  for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] && cp -p "$BK/$f" "$f"; done
}

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found. Run this in the MyMentalHealthBuddy Replit Shell."
[ -f server/app.mjs ] && [ -f client/src/App.jsx ] || stop "This does not look like the MyMentalHealthBuddy app folder."
[ -f client/src/config/promo.js ] || stop "Patch #2 is not applied yet. Apply it first. Nothing changed."
[ -f server/utils/spaPaths.mjs ] || stop "The Replit Agent's 404 change (server/utils/spaPaths.mjs) is missing. This patch is built on top of it. Nothing changed."
[ -f client/src/pages/PageNotFound.jsx ] || stop "Patch #3b is not applied yet (client/src/pages/PageNotFound.jsx is missing). Apply patch #3b first. Nothing changed."
[ -f server/utils/chatQuota.mjs ] || stop "The chat quota file (server/utils/chatQuota.mjs) is missing. Nothing changed."
grep -q "sendTrialEndingReminder" server/services/email.mjs && stop "Patch #4 is already applied (sendTrialEndingReminder exists). Nothing changed."

if command -v git >/dev/null 2>&1 && git rev-parse HEAD >/dev/null 2>&1; then
  echo "Git HEAD is $(git rev-parse --short HEAD)."
fi

TMP=$(mktemp -d)
PATCH="$TMP/mmhb-patch4.patch"
sed -n '/^__PATCH_BASE64_BELOW__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > "$PATCH" 2>/dev/null
[ -s "$PATCH" ] || stop "Could not unpack the embedded patch. Re-download apply4.sh and try again."

echo "Checking the 10 files that will change..."
MISMATCH=0
while read -r sum file; do
  [ -f "$file" ] || stop "Missing file: $file. Nothing changed."
  now=$(sha256sum "$file" | cut -d' ' -f1)
  if [ "$now" = "$sum" ]; then echo "  ok        $file"; else echo "  DIFFERENT $file"; MISMATCH=1; fi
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

apply_check() {
  if command -v git >/dev/null 2>&1; then git apply --check --whitespace=nowarn "$PATCH" 2>&1
  else patch -p1 --dry-run --forward -s < "$PATCH" 2>&1; fi
}
if ! CHECK_OUT=$(apply_check); then
  echo "$CHECK_OUT" | tail -20
  stop "The current files changed since they were reviewed, and the patch no longer fits. Nothing changed."
fi
if [ "$MISMATCH" = 1 ]; then
  echo "NOTE: some files differ from the reviewed copies, but every changed spot still matches exactly, so the patch fits."
fi

BK=".mmhb-patch4-backup/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$BK" || stop "Could not create the backup folder. Nothing changed."
for f in "${MODIFIED[@]}"; do
  mkdir -p "$BK/$(dirname "$f")" && cp -p "$f" "$BK/$f" || { rm -rf "$BK"; BK=""; stop "Backup of $f failed. Nothing changed."; }
done
echo "$BK" > .mmhb-patch4-backup/LATEST
echo "Backed up the originals to $BK"

if command -v git >/dev/null 2>&1; then git apply --whitespace=nowarn "$PATCH"; else patch -p1 --forward -s < "$PATCH"; fi \
  || { restore; stop "Applying the patch failed. Files restored."; }
echo "Patch applied (10 files changed)."

BAD=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed result (expected when it differed before)."; BAD=1; }
done <<'SUMS'
808ade59347082e0a6a0d94325e06df9e0ea08affbeaa5ad4f64e9509b74d89c  client/src/legal/AutoRenewDisclosure.tsx
7083b4277055a68c16735e3bf1202ab8e4e7c56fc295db262b335550c49bb8b3  client/src/pages/Pricing.jsx
2d973c1da8eb1e0550ae4421523542a9d586c0faaef2ef82c2f89688665a65e5  client/src/pages/account/Billing.jsx
72a2e38398386508fc9f9ca2db674c43d7ee111fc683290f666ff05ca444c773  client/src/sections/PricingFAQ.jsx
1b475d4321bcbe65b2a6798cffc02ef7cfb5d075aca1ec525c7134176ee76685  server/routes/billing.mjs
d5000ed3539e6ad669d14c932e2ed5c99cbc1d51f593643e03da22612b497d0c  server/routes/feed.mjs
caedc14735547c609e90ecd8376a44fe1a6dde90dc0afab560eb7ade57b2a7d9  server/routes/webhook.mjs
93296a272d8ca164857a1d5c4a36baf8422aa4bdef6b322124575d0a193a1d29  server/services/email.mjs
a2ff97a90fb1dcaed90ee13c171a992d45e0d87a02ea2605acce055921cf3f7d  server/tests/chatQuota.test.mjs
add47fe6820266cf38b92fdb69f3de25a1118852ea51e848cd601a11943eed3c  server/utils/chatQuota.mjs
SUMS
if [ "$BAD" = 1 ] && [ "$MISMATCH" = 0 ]; then restore; stop "The patched files are not what was reviewed. Files restored."; fi

for f in server/routes/billing.mjs server/routes/feed.mjs server/routes/webhook.mjs server/services/email.mjs server/utils/chatQuota.mjs; do
  node --check "$f" || { restore; stop "$f has a syntax error. Files restored."; }
done
echo "Server files syntax OK."
if [ -f server/tests/chatQuota.test.mjs ]; then
  if node --test server/tests/chatQuota.test.mjs > "$TMP/quota.log" 2>&1; then
    echo "Chat quota tests OK."
  else
    tail -30 "$TMP/quota.log"
    restore
    stop "The chat quota tests failed (log above). Files restored. Send this output to Lupe."
  fi
fi

if [ -x node_modules/.bin/vite ]; then
  echo "Running a test build into /tmp (takes a few minutes; the live site is not touched)..."
  if NODE_OPTIONS=--max-old-space-size=4096 node_modules/.bin/vite build --outDir /tmp/mmhb-patch4-build --emptyOutDir > "$TMP/build.log" 2>&1; then
    echo "Build OK."
  else
    tail -40 "$TMP/build.log"
    restore
    stop "The test build failed (log above). Files restored. Send this output to Lupe."
  fi
else
  echo "NOTE: Vite is not installed in node_modules, so the test build was skipped."
fi

echo
echo "Changed files:"
git status --short -- "${MODIFIED[@]}" 2>/dev/null || true
echo
echo "Pricing-view beacon now sends the existing CSRF token when there is no sign-in token. CSRF checks are unchanged."
echo "Guests: 3 AI messages/day by default (GUEST_DAILY_MESSAGE_LIMIT still overrides). Crisis replies stay available."
echo "Pro free period stays OFF. To turn it on later: first add customer.subscription.trial_will_end to the"
echo "  Stripe webhook endpoint's events, then set the Replit Secret PRO_TRIAL_DAYS=90 (90-180 allowed), then Republish."
echo "No routes were added, so scripts/generate-spa-paths.mjs does not need to be re-run."
echo
echo "OK: patch #4 applied. Not published yet. To undo: bash rollback4.sh"
exit 0

__PATCH_BASE64_BELOW__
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
PpouE8F1FAF4WNoIxwxMpkvI4V//j49ktFEAAA==
