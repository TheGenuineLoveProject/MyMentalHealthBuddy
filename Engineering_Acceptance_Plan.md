# Engineering milestone and full qualification plan

Prepared October 9, 2026. **Proposed acceptance work; not new application test evidence.** GitHub repository access and selected source reads are available, but the latest reported full candidate/final working fix has not been reconciled or imported. Preserve the original Task #60 scope and NO-GO status. See `Repository_Reconciliation.md`.

## Current source handoff

Reconcile `TheGenuineLoveProject/MyMentalHealthBuddy` with the actual Replit working files including the final requested fix. The inspected GitHub `integration` snapshot is dated October 3, before the last supplied October 9 report. Committed HEAD alone can omit intended uncommitted/untracked repairs. Use ordinary source controls; no new Replit AI request or GitHub setup is needed.

Include frontend/server source and runtime assets; package manifests and matching lockfile; runtime-version and build/package configuration; schemas and migration source; sanitized variable names/example settings; tests and qualification/fixture scripts; controlled provider substitutes; `replit.md`/`AGENTS.md`; the owner acceptance attachment; canonical evidence ledgers; final-fix diff/summary and real test output; and a manifest of branch/commit, export time, dirty files, exclusions and fingerprint algorithm.

Exclude credentials, credential-bearing connection strings, real private records and captured authentication credentials. Use fresh synthetic identities. Inspect archive paths and contents before extraction/use; do not overwrite the preserved incoming state.

On receipt, identify the actual candidate and inspect scripts/routes/providers before choosing commands. Reconcile the final fix and avoid reimplementing completed repairs. Discover the supported draft persistence contract rather than silently changing it.

## Weekly Reflection cases

Use a supported-size payload containing multiline Unicode, combining characters, emoji, leading/trailing spaces, blank lines and trailing newlines. Compare the complete persisted content without trimming or normalization.

| ID | Procedure | Required result |
|---|---|---|
| WR-01 | Save; retain confirmation; reopen; navigate without editing. | Exact content reopens. Any remaining navigation warning must correspond to actual unsaved fields/pending work. Diagnose the whole editor before calling it false. |
| WR-02 | Edit after confirmed save, then navigate. | Saved clears and meaningful unsaved-work protection remains. Never disable it globally to remove one warning. |
| WR-03 | Cause a controlled save failure after draft entry. | Full editable draft survives; no false Saved; readable accessible error and deliberate Retry. Injected faults and real storage failures are labeled separately. |
| WR-04 | Restore availability, observe requests, then explicitly retry. | Reconnect does not resubmit automatically. Retry saves/reopens exact current content and clears stale failure correctly. |
| WR-05 | Hold version 1 save; edit version 2; deliver version 1 success. | Version 2 remains intact and unsaved. Old success cannot mark new content Saved or clear dirty state. |
| WR-06 | Hold an earlier failure; complete a newer save; deliver earlier failure. | Old failure does not resurrect an error or undo confirmed state. Evidence proves delivery to a surviving consumer. |
| WR-07 | Hold version 1 failure; edit version 2; deliver failure; retry. | New draft survives; deliberate retry uses current intended content, not obsolete payload blindly. |
| WR-08 | Reopen confirmed record after genuine application restart. Test failed drafts separately under the discovered contract. | Confirmed content remains exact. Same-process reopening is not restart evidence. |
| WR-09 | Exercise supported partial/unconfirmed-save and conflict paths. | Report actual confirmation, preserve unresolved content and offer explicit recovery. No blanket Saved or silent conflicting overwrite. |

Inspect dirty-state calculation across content, metadata, pending saves, history loading and recovery. A correctly triggered warning is not a defect.

## Delivered-response isolation

Hold synthetic A's actual request. Establish B as the **verified** current identity, enter B's distinct draft, then release A's response. Record request ordering, verification completion, delivery to a surviving application consumer and before/after state. Network completion alone is insufficient when navigation destroyed the callback.

| Path | Required assertion |
|---|---|
| A private read/history success | No A content in B editor/history, notifications, cache or draft storage. B content unchanged. |
| A save success | No stale Saved, dirty-state clearing, navigation, insertion or overwrite in B. A legitimately completed server write remains A-owned and denied to B/guest. |
| A read/save failure | No A-specific error/recovery contaminates B. B's current status remains accurate. |
| A obsolete unauthorized response | Cannot clear B's valid credential, redirect B or initiate B's cleanup. Current rejected credentials must still reject correctly. |
| Out-of-order A responses | Assert isolation/newest-content correctness for each actually delivered response. |
| Multiple tabs | Repeat reachable reads/writes/logout propagation; inspect both tabs and account-owned storage. |
| Failed logout | Preserve the discovered existing failure/retry contract. Do not label B verified while transition remains unresolved. |
| Delayed logout completion | Where reachable, check cookies, storage events and cleanup as well as JavaScript guards. An obsolete completion must not invalidate B. |

If the real transition destroys the consumer, record delivered-response browser acceptance as UNRUN. A component regression may support a repair but cannot substitute for that browser scenario. Callback cancellation does not prove a server write was cancelled.

## Remaining full release gates

1. **Candidate/runtime:** exact merged content including dirty files, build/type/full regression/drift checks, genuine clean lockfile install, actual package dependency closure and disposable boot.
2. **All private surfaces:** inventory reachable tools/history/drafts; A/B/guest separation, pending work, exact content, restarts, explicit retry and legacy-format behavior. Unowned legacy canaries stay hidden, unassigned and unchanged.
3. **Auth/operations:** durable captured-token denial, restart persistence, expiry, demotion/removal, dependency failures, simultaneous refresh/logout and both orderings. Preserve completed development activation.
4. **Admin/billing:** actual account-admin and secret-exchange login; truthful empty/populated/unavailable/failure UI; full reachable operation/denial matrix. Retain complete JSON across restart. Distinguish lock failure, post-authorization connection outage, endpoint statement timeout and outer deadline.
5. **Retry/partial/conflict:** identical/concurrent stable-ID retries and conflicting payloads. Report older no-ID clients' observed duplicate behavior.
6. **Registration/recovery/accessibility:** remaining recovery cases and critical browser journeys. Native zoom, real screen-reader announcements and physical-device checks remain UNRUN until performed; ARIA/viewport inspection cannot replace them.
7. **Read-only production review:** endpoint-to-provider-project-to-branch association and active runtime endpoint binding; schema compatibility and revocation-preserving rollback.
8. **Cleanup/ledger:** per requirement, candidate, environment, expected/observed result, evidence, scope and PASS/FAIL/UNRUN/APPROVAL-BLOCKED. Verify stopped disposable services and restored legitimate settings.

The production database hostname is stored privately by the owner and is not recorded in this repository. A hostname alone does not establish the project/branch or deployment binding. Obtain sanitized metadata from an authorized owner/control plane; do not infer identity from similar/different names.

General deployment approval does not resolve the reserved production session cutover timing and one-time old-credential rejection. Production remains read-only in this continuation. Rollback retains revocations or denies protected access, never restores replay of revoked credentials.

## Evidence discipline

Preserve original failures and rerun outcomes. Distinguish owner-reported historical results from fresh reproduction; installed dependencies from fresh install; mocks/injection from real dependencies; harness defects from application defects; compiled source from packaged runtime; advisory review from product approval.

Run meaningful affected tests after changes; repeat broad qualification only when new changes, failures or unresolved concerns justify it. Do not rewrite hashes merely to silence drift detection. Estimates become defensible after source reconciliation and runnable fixture discovery.
