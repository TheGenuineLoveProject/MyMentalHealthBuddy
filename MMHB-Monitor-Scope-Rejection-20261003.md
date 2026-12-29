# Monitor checkout-scope rejection — 2026-10-03

The new target run stopped at CHECKOUT_SCOPE before the monitor regression tests. The failure output preserves the expected source identity, but does not identify which scope predicate failed. Application integration and deployment were not performed.

## Evidence and interpretation

- Reported HEAD: `459f3956ecf5435a9f37d51c4f32c989ebcd9e7e`.
- Reported complete Git tree: `f15edf60900ffe2cb91f55809c762ab64f604af7`.
- Reported branch: `mmhb/deploy-ed35be885b6d`.
- The uploaded executed Shell block exactly matches the preceding delivered adapter (SHA-256 `733dfd35584ac79503ad8c931d00462a5557af26762765f9ed5021cfd8f13dca`).
- The new pasted status contains 258 rows. They are exactly the first 258 rows of the preceding 304-row capture, ending midway through the sorted runtime manual-file list. This suggests an incomplete capture and does not establish that the remaining files were removed.
- No CHECKOUT_POLICY line or successful qualification RESULT is present.
- The exact failed scope predicate remains unknown. The expected 302-path inventory and both artifact pins are retained; they are not changed to match a possibly incomplete paste.

The causal owner under investigation is the checkout predicate: tracked status, exact runtime path inventory, exact artifact status, or an artifact digest. This is separate from the unresolved login cause.

## Next bounded action

The supplied Shell command runs a read-only inspector. It reproduces the adapter's scope conditions and returns compact complete counts, path-set digest, the two known artifact fingerprints, stable before/after metadata, and specific rejection codes. Runtime file contents and other untracked file contents are never read or printed. It does not execute the qualifier, import the application, query accounts, attempt sign-in, install packages, change source, commit, push, merge, or deploy.

Git replacement objects are disabled. Git credentials/alternate-state environment overrides are excluded, optional writes are disabled, filesystem monitoring and hooks are disabled, and each Git operation has a 30-second timeout. Source identity and project identity are checked. Eight application source pins are not tested by this metadata-only command; the existing qualifier retains that next gate.

`READ_ONLY_SCOPE_INSPECTION_COMPLETE` means metadata inspection completed. `reviewedScopeMatches` separately reports whether the existing adapter's conditions hold. It does not mean the monitor candidate or production platform is qualified. `metadataSnapshotStable` covers identity, raw status and the two artifact hashes, not full application bytes.

## Qualification actually performed

13 synthetic cases passed in disposable real Git repositories:

1. Exact 302 runtime paths and two pinned artifacts recognized.
2. Missing runtime path identified.
3. Equal runtime count with a changed path digest identified.
4. Extra application upload identified.
5. Tracked source edit identified.
6. NUL-delimited tracked rename counted correctly.
7. Report digest mismatch identified.
8. Qualifier digest mismatch identified.
9. Missing report identified.
10. Artifact symlink rejected without reading its target contents.
11. Wrong complete source tree stops inspection.
12. Credential, preload and alternate Git environment overrides excluded.
13. Concurrent external fixture path change detected.

Runtime-content reads were instrumented and remained zero. Fixture files were preserved in the first 12 cases; the final case deliberately changes one fixture path externally to test drift detection. The delivered Shell's Python AST matches the tested module and Bash syntax passes. Fixture root/HEAD/tree/branch substitutions occur only in the test harness. The real target workspace is inaccessible from this session; target execution remains pending.

## Deterministic checkpoint

| Gate | State |
|---|---|
| Command | MMHB-INSPECT-MONITOR-SCOPE-REJECTION |
| Issue | CHECKOUT_SCOPE reason is obscured |
| Repair selected | Read-only, specific scope-reason reporting |
| Qualification | PASS: 13 inspector fixture cases and Shell syntax |
| Application mutation | NOT_RUN: scope inspection only |
| Unexpected application diff | NOT_RUN: target inaccessible; no target writes issued |
| Backup / rollback | NOT_REQUIRED: no application mutation |
| Runtime contents / account queries | NOT_RUN: excluded from scope |
| Typecheck / lint / frontend build | NOT_RUN: metadata-only inspector |
| Monitor regression tests | NOT_RUN in this target attempt; prior local candidate fixtures passed 32 cases |
| Browser / runtime / safety / accessibility | NOT_RUN: no platform behavior changed or probed |
| Commit / remote sync / CI / deployment / production | NOT_RUN: no application integration |
| Next single gate | Run the supplied inspector and review its compact RESULT |

Inspector Shell SHA-256: `a23c7b303564214970952b71ba8b322472e0260dd9f84d4e450a538407569b28`.

Uploaded capture SHA-256: `97f31b9e5171eae75c1e9e1c521a462102481d4ec57fe6f1a7874764d101cc46`.

The check normally takes less than a minute when Git responds promptly. Full release completion remains unestimated: normal sign-in, application integration, browser checks and production verification are unresolved. No production completion claim is made.
