# MMHB fixed system npm binding and isolated install — 2026-10-06

The supplied Shell inspection shows a concrete incompatibility with the earlier installer: PATH selects a project-local npm CLI, which fails its outside-project rule. The inspection also locates a separate system npm CLI and records its entry/package hashes. Its package metadata declares **11.6.2**. npm has **not yet been executed on the target**. This establishes the observed selection problem without reconstructing every condition at the earlier stopped install.

This revision binds the installer to that exact observed system CLI through the fixed Node executable, verifies entry/package bytes and metadata, executes bounded version probes, and permits the already authorized isolated locked install only after the probes pass. The project npm shim is preserved. Replit AI is not invoked.

**Local command qualification is complete. Target execution, registry installation and frontend build remain pending. Login cause, password validity, authenticated sign-in success and full-platform completion remain unknown.** No READY or release-qualified status is claimed.

## Actual target observations supplied by the user

| Item | Observed value |
| --- | --- |
| Workspace | `/home/runner/workspace` |
| HEAD | `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e` |
| Complete Git tree, replacements disabled | `f15edf60900ffe2cb91f55809c762ab64f604af7` |
| Branch | `mmhb/deploy-ed35be885b6d` |
| Latest status | `NIX_NPM_WRAPPER_INSPECTION_COMPLETE` |
| Source evidence | Nine source pins verified; inspected state and tool metadata preserved |
| PATH-selected npm | Project-local symlink to project-local CLI; not read or replaced |
| Fixed Node | `/nix/store/s7awkfc4pym4zj139fsxrjs5xwf5hhnd-nodejs-24.13.0-wrapped/bin/node` |
| Fixed npm CLI | `/nix/store/9cyx2v23dip6p9q98384k9v06c96qskb-nodejs-24.13.0/lib/node_modules/npm/bin/npm-cli.js` |
| npm CLI size / SHA-256 | 104 bytes / `178023279680b88c7f5b4377a81b79cc35b0ffe0552187de1fea221d9f90b32f` |
| npm package metadata size / SHA-256 | 6,535 bytes / `7cbb6a7c030b398a7591992750cfb3e2479ef4f8aaa40316e3deb98af3b8184c` |
| Declared npm version | `11.6.2`; declared metadata alone is not runtime execution |
| Previous actual Node probe | `24.13.0`, Linux, x64; the new command rechecks it |
| Latest npm execution / installation | Not performed by the supplied inspection |

The uploaded transcript SHA-256 is `645a164121606e5cf2e00ff9939a39d01ab81010f12d2a38cccfde2079d3c0d4`. Its sanitized result is preserved in `observed-system-npm-result.json`. These are user-provided target observations, not target operations performed here. The target workspace is unavailable in this ChatGPT execution environment.

## Exact repair scope

The previous qualified installer source SHA-256 is `82fa27505a8a5a0fa2c0938f71472efaf038f7d72ed37fd157889afefb00c770`. All original ROOT/HEAD/tree/branch, source/config/checkpoint hashes, runtime path-set hash, lock policy, hook exceptions, and install resource limits remain unchanged. `binding-repair.patch` records the complete revision.

