# MMHB build-input checkpoint — October 15, 2026 UTC

## Decision

Preserve `client/postcss.config.js`. The owner's new Replit receipt confirms that its working bytes match its HEAD blob and the configuration used in the successful isolated frontend build. The earlier root PostCSS repair remains withdrawn.

The next bounded question is why Replit resolves Autoprefixer 10.6.1 while the reviewed lockfile and isolated installation use 10.5.4. This is an observed difference, not proof of a defective or unsafe package. No downgrade, package install or lockfile rewrite is selected.

## Reconciled evidence

| Input | Isolated qualification | Owner's latest Replit receipt | Conclusion |
|---|---|---|---|
| Client PostCSS configuration SHA-256 | c14012cb0c28be42b5f7f84ff408983939df2597d4037c5409ee47814fc17b10 | Same working and HEAD hash | Configuration bytes match |
| Node | v24.19.0 | v24.13.0 | Same major; different patch versions |
| Vite | 8.0.16 | 8.0.16 | Versions match |
| @tailwindcss/postcss | 4.3.3 | 4.3.3 | Versions match |
| Tailwind | 4.3.3 | 4.3.3 | Versions match |
| Autoprefixer | 10.5.4 | 10.6.1 | Source of difference unresolved |
| Frontend build | PASS; supplemental exported copy | Not run in this receipt | Replit candidate build remains unqualified |
| Deployment | Not performed | Not performed | No new deployment evidence |

The reviewed `package.json` declares Autoprefixer `^10.5.0`. The reviewed original `package-lock.json` has SHA-256 `8ca54798d3e61d5a25638040bcf2f295804bc85eef1724e2a90132ecb24d3254` and selects `10.5.4` at `node_modules/autoprefixer`. The isolated build used a documented registry-URL-only lockfile variant, preserving dependency versions and integrity values. These are historical reviewed inputs; the current Replit lockfile has not yet been read in this cycle.

## Prepared next check

`MMHB-Autoprefixer-Origin-Check-20261015.sh` verifies the known project identity, then reports only:

- Current manifest and lockfile hashes, lockfile format, and Autoprefixer lock entries.
- Declared Autoprefixer ranges.
- Resolved Autoprefixer package location, real location, version and metadata hash from both root and client resolution contexts.
- Whether a root npm shrinkwrap file is present.

It uses `require.resolve` for path resolution and reads metadata; it does not import or execute Autoprefixer. It does not invoke npm, install packages, run a build, start the application, query accounts, modify source or deploy. Registry URLs and environment values are not printed.

Shell and Node syntax checks passed. The same resolver helpers were exercised against the actual isolated dependency tree and found root/client Autoprefixer 10.5.4 at `node_modules/autoprefixer`. An independent agent reviewed the check and found no required correction. This validates the helper's known-path behavior, not its execution in Replit.

## How to interpret the next receipt

| Observation | Interpretation / next decision |
|---|---|
| Current applicable lock entry selects 10.6.1 | Reconcile the changed lock with the reviewed source; do not assume the old build qualifies it |
| Current applicable lock entry selects 10.5.4 but resolved package is 10.6.1 | Installed package differs from that lock entry; establish a reproducible isolated install before a qualified build |
| Root and client resolve different directories | Examine nested resolution and identify the package actually selected for the client build |
| Resolved real package path is outside the workspace | External resolution contributes to the observed build environment |
| Root shrinkwrap exists | Package-lock alone does not establish npm install authority; inspect shrinkwrap before selecting an install |
| Empty entries with lockfile version 1 | This lookup does not cover the legacy dependency representation; do not infer package absence |

No interpretation authorizes a blind reset, deletion of node_modules, dependency downgrade, lockfile rewrite, or competing edits by another thread.

## Execution record

