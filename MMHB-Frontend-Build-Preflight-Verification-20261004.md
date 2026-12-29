# MMHB — next-gate Shell preflight

## Outcome

A self-contained, read-only Shell command is prepared and tested. It inspects the current frontend build contract and verifies the previously passed monitor checkpoint. It does **not** install packages, run lint/build, apply the monitor patch, import application code, query accounts, test passwords, or deploy.

The actual Replit workspace was not accessible from this execution environment. The command has not been run there. Successful local fixture tests are not production qualification.

## Evidence baseline

The latest readable screenshots supplied by the user show `MONITOR_CANDIDATE_SYNTHETIC_CHECKS_PASS`, 32 monitor cases passed, primary checkout preserved, and no application changes or deployment. They report this source identity:

| Field | Expected value |
| --- | --- |
| Project | `/home/runner/workspace` |
| HEAD | `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e` |
| Complete tree | `f15edf60900ffe2cb91f55809c762ab64f604af7` |
| Branch | `mmhb/deploy-ed35be885b6d` |
| Runtime metadata paths | 302 |
| Sorted NUL-delimited runtime path SHA-256 | `12b103333ce8c092849989d4f8752d660873ce40ba2b1276c85512a01c5e35bb` |

The evidence-directory spelling in the screenshot is visually ambiguous. The command does not guess it: it searches at most 64 task-prefix checkpoint directories and requires exact source identity, eight fixed file hashes, the exact manifest, and the recorded 32 passing test cases. It does not execute those recorded test files or rerun their cases.

## One interactive Shell command

Open `MMHB-Frontend-Build-Preflight-20261004.sh` and paste its **entire contents** into the existing Replit Shell. It is one compound command using a quoted Python heredoc. No uploaded file, saved launcher, additional Python package, or Replit AI interaction is required.

Do not paste the report or response-field labels into Shell. Keep this report and the evidence download outside the project to avoid introducing additional project artifacts.

Share only the resulting `RESULT=` line. If it says `STOPPED`, do not reset Git, remove files, alter pins, weaken the checks, or install/build anyway. Its `failedGate` determines the next narrow action.

Successful preflight means `READ_ONLY_FRONTEND_BUILD_CONTRACT_CAPTURED`; it does **not** mean build passed, login repaired, application applied, or release ready.

## What the command inspects

1. Exact project root, HEAD, complete tree and branch, with Git replacement objects disabled.
2. Raw Git status; tracked modifications are refused. The known runtime path set is checked from metadata only. Other untracked files are not opened, modified or deleted.
3. Eight pinned working source files, each compared with the committed Git blob.
4. The saved passing monitor checkpoint: fixed evidence hashes, manifest and 32 passing result records.
5. Tracked root/client package manifests: build/lint/typecheck and associated lifecycle entries, plus Node engine constraints.
6. The pinned lockfile's install-hook package names, without exposing registry URLs, tokens or credential environment values.
7. Selected tracked root/client Vite, ESLint, PostCSS, Tailwind and TypeScript configuration hashes, with keyword hints for environment loading/network primitives. Configuration modules are never executed.
8. Exact raw status and every inspected file's bytes again after inspection.

Only these script literals are printed verbatim: `vite build`, `eslint .`, `tsc --noEmit`. Other script values are represented by a digest and `WITHHELD_FOR_PRIVATE_REVIEW`. No `.env`, `.npmrc`, runtime-file contents, passwords, cookies, tokens, connection strings, or account data are read by the preflight.

## Actual tests completed here

| Test suite | Result | Scope |
| --- | --- | --- |
| Preflight guard suite | 32/32 PASS | Disposable real Git repositories; source/checkpoint tampering, replacement objects, runtime metadata drift, symlinks, oversized files, exact manifests, redaction and concurrent changes |
| Final Shell wrapper checks | 4/4 PASS | Bash syntax, exact embedded-source fidelity, successful isolated Python heredoc execution in a fixture, wrong-identity refusal |
| Existing monitor regression evidence | 32 recorded PASS cases verified | Existing fixed-hash checkpoint records; not rerun by this preflight |
| Target install/lint/build/browser | NOT RUN | Current Replit build contract still needs capture and review |
| Application/account/deployment changes | NONE | No target access or mutation performed |