1. Revalidate the exact checkout and complete Git tree with replacement objects disabled. Reject tracked changes. Verify all nine source pins and seven additional build configuration pins against both disk and the current committed blobs.
2. Verify the previously passed 32-case monitor candidate, original/candidate files, regression evidence and hash manifest under `.git/mmhb-review-evidence/monitor-classification-*`. Verify the same 302-entry opaque runtime path set by metadata; do not read those runtime/config files.
3. Revalidate the pinned package/lock contract: Node24, no workspaces/root install hooks, exact public-registry HTTPS/SHA-512 requirements, six reviewed optional bundled exceptions, and reviewed lifecycle-hook package set.
4. Create a fresh private `frontend-locked-install-*` evidence directory under `.git/mmhb-review-evidence`. Copy only package.json and package-lock.json there; create empty isolated npm configuration plus private home/cache/temp directories. Keep primary packages and build outputs untouched.
5. Validate the fixed canonical regular system Node/CLI/package files, ownership, permissions and metadata. Capture bounded CLI/package bytes and require the observed lengths/hashes and npm package name/version before execution. Do not use PATH to select npm; do not execute the inspected npm wrapper.
6. With the isolated environment, execute fixed Node version metadata and fixed Node + npm CLI `--version`. Require exact Node **24.13.0**, npm **11.6.2**, Linux, x64 or arm64. A mismatch, invalid output, timeout or interruption stops before public installation.
7. Run fixed Node + npm CLI `ci` only in the fresh package-copy directory, with `--ignore-scripts`, development/optional dependencies included, audit/funding/update notifications disabled, strict SSL enabled, public registry, empty user/global configuration, bounded retries and timeout. Preserve all source/build/lock/checkpoint controls.
8. Recheck copied package/lock bytes, installed hidden-lock metadata against the exact reviewed lock, required build tool versions and a regular executable native esbuild binary. No application build, lint or dependency-code probe is performed. Recheck captured source/evidence bytes, Git state, system entry/package bytes and bound three-file metadata before emitting a final result.

The command reads the pinned system CLI and npm package metadata. It executes the system Node/npm runtime. It does not read the project npm shim, existing project private configuration, account credentials or database settings. No account queries, password operations, database writes, application edits, browser sign-in, service restart, merge or deployment occurs.

The CLI entry and package metadata are content-pinned; the rest of npm implementation modules, the Node installation and npm builtin configuration remain trusted system runtime. This is not a complete npm supply-chain attestation. Parent PATH is unchanged; the child receives an intentionally isolated allowlisted environment. Registry URLs are validated, but there is no OS-level egress or filesystem sandbox claim.

| Runtime/install bound | Limit |
| --- | ---: |
| Each runtime probe | 15 seconds, plus bounded process cleanup |
| Each probe stdout/stderr | 8 KiB, never printed as raw output |
| Isolated install | 600 seconds, plus bounded cleanup |
| Install log | 8 MiB hard write cap |
| Stage bytes / entries | 2 GiB / 120,000 entries; sampled during install |
| Free-space preflight | At least 2 GiB + 256 MiB |
| Registry fetch | 30-second timeout, one retry |
| Progress messages | Approximately every 10 seconds while installation runs |

The stage disk limit is sampled, not a hard OS quota; temporary growth can occur between samples. The retained code performs no private configuration reads to enable a proxy or custom CA. If normal registry TLS or connectivity fails, it stops without disabling SSL verification.

## Actual qualification results

**51/51 candidate regression groups passed, with zero failures. Four additional packaged-loader integrity cases passed.**

- Candidate SHA-256: `973e7e69ed3339a5c756a8b212d983296c041cb61fbc869ed4156a20ef8cfef4` (27,429 bytes).
- Complete Shell command SHA-256: `57d2b385ebfec11a69db0568bf2c0f5af476c5bc7fc6ff413c41e2df7779282a` (13,237 bytes).
- Python AST parsing, Shell `bash -n`, exact embedded-payload comparison and independent review passed.
- Original source/build/lock/checkpoint and runtime path-set pins remained unchanged during qualification.
- The tests use disposable Git fixtures and exact reference source/config/lock/evidence bytes. Runtime path/hash/version substitutions are explicit; ordinary runtime and real offline npm canary tests use the checked local runtime recorded in the test results. Required target version responses are tested separately with synthetic outputs.
- The actual local offline canary used Node **24.19.0** and npm **11.9.0**. Required target Node **24.13.0** and npm **11.6.2** were exercised using synthetic responses, not that target runtime.
- The real offline local npm canary checks that root and dependency lifecycle scripts leave no hook markers. It is not a public registry install, target npm execution or application build.
- Timeout, overflow, interruptions and cleanup tests use real disposable subprocess groups. They verify child/grandchild cleanup and restored handlers. Full target behavior remains subject to the next Shell run.
- No target checkout, account data or network was accessed during qualification. No target dependencies were installed and no target source was built.


