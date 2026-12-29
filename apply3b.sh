#!/usr/bin/env bash
# MyMentalHealthBuddy patch #3b (patch #3 rebased onto Replit Agent commit cabb128c3).
# Elite "Coming soon", friendly Page-not-found (renders inside the server's new HTTP 404),
# optional consent-gated Umami analytics, billing email links, sitemap cleanup, and pricing
# copy that matches the enforced chat limits (Free 3 AI messages/day, Pro unlimited).
#
# Run in the Replit Shell of the "MyMentalHealthBuddy" app:
#   cd /home/runner/workspace && bash apply3b.sh
#
# Checks the 10 target files (sha256 of the copies read fresh on Dec 29 ~11:51 AM PT, after
# cabb128c3; the authoritative check is that every changed spot still matches), backs them up to
# .mmhb-patch3b-backup/<time>/, applies the patch (10 files changed, 2 added), syntax-checks the
# 3 server files, and runs a Vite build into /tmp (not into dist/).
# Never: installs packages, touches the database, changes secrets, calls Replit AI, or publishes.
# Prints OK at the end, or STOP with the reason (and puts the files back).
set -u

ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(server/routes/billing.mjs server/services/email.mjs server/app.mjs client/public/sitemap.xml client/src/App.jsx client/src/main.jsx client/src/pages/Pricing.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx client/src/config/featureAccess.js)
CREATED=(client/src/pages/PageNotFound.jsx client/src/lib/umami.js)
BK=""

stop() { echo; echo "STOP: $*"; exit 1; }

restore() {
  [ -n "$BK" ] || return 0
  echo "Restoring the original files from $BK ..."
  for f in "${MODIFIED[@]}"; do [ -f "$BK/$f" ] && cp -p "$BK/$f" "$f"; done
  for f in "${CREATED[@]}"; do rm -f "$f"; done
}

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found. Run this in the MyMentalHealthBuddy Replit Shell."
[ -f server/app.mjs ] && [ -f client/src/App.jsx ] || stop "This does not look like the MyMentalHealthBuddy app folder."
[ -f client/src/config/promo.js ] || stop "Patch #2 is not applied yet. Apply it first. Nothing changed."
[ -f server/utils/spaPaths.mjs ] || stop "The Replit Agent's 404 change (server/utils/spaPaths.mjs) is missing. This patch is built on top of it. Nothing changed."
[ -e client/src/pages/PageNotFound.jsx ] && stop "Patch #3 is already applied (client/src/pages/PageNotFound.jsx exists). Nothing changed."
[ -e client/src/lib/umami.js ] && stop "client/src/lib/umami.js already exists. Nothing changed."

if command -v git >/dev/null 2>&1 && git rev-parse HEAD >/dev/null 2>&1; then
  echo "Git HEAD is $(git rev-parse --short HEAD)."
fi

TMP=$(mktemp -d)
PATCH="$TMP/mmhb-patch3b.patch"
sed -n '/^__PATCH_BASE64_BELOW__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > "$PATCH" 2>/dev/null
[ -s "$PATCH" ] || stop "Could not unpack the embedded patch. Re-download apply3b.sh and try again."

echo "Checking the 10 files that will change..."
MISMATCH=0
while read -r sum file; do
  [ -f "$file" ] || stop "Missing file: $file. Nothing changed."
  now=$(sha256sum "$file" | cut -d' ' -f1)
  if [ "$now" = "$sum" ]; then echo "  ok        $file"; else echo "  DIFFERENT $file"; MISMATCH=1; fi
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

BK=".mmhb-patch3b-backup/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$BK" || stop "Could not create the backup folder. Nothing changed."
for f in "${MODIFIED[@]}"; do
  mkdir -p "$BK/$(dirname "$f")" && cp -p "$f" "$BK/$f" || { rm -rf "$BK"; BK=""; stop "Backup of $f failed. Nothing changed."; }
done
printf '%s\n' "${CREATED[@]}" > "$BK/created-files.txt"
echo "$BK" > .mmhb-patch3b-backup/LATEST
echo "Backed up the originals to $BK"

if command -v git >/dev/null 2>&1; then git apply --whitespace=nowarn "$PATCH"; else patch -p1 --forward -s < "$PATCH"; fi \
  || { restore; stop "Applying the patch failed. Files restored."; }
echo "Patch applied (10 files changed, 2 files added)."

BAD=0
while read -r sum file; do
  [ "$(sha256sum "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "  NOTE: $file differs from the reviewed result (expected when it differed before)."; BAD=1; }
done <<'SUMS'
bdd400673d2289d00c9eb4a1fca8b4975515788f702e888654110b29842152f4  server/routes/billing.mjs
bab4d2df10ae552109f02c71761eca4df8e39c3380b7fec69be3ca602bc2386d  server/services/email.mjs
5440bbda6ab499e34482a0fa9e868e038c005778b88a3a584f788963e8f65272  server/app.mjs
9c4f0039e7d07fbf33d091f5a1d45571ae8dd21e9eba15359c78cc83356c704e  client/public/sitemap.xml
914ebbcaaf0ac92cc2e2b5e4377ace96a49c76205943c8661fa593c986ba01bb  client/src/App.jsx
5d7904b3a71cf69a574a03266694ff2fb351b982ae2681aa2ae12e1c4b001a44  client/src/main.jsx
c7b266f4725bcf291e8722df8b72d182aaa36d7459d591fb605a6fddf94ea223  client/src/pages/Pricing.jsx
e7827cb4408eec3676825281d0f29e4451f35f329e3bb3bc486793b227dafc66  client/src/pages/account/Billing.jsx
da3d4451b68b37317025f91e72a148a9240e4c85eec5b8f73bb7461064fac935  client/src/sections/PricingFAQ.jsx
23d4e3328ce7418c445c721d1ffac85328adfb11ee72fe898c276cf4b8819edf  client/src/config/featureAccess.js
a8b7dad9058ebc7de7f671bbee75b113c454bad58b4f4573c3822954ec7e6970  client/src/pages/PageNotFound.jsx
ba637e3a5315116f1c574f1c26bca51084ac67e3f409154256a3b04f67e0efa8  client/src/lib/umami.js
SUMS
if [ "$BAD" = 1 ] && [ "$MISMATCH" = 0 ]; then restore; stop "The patched files are not what was reviewed. Files restored."; fi

for f in server/routes/billing.mjs server/services/email.mjs server/app.mjs; do
  node --check "$f" || { restore; stop "$f has a syntax error. Files restored."; }
done
echo "Server files syntax OK."

if [ -x node_modules/.bin/vite ]; then
  echo "Running a test build into /tmp (takes a few minutes; the live site is not touched)..."
  if NODE_OPTIONS=--max-old-space-size=4096 node_modules/.bin/vite build --outDir /tmp/mmhb-patch3b-build --emptyOutDir > "$TMP/build.log" 2>&1; then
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
git status --short -- "${MODIFIED[@]}" "${CREATED[@]}" 2>/dev/null || true
echo
echo "Elite stays 'Coming soon'. To open Elite checkout later: Replit Secret ELITE_CHECKOUT_ENABLED=true"
echo "  (and STRIPE_PRICE_ELITE_MONTHLY or STRIPE_PRICE_ELITE pointing at the right live price)."
echo "Umami analytics stays off until the Replit Secret VITE_UMAMI_WEBSITE_ID is set, then Republish."
echo "No routes were added, so scripts/generate-spa-paths.mjs does not need to be re-run."
echo
echo "OK: patch #3b applied. Not published yet. To undo: bash rollback3b.sh"
exit 0

__PATCH_BASE64_BELOW__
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
