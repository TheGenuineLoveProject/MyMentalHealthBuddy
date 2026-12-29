#!/usr/bin/env bash
# MyMentalHealthBuddy patch #2: content quality, safety, and the Pro free-period promo.
# Self-contained: the patch is embedded at the bottom. Needs patch #1 (launch patch) already applied.
#
# Run in the Replit Shell of the "MyMentalHealthBuddy" app:
#   cd /home/runner/workspace && bash apply2.sh
#
# What it does: checks the 22 target files (sha256 of the reviewed post-patch-1 copies; the
# authoritative check is that every changed spot still matches), backs them up to
# .mmhb-patch2-backup/<time>/, applies the patch, makes 5 guarded wording fixes in
# client/src/content/routes.js, syntax-checks the 4 server files, and runs a Vite build into /tmp
# (not into dist/).
# What it never does: install packages, touch the database, change secrets, call Replit AI, or publish.
# Prints OK at the end, or STOP with the reason (and puts the files back).
set -u

ROOT="${MMHB_ROOT:-/home/runner/workspace}"
MODIFIED=(client/src/content/routes/marketingRoutes.js client/index.html client/src/App.jsx client/src/routes/AliasRedirectRoutes.jsx client/src/pages/CrisisResources.jsx client/src/pages/SafetyCenter.jsx client/src/components/CrisisStabilizer.jsx client/src/lib/safety.ts client/src/pages/dashboard/Overview.jsx client/src/config/featureAccess.js server/routes/billing.mjs server/routes/webhook.mjs server/services/email.mjs server/ai/provider.mjs client/src/legal/AutoRenewDisclosure.tsx client/src/pages/Pricing.jsx client/src/pages/Upgrade.jsx client/src/pages/account/Billing.jsx client/src/sections/PricingFAQ.jsx client/src/pages/HealingLibraryPage.jsx client/src/content/learn.js client/src/pages/LearnDetail.jsx)
CREATED=(client/src/config/promo.js)
EXTRA=(client/src/content/routes.js)
BK=""

stop() { echo; echo "STOP: $*"; exit 1; }

restore() {
  [ -n "$BK" ] || return 0
  echo "Restoring the original files from $BK ..."
  for f in "${MODIFIED[@]}" "${EXTRA[@]}"; do [ -f "$BK/$f" ] && cp -p "$BK/$f" "$f"; done
  for f in "${CREATED[@]}"; do rm -f "$f"; done
}

cd "$ROOT" 2>/dev/null || stop "Folder $ROOT not found. Run this in the MyMentalHealthBuddy Replit Shell."
[ -f server/app.mjs ] && [ -f client/src/App.jsx ] || stop "This does not look like the MyMentalHealthBuddy app folder."
[ -f client/src/config/launchFlags.ts ] || stop "Patch #1 (launch patch) is not applied yet. Apply it first. Nothing changed."
[ -e client/src/config/promo.js ] && stop "Patch #2 is already applied (client/src/config/promo.js exists). Nothing changed."

if command -v git >/dev/null 2>&1 && git rev-parse HEAD >/dev/null 2>&1; then
  echo "Git HEAD is $(git rev-parse --short HEAD)."
fi

TMP=$(mktemp -d)
PATCH="$TMP/mmhb-patch2.patch"
sed -n '/^__PATCH_BASE64_BELOW__$/,$p' "$0" | tail -n +2 | base64 -d | gunzip > "$PATCH" 2>/dev/null
[ -s "$PATCH" ] || stop "Could not unpack the embedded patch. Re-download apply2.sh and try again."

echo "Checking the 22 files that will change..."
MISMATCH=0
while read -r sum file; do
  [ -f "$file" ] || stop "Missing file: $file. Nothing changed."
  now=$(sha256sum "$file" | cut -d' ' -f1)
  if [ "$now" = "$sum" ]; then echo "  ok        $file"; else echo "  DIFFERENT $file"; MISMATCH=1; fi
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

apply_check() {
  if command -v git >/dev/null 2>&1; then git apply --check "$PATCH" 2>&1
  else patch -p1 --dry-run --forward -s < "$PATCH" 2>&1; fi
}
if ! CHECK_OUT=$(apply_check); then
  echo "$CHECK_OUT" | tail -20
  stop "The current files changed since they were reviewed, and the patch no longer fits. Nothing changed."