Preliminary qualification evidence is preserved, with the final passing run distinguished below. The initial harness referenced system runtime files owned by a different UID and had stale fixture-reference/missing-file expectation setup errors. The candidate correctly refused the runtime ownership. The harness now uses current-user-owned byte-identical local runtime copies, corrected reference paths and exception expectations. The second run reached 50/51; its remaining harness cancellation trigger fired during a preliminary version probe instead of the intended synthetic install cleanup. The trigger was restricted to the synthetic child command, without skipping the test. Candidate guards and source were unchanged across all runs. Runtime copy provenance is archived.

- bound-locked-install-test-results.preliminary-cleanup-trigger.json: 50/51 passed; retained separately from the final run.
- bound-locked-install-test-results.preliminary-fixture-setup.json: 19/51 passed; retained separately from the final run.

The archive retains the exact harness and actual JSON/Markdown results. Reference application/config/lock fixtures are reused from the existing audit workspace at paths recorded by the harness; this evidence archive is not a standalone application checkout and does not duplicate the Git repository.

| Regression group | Result |
| --- | --- |
| exact pinned metadata installation preserves source/evidence and never reads private sentinels | PASS |
| wrong HEAD refused before source or npm access | PASS |
| wrong tree refused before source or npm access | PASS |
| wrong branch refused before source or npm access | PASS |
| tracked working source edit refused | PASS |
| committed source drift fails unchanged source pin | PASS |
| committed reviewed configuration drift fails unchanged contract pin | PASS |
| passed checkpoint candidate bytes drift refused | PASS |
| passed checkpoint status and evidence hash contract remains enforced | PASS |
| duplicate checkpoint SHA256SUMS manifest entry refused | PASS |
| same-count runtime path-set drift refused without opening contents | PASS |
| extra hidden-lock package refused | PASS |
| wrong hidden-lock integrity refused | PASS |
| missing platform-native esbuild entry refused | PASS |
| wrong installed native package version refused | PASS |
| external source mutation during synthetic install forces stopped preservation gate | PASS |
| external checkpoint mutation during synthetic install forces stopped preservation gate | PASS |
| free-disk preflight refused before stage creation | PASS |
| sampled stage size/count guard tolerates disappearing cache dirs and refuses missing root | PASS |
| exact 960-entry lock and only six reviewed bundled exceptions accepted | PASS |
| lock package paths cannot traverse or escape node_modules grammar | PASS |
| registry URL scheme host authority and query restrictions enforced | PASS |
| missing malformed weak or wrong-length integrity rejected | PASS |
| local links unapproved hooks workspaces and root-lock mismatch rejected | PASS |
| inBundle exception remains restricted to exact six optional packages and reviewed location | PASS |
| credential preload proxy npm-config and custom-CA environment canaries excluded from real child | PASS |
| real offline npm ci ignores root and local dependency install lifecycle scripts | PASS |
| actual timeout cleans TERM-ignoring child and grandchild process group | PASS |
| SIGTERM wrapper interruption persists STOPPED summary and cleans child group | PASS |
| SIGHUP wrapper interruption persists STOPPED summary and cleans child group | PASS |
| real fast log flood stops with hard MAX_LOG write bound and persisted summary | PASS |
| selector registration failure after spawn still cleans TERM-ignoring process group | PASS |
| first cancellation during selector setup is deferred until spawned group is cleaned | PASS |
| first cancellation during log-overflow cleanup cannot orphan TERM-ignoring children | PASS |
| real periodic disk sample stops growing stage and cleans child group | PASS |
| original pins and exact target system runtime constants remain intact | PASS |
| fixed runtime binding ignores PATH decoys and does not scan or read project npm | PASS |
| fixed binding path type permissions and hierarchy failures refused before content reads | PASS |
| fixed CLI/package exact size and SHA256 failures refused | PASS |
| hashed npm metadata still requires npm name exact declared version and valid JSON | PASS |
| tool metadata drift during binding verification refused | PASS |
| external bound CLI mutation during install forces stopped preservation gate | PASS |
| required Node24.13.0 and npm11.6.2 responses accepted for supported Linux architectures | PASS |
| wrong exact versions platform arch or response shape never qualify runtime | PASS |
| bounded version probe accepts 8192 bytes and refuses stdout/stderr overflow | PASS |
| version-probe timeout cleans TERM-ignoring child and grandchild | PASS |
| probe selector callback and setup cancellation failures clean spawned process groups | PASS |
| SIGTERM during real version-probe wrapper persists stopped evidence without install | PASS |
| SIGHUP during real version-probe wrapper persists stopped evidence without install | PASS |
| oversized real version-probe output stops before install and never reaches evidence | PASS |
| first cancellation during probe-overflow cleanup cannot orphan TERM-ignoring children | PASS |