The test harness substitutes only the disposable project root, HEAD/tree/branch, synthetic lockfile bytes/pin and checkpoint observed-source metadata. All eight monitor evidence hashes remain unchanged. The actual command's file opens and child processes were instrumented: runtime/private sentinel reads and writes were refused, and only Git subprocesses were permitted. The harness itself reads synthetic sentinel files separately to verify preservation; these are not real runtime files or credentials.

The final wrapper was also executed as a complete compound Shell command using `python3 -I` in disposable fixtures. Neither Node nor npm ran in those command checks. An initial wrapper byte-fidelity check detected an extra trailing newline; it was corrected and the final four wrapper checks passed.

## Fixed source pins

| Path | SHA-256 |
| --- | --- |
| `server/routes/auth.mjs` | `fd4d9d7cfc75e23fc60dde5df5139ffb1fc826a338acf3c9cc7c2faba4ce362c` |
| `server/middleware/rateLimit.mjs` | `b8a8255e03ad0873e57b9a22ea264dfeca9a8c855fc4c4caae9e67e41e19b574` |
| `server/db/sslConfig.mjs` | `5cd34b8606acc79303666990a55bcaa355f67b34a02e0973dacb0d6c534e62fa` |
| `server/app.mjs` | `b45e08aeac03fff78f4bb932b035ada905dad1566298e8b3537957ca553620d7` |
| `server/middleware/requestId.mjs` | `762e7d3dd687d39ac9e34c1902784074c8b4bb0504eb14aaa5aad8f8397c2d92` |
| `package-lock.json` | `b7d2a18cfba708d6bc41d24fa2b18d0dba7e9cf0bea3527586aa62f7d9917112` |
| `client/src/pages/admin/AdminTools.jsx` | `2dd70fd140c676e284a477042e7220dffaa876e9dcb334ebcfd3545dc34d3d34` |
| `client/src/pages/admin/_adminToolsShared.js` | `8f0bfce458055e85a6f176656b2c8f4b5fcf4a47dbc90ef72ba387501bef4a38` |

The evidence bundle includes the preflight, Shell wrapper, both test harnesses and actual JSON results, exact monitor checkpoint files, runtime-path metadata used for synthetic fixtures, and historical source copies needed to reproduce the fixtures. Historical package/source copies are fixture inputs, not an assertion that the current deployed platform matches them.

## Deliverable and test hashes

| File | SHA-256 |
| --- | --- |
| Shell command | `302141050e85fc75558514676fca58395dc03c2843ba28065b9835b8c46bee13` |
| Preflight Python source | `4346df9c50874ed817d6e5070b78ed17f2538b141ea48bbd021a1867869f94ef` |
| Guard test harness | `164cb14e3b9c5517ba74ab11779aa067bac16403da10b49af819f692d4432594` |
| Guard test results | `179fd0877a730fcac555ed453bd6cbfc7508bb9f26ad48ce8a77fc49fc1ac4a7` |
| Wrapper test harness | `4cdd93a6e84e886ecc02ec58924c419e98566bdaffb3d7045d38e69edf359ebb` |
| Wrapper test results | `91f6718f68af118d8494facbfc3e3fc5bb506eb7bfbd5ac95e9286a065c0f316` |

## Limits, next gate, time estimate

This is metadata/source-contract capture, not complete build configuration review. It does not recursively review imports, inherited configs, YAML ESLint variants, package-manager/workspace configuration or custom script bodies. Keyword flags do not establish whether code performs network or environment access. Unknown script bodies remain withheld. Review is required before any package hook or configuration is executed.

Any malformed, oversized, incomplete or symlinked task-prefix checkpoint stops discovery even if a valid checkpoint also exists. This is deliberate fail-closed behavior, not permission to delete an old attempt.

Only raw Git status and inspected-file bytes are claimed preserved. Unopened runtime and unrelated artifact contents are not independently hashed; the command never opens them. Concurrent writers may cause a safe stop. This is not OS-level isolation.

Next single gate: **run the read-only preflight in the actual workspace and review its `RESULT=` build contract**. An isolated locked install/lint/build can be prepared after that review. Browser verification and deployment approval remain separate later gates.

The read-only command should normally finish within about a minute if local Git and storage are responsive; individual Git calls have 30-second timeouts. A complete-platform or login-repair ETA cannot be responsibly established yet. Prior account evidence establishes a password-configured account only in the workspace-selected database, not successful authentication or verified production database identity.

No reset, merge, push, deployment, account query, password check or application repair is authorized or performed by this command. There is no rollback operation needed for a command that only reads inspected files and metadata.
