MMHB repair download

This archive contains the same tested repair with a shorter filename.
Its code has not changed. No ZIP inside a ZIP and no separate payload folder
are required: MMHB_Repair.mjs contains the complete installer.

Upload MMHB_Repair.zip into your Replit project root, then paste into Shell:

(
  set -euo pipefail
  cd /home/runner/workspace
  unzip -n MMHB_Repair.zip -d MMHB_Repair_Download
  printf '%s  %s\n' \
    '6698a8647b668ec5071c9b49973990d4c88a5a3451c37789d6ce48650056cd8d' \
    'MMHB_Repair_Download/MMHB_Repair.mjs' | sha256sum -c -
  node MMHB_Repair_Download/MMHB_Repair.mjs --root /home/runner/workspace
)

This is a read-only preview. Expect PREVIEW_ONLY; no project source changes.
If STOP appears, preserve that output and do not bypass the check.
No application boot, SQL, installation, Git commit or deployment is performed.

Source and runtime qualification remain the same as the original repair.
Only delivery format and filename differ.