## One verified Shell command

Open `MMHB-Run-Bound-Locked-Install-20261006.sh` and paste **its entire contents** into this project's Replit Shell, including the opening `(`, closing heredoc marker and final `)`. The command verifies its embedded payload and performs no account input. No Replit AI invocation or additional uploaded project script is required.

Share only the final sanitized `RESULT=` line. Do not paste a raw npm log, credentials or environment contents. If the result is STOPPED, preserve the new evidence directory and review the stated failedGate before changing any guard.

A valid previously qualified 32-case `monitor-classification-*` checkpoint and all its pinned dependencies must still exist in the project. The command verifies those files and creates its own fresh stage. It will not fabricate, overwrite or skip a missing checkpoint.

Successful target status is `ISOLATED_SCRIPTS_DISABLED_LOCKED_INSTALL_PASS`, with preservation verified. That means only the guarded isolated dependency installation and metadata checks passed. The next required work is an isolated frontend build using the qualified monitor candidate and pinned build configuration. Application changes, authenticated login verification and deployment remain separate work.

Expected install time is roughly **2–10 minutes** if guards, registry connectivity and free disk permit; the install itself has a 10-minute deadline. Source/evidence checks and bounded runtime probes add preparation time. Login repair and full-platform completion do not have a reliable remaining-time estimate because the login cause and live release behavior remain unverified.

Rollback does not require an application action: the command leaves primary source, packages and build outputs in place. New evidence/staged packages are retained in their fresh directory. It performs no destructive cleanup, source reset or deployment.

## Nine-source-pin ledger

| File | SHA-256 |
| --- | --- |
| `server/routes/auth.mjs` | `fd4d9d7cfc75e23fc60dde5df5139ffb1fc826a338acf3c9cc7c2faba4ce362c` |
| `server/middleware/rateLimit.mjs` | `b8a8255e03ad0873e57b9a22ea264dfeca9a8c855fc4c4caae9e67e41e19b574` |
| `server/db/sslConfig.mjs` | `5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa` |
| `server/app.mjs` | `b45e08aeac03fff78f4bb932b035ada905dad1566298e8b3537957ca553620d7` |
| `server/middleware/requestId.mjs` | `762e7d3dd687d39ac9e34c1902784074c8b4bb0504eb14aaa5aad8f8397c2d92` |
| `package-lock.json` | `b7d2a18cfba708d6bc41d24fa2b18d0dba7e9cf0bea3527586aa62f7d9917112` |
| `client/src/pages/admin/AdminTools.jsx` | `2dd70fd140c676e284a477042e7220dffaa876e9dcb334ebcfd3545dc34d3d34` |
| `client/src/pages/admin/_adminToolsShared.js` | `8f0bfce458055e85a6f176656b2c8f4b5fcf4a47dbc90ef72ba387501bef4a38` |
| `package.json` | `e034489afed62c076902a2176193bbfb682de357d0c673a517b4026dded4aa7f` |

