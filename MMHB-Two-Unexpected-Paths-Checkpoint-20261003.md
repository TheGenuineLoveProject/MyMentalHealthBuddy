# Exact cause of the monitor checkout rejection

The latest workspace inspection completed successfully and reported a stable metadata snapshot. It proves the previous CHECKOUT_SCOPE rejection is caused by exactly two unexpected untracked paths. Their identities are not present in the capture, so neither removal nor a broader exception is justified.

| Observed gate | Actual result |
|---|---|
| HEAD | `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e` |
| Complete Git tree | `f15edf60900ffe2cb91f55809c762ab64f604af7` |
| Branch | `mmhb/deploy-ed35be885b6d` |
| Tracked changes | 0 |
| Untracked paths | 306 |
| Exact runtime path inventory | MATCH: 302 paths |
| Runtime path-set SHA-256 | `12b103333ce8c092849989d4f8752d660873ce40ba2b1276c85512a01c5e35bb` |
| Reviewed qualifier | MATCH: `738da9cc13154cde768530eebf9e2138e57722b25f531e7a6ad623ffc83f4027` |
| Reviewed report | MATCH: `20db44fb37ac66cdead0b783c5998441090fc3b3bb101ba0a630081b2ff76e12` |
| Sole rejected condition | UNEXPECTED_APPLICATION_OR_ARTIFACT_PATH |
| Unexpected path count | 2 |
| Source writes / account queries / deployment | 0 / 0 / false |

Uploaded capture SHA-256: `4d0a35a21bc30dac30ffd9168f6f9b198acd1c7190f9aea702b2bf998c6ac892`.

Verified Shell SHA-256: `26d524d10274c04bd3e7d396c7f2554a4ad4c41508c89e40904f55a017b83672`.

## One next gate

The supplied inline Shell command prints only the two unexpected relative filenames as JSON. It checks the expected source identity, retains the exact 302-path inventory digest, requires both reviewed artifact names and exactly 306 untracked paths, and verifies unchanged identity/raw status before emitting the filenames.

No untracked contents are opened or hashed. No files are moved or deleted. No application imports, package installations, account queries, password tests, HTTP probes, commits, pushes, merges or deployment occur. Git replacement objects are disabled, alternate Git environment variables and credentials are excluded, optional Git writes are disabled, hooks/filesystem monitoring are disabled, and each Git command has a 30-second timeout. Git performs its normal repository metadata reads; this is not OS-level isolation.

This name-only query does not recheck artifact content hashes or the eight application source pins. Those remain in the existing qualifier; their previous successful artifact inspection is not reported as a new qualification pass.

## Tests actually run

Eight cases passed in disposable real Git repositories:

1. Only the two unknown names are emitted; spaces/newlines are JSON-escaped.
2. Wrong source tree is blocked.
3. Tracked source edit is blocked.
4. A third unknown path is blocked.
5. A missing unknown path is blocked.
6. A missing reviewed artifact status path is blocked.
7. Changed runtime inventory with the same count is blocked.
8. Concurrent external fixture path change is detected before names are emitted.

Direct file-content reads by the inspector were instrumented and remained zero. Fixture files were preserved in the first seven cases; the final case deliberately adds an external fixture file to test drift detection. Fixture root/HEAD/tree/branch substitutions exist only in the test harness. The delivered inline Python is identical to the tested module and Bash syntax passes. The real workspace is unavailable to this session; target execution remains pending.

## Checkpoint status

COMMAND_ID=MMHB-IDENTIFY-TWO-UNEXPECTED-PATHS

ROOT_CAUSE=EXACTLY_TWO_UNREVIEWED_UNTRACKED_PATHS

CAUSAL_OWNER=MONITOR_QUALIFIER_CHECKOUT_SCOPE

QUALIFICATION=PASS:8_NAME_INSPECTOR_FIXTURES_AND_SHELL_SYNTAX

MUTATION=NOT_RUN:READ_ONLY_FILENAME_INSPECTION

APPLICATION_PINS_REGRESSION_BUILD_BROWSER_CI_DEPLOYMENT_PRODUCTION=NOT_RUN:TARGET_QUALIFICATION_REMAINS_PENDING

BACKUP_ROLLBACK=NOT_REQUIRED:NO_APPLICATION_MUTATION

STATUS=NEXT_METADATA_QUERY_QUALIFIED_TARGET_PENDING

NEXT_REQUIRED_ACTION=CAPTURE_ONLY_THE_TWO_UNEXPECTED_NAMES

NEXT_ACTION=STOP_AFTER_RESULT

The next command normally takes less than a minute when Git responds promptly. Full-platform release timing remains unestimated. The monitor candidate has not been applied or deployed, and normal sign-in remains unverified.