fi
if [ "$MISMATCH" = 1 ]; then
  echo "NOTE: some files differ from the reviewed copies, but every changed spot still matches exactly, so the patch fits."
fi

BK=".mmhb-patch2-backup/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$BK" || stop "Could not create the backup folder. Nothing changed."
for f in "${MODIFIED[@]}" "${EXTRA[@]}"; do
  [ -f "$f" ] || continue
  mkdir -p "$BK/$(dirname "$f")"; cp -p "$f" "$BK/$f" || { BK=""; stop "Backup failed for $f. Nothing changed."; }
done
printf '%s\n' "${CREATED[@]}" > "$BK/created-files.txt"
echo "$BK" > .mmhb-patch2-backup/LATEST
echo "Backed up the originals to $BK"

if command -v git >/dev/null 2>&1; then git apply --whitespace=nowarn "$PATCH"; else patch -p1 --forward -s < "$PATCH"; fi \
  || { restore; stop "Applying the patch failed. Files restored."; }
echo "Patch applied (22 files changed, 1 file added)."

# client/src/content/routes.js is too large to review as a diff, so these 5 wording fixes are
# exact text swaps: each runs only if its old text appears exactly once; otherwise it is skipped.
if [ -f client/src/content/routes.js ]; then
  node --input-type=commonjs - <<'NODE_EOF' || { restore; stop "The routes.js wording fixes failed. Files restored."; }
const fs = require("fs");
const p = "client/src/content/routes.js";
let src = fs.readFileSync(p, "utf8");
const swaps = [["'Premium: Unlimited AI companion, deeper healing journeys, advanced analytics'","'Pro ($12.99/month): unlimited AI companion chat, deeper healing journeys, advanced analytics'"],["'Lifetime option: One-time payment for forever access'","'Starter one-time option: coming soon'"],["{ icon: 'Sparkles', title: 'One-time option available', description: 'Lifetime access with a single payment, if that feels better.' }","{ icon: 'Sparkles', title: 'One-time option coming soon', description: 'A one-time Starter unlock is coming soon. The free plan stays free.' }"],["'Join thousands on their healing journey. Create your free account today.'","'Start your healing journey. Create your free account today.'"],["'Your one next step: Create your account to join thousands on their healing path'","'Your one next step: Create your free account and start your healing path'"]];
let done = 0;
for (const [from, to] of swaps) {
  const n = src.split(from).length - 1;
  if (n === 1) { src = src.replace(from, () => to); done++; console.log("  fixed   " + from.slice(0, 60)); }
  else console.log("  skipped (found " + n + "x) " + from.slice(0, 60));
}
fs.writeFileSync(p, src);
console.log("routes.js: " + done + " of " + swaps.length + " wording fixes made.");
NODE_EOF
else
  echo "NOTE: client/src/content/routes.js not found; its 5 wording fixes were skipped."
fi

for f in server/routes/billing.mjs server/routes/webhook.mjs server/services/email.mjs server/ai/provider.mjs; do
  node --check "$f" || { restore; stop "$f has a syntax error. Files restored."; }
done
echo "Server files syntax OK."
[ -f server/ai/system-prompts/mental-health-ux.txt ] && echo "Safety prompt file found (server/ai/system-prompts/mental-health-ux.txt)." \
  || echo "NOTE: server/ai/system-prompts/mental-health-ux.txt is missing; the chat will use the short fallback prompt."

if [ -x node_modules/.bin/vite ]; then
  echo "Running a test build into /tmp (takes a few minutes; the live site is not touched)..."
  if NODE_OPTIONS=--max-old-space-size=4096 node_modules/.bin/vite build --outDir /tmp/mmhb-patch2-build --emptyOutDir > "$TMP/build.log" 2>&1; then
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
git status --short -- "${MODIFIED[@]}" "${CREATED[@]}" "${EXTRA[@]}" 2>/dev/null || true
echo
echo "Pro free period: on by default (90 days, new Pro monthly members, until 2027-06-30)."
echo "  To change it, add Replit Secrets: PRO_TRIAL_DAYS (0 turns it off), PRO_TRIAL_END_DATE (YYYY-MM-DD)."
echo
echo "OK: patch #2 applied. Not published yet. To undo: bash rollback2.sh"
exit 0

__PATCH_BASE64_BELOW__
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
O33qYg4g6JGBLR54wZv+fzBBE+47AwEA
