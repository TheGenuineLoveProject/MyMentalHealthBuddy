# MMHB — installed frontend input review

## Outcome

The newly supplied Shell transcript reports `ISOLATED_SCRIPTS_DISABLED_LOCKED_INSTALL_PASS`: Node **24.13.0**, npm **11.6.2**, and **863** installed packages. Lifecycle scripts were disabled; the recorded run says no application changes, account queries, build, browser test, or deployment occurred. The final JSON line is clipped inside its evidence-hash map. Do not repeat the installation merely because the pasted line is incomplete.

The next self-contained Shell command is **locally qualified**, not yet executed in the real project. It verifies the complete saved installation result and captures the missing frontend entrypoint/configuration/stylesheet ownership evidence **without executing Node, npm, application modules, build plugins, or a build**.

This is not a login repair, a frontend-build pass, or a production-readiness declaration. Login cause, normal authentication success, and full-platform completion remain unverified.

## One Shell step

Open **MMHB-Capture-Installed-Frontend-Inputs-20261006.sh**. Copy its entire contents—from the opening `(` to the final `)`—and paste them **once** into the existing project Shell. It does not require Replit AI, an uploaded launcher file, or another package installation.

Do not paste this report or response-field labels into Shell. Do not run `bash` against a newly named project file unless you have actually saved that file there; the supplied compound command is self-contained.

A successful result is:

```text
READ_ONLY_FRONTEND_INPUT_CAPTURE_PASS
```

Share the short final `RESULT=` line and upload **only the generated `frontend-input-review.zip`** from the reported evidence directory. That ZIP contains exactly the ownership-inventory JSON and the source-hash manifest, not raw source copies. Do not upload the separate `selected-source` directory, prior install logs, environment files, private runtime files, credentials, account data, or terminal transcripts containing them.

If the result says `STOPPED`, share its final result and stop. Do not reset Git, remove evidence, change pins, rerun installation, or build around the rejected gate.

## Fixed target identity

| Field | Required value |
| --- | --- |
| Project | `/home/runner/workspace` |
| HEAD | `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e` |
| Complete Git tree | `f15edf60900ffe2cb91f55809c762ab64f604af7` |
| Branch | `mmhb/deploy-ed35be885b6d` |
| Passed install directory | `.git/mmhb-review-evidence/frontend-locked-install-d5tyu5ja` |
| Installed hidden-lock SHA-256 | `23ad8e374a28ada226183cdfe8bc64ae0e5bc51560e7ba245263caaef7ff79b0` |
| Installed package count | `863` |
| Prior runtime versions | Node `24.13.0`; npm `11.6.2`; Linux x64 |

The command disables Git replacement objects and verifies all nine existing source pins, the additional fixed build-configuration pins, the exact 302-path opaque runtime-metadata set, and the qualified monitor evidence. Other untracked files are preserved and not opened.

It does not repin or automatically reconcile a new HEAD. An identity or byte mismatch stops the gate.

## Why this gate precedes build execution

Independent read-only review of the pinned configuration established:

| Owner | Established behavior |
| --- | --- |
| Root package manifest | Build command is `vite build`. |
| Root Vite config | Intended configuration for a repository-root invocation; imports React plugin and visualizer. |
| Build outputs | `client/dist` and `bundle-report.html`; these must be confined to a future isolated build copy. |
| Aliases | `@` → `client/src`; `@shared` → `shared`; `@assets` → `attached_assets`. |
| Client PostCSS config | Tailwind PostCSS plus Autoprefixer. |
| Root/client TypeScript configs | Neither declares `extends`; client does not inherit root. |
| Root Tailwind config | References typography/forms/aspect-ratio and content globs; actual stylesheet activation has not been established. |

Available local fixtures do not contain the real `client/index.html`, actual module entrypoints and stylesheets, or the complete alias input trees. A scripts-disabled dependency installation alone does not establish which local configuration or CSS plugins a build can execute. This bounded capture supplies those missing ownership facts before a build command is prepared.

## What the command does

1. Verifies exact project identity, Git tree/branch/status, fixed source/config bytes, and equality with committed Git blobs.
2. Reads the saved install `summary.json` instead of trusting the clipped transcript. Requires the exact success and safety fields, runtime binding, package count, manifest, and saved preservation claims.
3. Rechecks the hidden installed lock, required dependency version metadata, and native esbuild presence. This is **metadata validation, not a full installed-package code-integrity attestation**. The native binary is not executed or read.
4. Verifies fixed system npm entry/package bytes and runtime-file metadata. Prior version probes are not repeated; no Node/npm process starts.
5. Revalidates the fixed-hash monitor checkpoint and its 32 recorded passing cases. Those cases are not rerun by this capture.
6. Inventories bounded tracked paths under frontend/alias/content scopes; captures regular tracked HTML/module-entry/style/config files only, requiring working-copy/Git equality.
7. Records HTML module/style references, lexical static-import hints, nested configuration ownership, package-type/import-map hints, and CSS `@import`, `@config`, `@source`, and `@plugin` references.
8. Withholds external/query-bearing references and unknown bare specifier values from the shareable inventory. Known locked-package identifiers and validated local ownership paths can appear. Raw selected-source copies remain in the private local evidence directory and are **not** in the review ZIP.
9. Rechecks inspected source/evidence bytes, raw Git state, and bound-tool metadata before and after archive generation. A concurrent change forces a stopped result.
10. Writes the final saved `summary.json` after archive verification, matching the returned result. No onward `nextGate` is emitted for a stopped result.

