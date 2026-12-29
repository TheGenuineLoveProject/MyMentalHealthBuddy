#!/usr/bin/env bash
# MyMentalHealthBuddy patch #5: honest plan wording + pricing layout.
# - Pricing cards, the Free-vs-Pro table, /account/billing, the pricing FAQ, the Pro welcome and
#   cancel emails, and the server Pro feature list now promise only what Pro really adds today:
#   unlimited AI companion messages (Free has 3 a day). Free also lists guided journaling.
# - /premium (sample charts + a separate Stripe pricing table) now redirects to /pricing.
# - Removes the faint horizontal band on /pricing: the fixed decorative .lumi-ambient-scene layer
#   got a card shadow from the global [class*=lumi i] rule; it now has no shadow/border/fill.
# - Pricing grid is at most 2 columns (Free + Pro); Elite "Coming soon" gets its own full-width row.
#
# Run in the Replit Shell of the "MyMentalHealthBuddy" app:
#   cd /home/runner/workspace && bash apply5.sh
#
# Checks the 7 target files (sha256 of copies read fresh from the workspace on Dec 29 ~1:15 PM PT,
# after patch #4; the authoritative check is that every changed spot still matches), backs them up
# to .mmhb-patch5-backup/<time>/, applies the patch (7 files changed, none added), syntax-checks the
# server files, runs the chat quota tests, and runs a Vite build into /tmp (not into dist/).
# Never: installs packages, touches the database, changes secrets or Stripe, calls Replit AI,
# or publishes.
# Prints OK at the end, or STOP with the reason (and puts the files back).
set -u

ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/App.jsx client/src/components/lumi/LumiPresenceLayer.css client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx server/routes/billing.mjs server/services/email.mjs)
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
grep -q "sendTrialEndingReminder" server/services/email.mjs || stop "Patch #4 is not applied yet. Apply it first. Nothing changed."
grep -q "grid-pricing-tiers" client/src/pages/Pricing.jsx && stop "Patch #5 is already applied. Nothing changed."

if command -v git >/dev/null 2>&1 && git rev-parse HEAD >/dev/null 2>&1; then
  echo "Git HEAD is $(git rev-parse --short HEAD)."
fi

TMP=$(mktemp -d)
PATCH="$TMP/mmhb-patch5.patch"
sed -n '/^__PATCH_BASE64_BELOW__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > "$PATCH" 2>/dev/null
[ -s "$PATCH" ] || stop "Could not unpack the embedded patch. Re-download apply5.sh and try again."

echo "Checking the 7 files that will change..."
MISMATCH=0
while read -r sum file; do
  [ -f "$file" ] || stop "Missing file: $file. Nothing changed."
  now=$(sha256sum "$file" | cut -d' ' -f1)
  if [ "$now" = "$sum" ]; then echo "  ok        $file"; else echo "  DIFFERENT $file"; MISMATCH=1; fi
done <<'SUMS'
914ebbcaaf0ac92cc2e2b5e4377ace96a49c76205943c8661fa593c986ba01bb  client/src/App.jsx
8ed0bc17856e87f383e18e7a64b2c3ad2139bccbaf2349d981d2df43ae9e134f  client/src/components/lumi/LumiPresenceLayer.css
7083b4277055a68c16735e3bf1202ab8e4e7c56fc295db262b335550c49bb8b3  client/src/pages/Pricing.jsx
2d973c1da8eb1e0550ae4421523542a9d586c0faaef2ef82c2f89688665a65e5  client/src/pages/account/Billing.jsx
72a2e38398386508fc9f9ca2db674c43d7ee111fc683290f666ff05ca444c773  client/src/sections/PricingFAQ.jsx
1b475d4321bcbe65b2a6798cffc02ef7cfb5d075aca1ec525c7134176ee76685  server/routes/billing.mjs
93296a272d8ca164857a1d5c4a36baf8422aa4bdef6b322124575d0a193a1d29  server/services/email.mjs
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

BK=".mmhb-patch5-backup/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$BK" || stop "Could not create the backup folder. Nothing changed."
for f in "${MODIFIED[@]}"; do
  mkdir -p "$BK/$(dirname "$f")" && cp -p "$f" "$BK/$f" || { rm -rf "$BK"; BK=""; stop "Backup of $f failed. Nothing changed."; }
done
echo "$BK" > .mmhb-patch5-backup/LATEST
echo "Backed up the originals to $BK"

if command -v git >/dev/null 2>&1; then git apply --whitespace=nowarn "$PATCH"; else patch -p1 --forward -s < "$PATCH"; fi \
  || { restore; stop "Applying the patch failed. Files restored."; }
echo "Patch applied (7 files changed)."

BAD=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed result (expected when it differed before)."; BAD=1; }
done <<'SUMS'
4520469ed39a6f99c693511c750309ba5f031f01666b693fea91267c7c03bc4f  client/src/App.jsx
df7a063b3fcdc654ed8667f2409b86ae447e36f58a31b7c069759f79e210665f  client/src/components/lumi/LumiPresenceLayer.css
39606436aa065cb87f1152341c99b9ebac0e0848c6d9e9087273850968daacec  client/src/pages/Pricing.jsx
f4d1bad1c2fd8100032720939ff23e69de1f502b4bee2fe8a2fe69113df2249e  client/src/pages/account/Billing.jsx
e9cb61d01a64abadaff6c77b71e009c156c7a94f793c6b3549b6e91027af6b5c  client/src/sections/PricingFAQ.jsx
101cdb7e49999a98545c5636ba3cb16c2d2a87ff8a4440efc4cd905bac74e7ca  server/routes/billing.mjs
dce8fe8c6ccd123b470f1a1806c05424481f50a7d9c7b47b51152b7d1e5a3b60  server/services/email.mjs
SUMS
if [ "$BAD" = 1 ] && [ "$MISMATCH" = 0 ]; then restore; stop "The patched files are not what was reviewed. Files restored."; fi

for f in server/routes/billing.mjs server/services/email.mjs; do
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
  if NODE_OPTIONS=--max-old-space-size=4096 node_modules/.bin/vite build --outDir /tmp/mmhb-patch5-build --emptyOutDir > "$TMP/build.log" 2>&1; then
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
echo "Pro is now described only as: unlimited AI companion messages + everything in Free."
echo "/premium now redirects to /pricing. The faint band on /pricing (Lumi ambient layer shadow) is removed."
echo "No routes were added, so scripts/generate-spa-paths.mjs does not need to be re-run."
echo
echo "OK: patch #5 applied. Not published yet. To undo: bash rollback5.sh"
exit 0

__PATCH_BASE64_BELOW__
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