## Deliverable and evidence hashes

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| bound-locked-install.py | 27429 | `973e7e69ed3339a5c756a8b212d983296c041cb61fbc869ed4156a20ef8cfef4` |
| MMHB-Run-Bound-Locked-Install-20261006.sh | 13237 | `57d2b385ebfec11a69db0568bf2c0f5af476c5bc7fc6ff413c41e2df7779282a` |
| observed-system-npm-result.json | 7871 | `e31047fb39041ea71c7ff9a9be312bf791e2775eac1fb19b7088a0c6229aebba` |
| input-ledger.json | 279 | `ce30b197eb5e28453f650ac562db312d97638b24b3ad4c3aa06deb452de8aaa8` |
| binding-repair.patch | 11767 | `dcb83eae195f2e84fbecc28babcdd2fc2c0874b3a5e0a38ae93c07492c6665fd` |
| review-notes.md | 1537 | `a135df5da1e4a0ff02756746c0cb4ddb6df56e81d2b1034ae2d3e7b27b38986b` |
| owner-checks.json | 1692 | `aadc44d710e31b90ba280d4012732810c7a09d7d030269f14044e91362582520` |
| freeze-ledger.json | 712 | `73b06cb767e0df72e815aed54e2a14422434de1bb27ff576ed9d84a372c0c5f6` |
| bound-locked-install-test-results.json | 30883 | `313baced76752ff282848ca12a13e6d145c0055520e56985744b17c869932552` |
| bound-locked-install-test-report.md | 5918 | `65707c530d59e0bf969e1071fb5c70b869a01f6bde73a8b5e338957a114082a5` |
| bound-locked-install-tests.py | 69308 | `04c12ca559d99d2ffd7ca160b0d9b204c8790bec18fd1c2067452a1c97ca08c3` |
| bound-locked-install-child-fixture.py | 915 | `4820cef634e9e6134770611975342d781436cd5f223514c623fe4e3a80823e42` |
| owned-local-runtime-provenance.json | 1663 | `fd6769ebb81cc0d70c4c42f90a9d38a5c28e44a57e7f817b4d4063b5f39be06f` |
| make-command.py | 1471 | `4e2f309b6e5fcd1f3889fd27f0b566521990720d1f0080e1fac6993820883900` |
| make-report.py | 17737 | `f7c982960fcda246069a684004ee53e64ea63b5ea057e41976d43e3149928c0e` |
| bound-locked-install-preliminary-notes.md | 1798 | `7c5ae14962b68fe7918d7cb02cd80a770753e267d0854a01c6080f4ff8a97dcf` |
| bound-locked-install-test-report.preliminary-cleanup-trigger.md | 6192 | `97eb38718867a50daeb7c786686ec28a005557482fcb99aa14c2c564287afaa1` |
| bound-locked-install-test-report.preliminary-fixture-setup.md | 24385 | `5a35e083dc3a327c919b42a891f20c5579e24bdae44f4eb66200a13f1b6f0037` |
| bound-locked-install-test-results.preliminary-cleanup-trigger.json | 31994 | `0a7ba41a23eff27e236e7b9916f318e363d19c02f3664d0e7503c27ed398f800` |
| bound-locked-install-test-results.preliminary-fixture-setup.json | 88585 | `b2d4be69b47be4e2cd3667550522f956f08bfbc4679d7e7a4552b31b041a8a07` |
| bound-locked-install-tests.preliminary-cleanup-trigger.py | 69066 | `5ee2b2c6ba0a8e4865b796f1fb65157197687598dd20169e8735b59e0c9a26a5` |
| bound-locked-install-tests.preliminary-owner-refusal.py | 67102 | `a8cd1e3a04327649caf655872191fbcb6a9b66c6aeb94d1de2c83b860f2590ab` |
| owner-checks-preliminary.json | 296 | `2001d7c8e0de80bfc13a1f569e85dd86be6311ac6cb0b1d72522265c98640dab` |

The archive verifies every member against SHA256SUMS.txt. The final report and archive hashes are recorded separately in the assembly result to avoid self-referential hashes.