New files are confined to a fresh private `.git/mmhb-review-evidence/frontend-input-review-*` directory. Existing artifacts and primary application files are not edited, moved, deleted, or replaced.

## Deliberate limits

- The graph is a **bounded lexical configuration/entrypoint/stylesheet ownership inventory**, not a compiler-equivalent or complete component import graph. Inline/dynamic/unresolved references remain review items; successful capture never authorizes execution automatically.
- Source bodies are at most 512 KiB each, 8 MiB in aggregate, and 512 captured files. Metadata is limited to 10,000 tracked entries/2 MiB; discovery to 128 configs, 256 stylesheets, 16 module entrypoints, and 4,096 references.
- Each Git subprocess has a 30-second timeout. The 180-second capture deadline is sampled before bounded file reads; final preservation and artifact verification are outside that sample. This is not an absolute overall wall-clock guarantee.
- SIGINT/SIGTERM/SIGHUP receive sanitized interruption handling, including finalization tests. An abrupt hard kill, storage failure, or OS outage may still leave incomplete evidence; missing or stopped final output is never qualification.
- No OS-level sandbox or network-isolation guarantee is claimed. The capture invokes Git only and does not execute configuration/dependency/application code or perform a network request.
- `.env*`, `.npmrc`, private runtime directories, untracked artifact bodies, accounts, passwords, cookies, tokens, database connections and production credentials are outside the capture.
- Unopened artifact bodies are not independently hashed. Preservation claims cover raw Git state, inspected file bytes, and bound runtime metadata; they are not a global filesystem attestation.

## Actual local qualification

| Suite | Actual result | Boundary |
| --- | --- | --- |
| Candidate guard/privacy/receipt suite | **77/77 PASS** | Disposable real Git repositories; synthetic complete install evidence and frontend inputs; child commands restricted to Git. |
| Packaged loader checks | **5/5 PASS** | Bash syntax, exact decoded payload, corrupted payload, wrong length, wrong digest; execution body intercepted. |
| Independent loader recheck | **4/4 PASS** | Exact packaged bytes; same payload/refusal controls reviewed independently, with no child process or target body execution. These are not four additional platform-feature tests. |
| Independent final code review | No remaining blocker within this read-only gate | Exact final candidate bytes; no target execution. |
| Real target saved-install capture | **NOT RUN HERE** | Must run once in the user workspace. |
| Target frontend build/lint/browser | **NOT RUN** | Later gates; no pass implied. |
| Accounts/passwords/deployment | **NOT RUN** | Outside authorization for this unit. |

The final 77-case suite kept SOURCE, CONTRACT, monitor-evidence and opaque runtime-path hash pins unchanged. Fixtures substituted the disposable Git identity, saved-install path/digest/count/consistent summary, system-runtime metadata locator/pins, and unpinned synthetic frontend inputs. Their installed metadata contains **873 synthetic platform-filtered entries**, not the real target's reported 863; the shipped command still enforces the target's exact 863 and hidden-lock digest. Fixtures use Node24.19.0/npm11.9.0 metadata copies without executing them; this stage does not independently rerun or qualify target runtime execution.

Tests cover identity/source/config drift; clipped/failed saved JSON; unknown manifest files and duplicates; lock/package/native/version checks; symlink/private-path refusal; external/query/bare-value withholding; local CSS/config ownership and ambiguity; file/count/reference/deadline budgets; write/archive/receipt faults; interrupts; and concurrent source and saved-evidence edits during archive packaging.

Intermediate reports are retained separately. One immutable earlier run passed 71/72 and exposed a genuine late-preservation defect. It was corrected by a second final preservation check; the final suite retains and passes that adversarial case. Another preliminary run had changing candidate bytes and obsolete ZIP assertions; it is not counted as qualification. An initial packaging-generator syntax error was corrected before any command body ran; it did not alter the candidate. No failed record is represented as a pass.

## Exact delivered code

| Item | SHA-256 |
| --- | --- |
| Candidate Python body | `fac32292de2d567d1d2abc5b43e6d7372d2fefd214c2af97e929982ce7a09a05` |
| Self-contained Shell command | `213dbfd7fd4daed86489d18197ac52b6b3c4ba02ea7da0491415c10056bb4a70` |
| Candidate test harness | `d390b463538a5e6930a6d3a17bb0bc866630ce212bb6d486b25669e4f2215762` |
| Candidate test fixtures | `56c195df425a14e21a11dd012a5e9aad8a93a847cd37ff1914bb6ebf19f1a9e5` |
| Final 77-case results | `9f13ac4d30c6024321fa90dcbc099d33306a1a8f24a573e8c76b7306de621744` |
| Independent loader results | `e3d93473293dfe6b1d61cb03e74efe1ca29ff4094e57ab78e62f3755eec121b0` |
| New user transcript | `69ef2ce733a34a1183963ba8c24d2caadbe40427420253c25dc42e8086ca5fa1` |
| Operating directive | `b25a838b788b964a6da1c10f7409d0ea85e2248602c4f34772107f8d2706528e` |