```text
COMMAND_ID=MMHB_AUTOPREFIXER_ORIGIN_PREPARATION
ISSUE_ID=MMHB-BUILD-INPUTS-AUTOPREFIXER
PRIMARY_DOMAIN=BUILD
AFFECTED_DOMAINS=DEPENDENCIES,TESTING,DEPLOYMENT_PROVENANCE
BASELINE=CONFIGURATION_CONFIRMED;AUTOPREFIXER_VERSION_DIFFERENCE_OBSERVED
ROOT_CAUSE=UNKNOWN_FOR_VERSION_DIFFERENCE
CAUSAL_OWNER=DEPENDENCY_RESOLUTION_SOURCE_PENDING
REACHABILITY=BUILD_PLUGIN_DECLARED;CURRENT_PACKAGE_ORIGIN_PENDING
IMPACT=ISOLATED_BUILD_DOES_NOT_QUALIFY_DIFFERING_REMOTE_INPUTS
REPAIR_SELECTED=NONE_PENDING_DIAGNOSIS
AUTHORIZED_SCOPE=READ_ONLY_DEPENDENCY_ORIGIN_INSPECTION
QUALIFICATION=CHECK_SYNTAX_PASS;RESOLVER_KNOWN_PATH_PASS;INDEPENDENT_REVIEW_PASS
BACKUP=NOT_APPLICABLE:NO_LIVE_MUTATION
MUTATION=NONE_TO_REPLIT
EXPECTED_DIFF=NONE_TO_REPLIT
UNEXPECTED_DIFF=NOT_MEASURED_REMOTELY_THIS_TURN
SECURITY=NOT_RUN:READ_ONLY_BUILD_METADATA_CYCLE;NO_SECURITY_DEFECT_ASSERTED
TYPECHECK=NOT_RUN:NOT_RELEVANT_TO_METADATA_RECEIPT
LINT=NOT_RUN:NOT_RELEVANT_TO_METADATA_RECEIPT
TEST=RESOLVER_KNOWN_PATH_PASS;APPLICATION_TESTS_NOT_RERUN
BUILD=NOT_RUN:CURRENT_REPLIT_INPUTS_PENDING_RECONCILIATION
RUNTIME=NOT_RUN:NO_APPLICATION_START
ACCESSIBILITY=NOT_RUN:NO_RENDERED_APPLICATION_CHANGE
SAFETY=NOT_RUN:NO_APPLICATION_OR_CONTENT_CHANGE
PRIVACY=NO_ACCOUNT_QUERY;NO_ENVIRONMENT_OR_REGISTRY_URL_DUMP
PERFORMANCE=NOT_RUN:NOT_RELEVANT_TO_METADATA_RECEIPT
COMMIT=NOT_RUN:NO_APPLICATION_REPAIR_SELECTED
REMOTE_SYNC=NOT_RUN:NO_APPLICATION_REPAIR_SELECTED
CI=NOT_RUN:CURRENT_CANDIDATE_NOT_YET_QUALIFIED
DEPLOYMENT=NOT_RUN:RELEASE_GATES_OPEN
PRODUCTION=NOT_VERIFIED_THIS_CYCLE
ROLLBACK=NOT_APPLICABLE:NO_LIVE_MUTATION
RESIDUAL_RISK=DEPENDENCY_INPUT_EQUIVALENCE_AND_EXISTING_RELEASE_GAPS
STATUS=CONFIGURATION_RECONCILED;DEPENDENCY_ORIGIN_PENDING
NEXT_REQUIRED_ACTION=RUN_READ_ONLY_ORIGIN_CHECK_AND_RETURN_RESULT
NEXT_ACTION=STOP
```

## Release state

The repaired release remains NO-GO pending reconciliation of build inputs and the existing exact-candidate test, packaged-boot, database/session-revocation, private-data isolation, browser, accessibility, deployment-provenance and recovery evidence. This cycle supplies neither a completion percentage nor a defensible completion ETA or revenue forecast.

The operating directive's one-blocker and evidence-before-mutation requirements govern this scope. Existing deployment authorization does not turn incomplete qualification into a passing release.

References consulted: npm's package-lock documentation describes the recorded dependency tree and shrinkwrap precedence: https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/ . npm's ci documentation describes frozen installs and removal of an existing node_modules directory: https://docs.npmjs.com/cli/v11/commands/npm-ci/ . No npm ci command is being issued for Replit in this checkpoint.
