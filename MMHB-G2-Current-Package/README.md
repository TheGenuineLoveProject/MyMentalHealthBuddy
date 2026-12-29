# G2 — current package observation, not historical acceptance

## Current reported state
The owner-provided handoff reports that the 417-file source capture was preserved at
`.git/mmhb-review-evidence/g2-source-capture-72a1c45492fcbb95`.
It does not confirm a package root. The first launch stopped at delivery verification;
the second completed preservation. These are reported execution facts, not a direct
inspection of the owner's workspace in this session.

The earlier path-only extractor treated slash-separated prose as path-like tokens.
`path/bytes`, `source/build`, `server/shared`, and `setup/re-enrollment` are NOT
established filesystem paths. Do not follow them as directories.

## New proposed operation
Run the complete block in RUN-IN-REPLIT-SHELL.txt once in the existing Replit Shell.
No new helper upload is required. The inline controller is checksum-verified and its
exact bytes are included in the new evidence output. Do not run the collector .py
by itself; its verified inline delivery supplies the controller bytes.

Only ONE proposed package location is inspected:
`/home/runner/workspace/.local/qualification/g2-totp-509810b/dist`.
This comes from the known isolated-candidate location and the report's relative
`dist/server.mjs` reference. It is an explicit hypothesis, NOT a recovered original
package-root fact. No alternative roots or hashing formats are tried.

The location is accepted for a NEW CURRENT-STATE inventory only when its full
regular-file set contains exactly 953 entries and its raw-path/raw-byte fingerprint
matches the owner's reproducible current value:
`e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e`.
A match does not make the historical value `9e4166ac...d1d4e4` correct or explained.
Historical source and package linkage remain unresolved. The collector does not
reconstruct the earlier G2 procedure or prove that the captured source produced this package.

## Read scope
- Four pinned artifacts in the preserved source archive and its original receipt.
- The two exact pinned G2 reports, read as data only.
- The one proposed package tree, hashed in full with no exclusions.
- The new package-evidence directory for exclusive writes or exact-byte reuse.
No application imports/execution, Git, Node, npm, shell subprocesses, network calls,
containers, installs, tests, migrations, database actions, deployments or agent calls.
The installed Python/OS is trusted. Descriptor-based reads refuse symlinks. Bounded
stable observations are not proof against a malicious or concurrently changing host.

## New evidence writes
On a matching stable package, exclusively create or exactly reuse:
`.git/mmhb-review-evidence/g2-package-current-e000c47737906ab4`.
Files: package-current.manifest.json, package-capture-method.json,
source-capture-links.json, package-capture-controller.py, result.json.
Original source, package, reports and source-capture archive are not edited.
Partial or conflicting output is preserved and causes a stop. No auto-deletion.
This is workspace-local evidence, not an independent off-workspace backup.

## Interpretation
`CURRENT_PACKAGE_CAPTURED_NOT_G2_ACCEPTANCE` records a successful inventory only.
`historical_package_root_verified:false` and `source_to_package_link_verified:false`
remain mandatory. Main HEAD and actual source bytes are not rechecked by this step.
`STOPPED` means preserve the result. Never edit pins or try a different root to force a pass.
Send only RESULT=. File contents and raw logs are not printed.

## Exit from this step
Review the resulting package manifest and the remaining successor qualification scope.
If matched, no repeated root-discovery loop is needed for this current package scope.
Do not automatically build, test, apply migrations, integrate source, or deploy. A future
source-built successor needs its own recorded inputs, dependency/tool identities,
complete runtime-resource scope and candidate-bound application evidence.
G2 remains OPEN; release remains NO_GO.

## Local validation
28 synthetic tests passed in the assistant's Linux runtime. These are tool tests,
not MMHB application tests. See validation.json and the test source/output.

## External technical reference used for the review
SLSA provenance describes where, when, and how an artifact was produced; a current
inventory alone does not establish that historical build relationship.
https://slsa.dev/spec/v1.2/provenance