The evidence bundle contains code, actual test results, frozen-review records and retained intermediate failures. It does not contain the user's live frontend source or account data. It is a qualification checkpoint, not an automatically runnable complete test environment: the 77-case fixture harness also requires the recorded earlier fixture inputs and metadata-only local runtime copies, which are not duplicated in the ZIP. The independent loader harness can be reviewed with the packaged command/body. The Shell file and its embedded Python dependencies exist in this conversation workspace; Python standard library plus existing Git are sufficient in the target. No newly invented target launcher path is asserted to exist.

## Execution ledger and timing

```text
COMMAND_ID=MMHB-READ-ONLY-FRONTEND-INPUTS
ISSUE_ID=VERIFY_COMPLETED_INSTALL_AND_REVIEW_BUILD_OWNERSHIP
PRIMARY_DOMAIN=PLATFORM_TESTING
AFFECTED_DOMAINS=PRIVACY;BUILD_CONFIGURATION;EVIDENCE
BASELINE=USER_REPORTED_ISOLATED_INSTALL_PASS;SAVED_RESULT_NOT_YET_READ_HERE
ROOT_CAUSE=KNOWN_RUNTIME_SELECTION_BLOCKER_REPORTED_CLEARED;LOGIN_CAUSE_UNKNOWN
CAUSAL_OWNER=FRONTEND_BUILD_INPUT_OWNERSHIP_REQUIRES_CAPTURE
REACHABILITY=READ_ONLY_CONFIG_AND_METADATA_CAPTURE
REPAIR_SELECTED=NONE;NEXT_GATE_CAPTURE_ONLY
AUTHORIZED_SCOPE=SOURCE_IDENTITY;SAVED_EVIDENCE;TRACKED_FRONTEND_INPUTS;FRESH_PRIVATE_EVIDENCE
QUALIFICATION=77_LOCAL_CASES_PASS;5_LOADER_CHECKS_PASS;4_INDEPENDENT_LOADER_RECHECKS_PASS;INDEPENDENT_REVIEW_COMPLETE
BACKUP=EXISTING_SOURCE_AND_ARTIFACTS_PRESERVED;NO_PRIMARY_MUTATION
MUTATION=FRESH_EVIDENCE_FILES_ONLY
EXPECTED_DIFF=NO_APPLICATION_CHANGE
UNEXPECTED_DIFF=REFUSED_BY_PRESERVATION_GATES
SECURITY=IDENTITY_PATH_PRIVACY_AND_RECEIPT_GUARDS_TESTED;NO_NEW_AUDIT
TYPECHECK=NOT_RUN:READ_ONLY_CAPTURE
LINT=NOT_RUN:READ_ONLY_CAPTURE
TEST=LOCAL_SYNTHETIC_QUALIFICATION_PASS
BUILD=NOT_RUN:OWNERSHIP_REVIEW_REQUIRED
RUNTIME=PREVIOUS_USER_REPORTED_PASS;NO_NEW_NODE_NPM_EXECUTION
ACCESSIBILITY=NOT_RUN:NO_USER_INTERFACE_CHANGE
SAFETY=NO_ACCOUNT_CLINICAL_OR_AUTHENTICATION_CHANGE
PRIVACY=PRIVATE_INPUTS_EXCLUDED;GRAPH_ONLY_REVIEW_ARCHIVE
PERFORMANCE=NOT_RUN:NO_RUNTIME_CHANGE
COMMIT=NOT_RUN:NOT_AUTHORIZED
REMOTE_SYNC=NOT_RUN:NOT_REQUIRED_FOR_READ_ONLY_CAPTURE
CI=NOT_RUN:NOT_A_COMMITTED_REPAIR
DEPLOYMENT=NOT_RUN:NOT_AUTHORIZED
PRODUCTION=UNVERIFIED
ROLLBACK=NOT_REQUIRED:NO_PRIMARY_SOURCE_OR_ACCOUNT_MUTATION
RESIDUAL_RISK=LEXICAL_GRAPH_LIMITS;REAL_TARGET_RESULT_PENDING;LOGIN_UNRESOLVED
STATUS=LOCAL_CAPTURE_TOOL_QUALIFIED;TARGET_CAPTURE_PENDING
NEXT_REQUIRED_ACTION=RUN_ONE_SHELL_CAPTURE_AND_RETURN_RESULT_PLUS_REVIEW_ZIP
NEXT_ACTION=STOP
```

Allow roughly **1–3 minutes** for this read-only checkpoint with responsive local Git/storage. A failed guard determines the next single action. There is no defensible full-platform or login-repair completion date yet: authenticated browser behavior, build qualification, required CI, deployment and production verification have not all been established. Replit AI credits are not needed for this Shell step.
