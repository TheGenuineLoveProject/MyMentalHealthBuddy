# Combined release qualification — executed continuation, release NO-GO

## Source and prerequisite integration

- Application base HEAD: `e8b80674d1ebb641f248a7c79997d130efdd63e7`.
- #51 merged at that commit through the existing process; #58 previously merged
  at `5f06faa0a9c0a3097988b733d6f35c1972e5e8d7`. Neither was reimplemented.
- Committed billing bounds at `f8259b1cba66c6f50063dda513dc05199f638d9d`
  remain intact. No legacy assignment, deletion, backfill or configured migration.
- Final candidate SHA-256:
  `c835da02e70e6ef0d5671757f7ca884ddb151028ec8bfc16383dd45c65e89ecd`.
  Definition: sorted union of tracked and nonignored untracked file paths,
  excluding docs/, attached_assets/, .local/, .agents/ and nonfiles; hash each
  path + NUL + file bytes + NUL. 5,220 files. Generated ignored build outputs
  and evidence are not part of this source fingerprint.
- Working tree contains the changes below and evidence, not a new commit.
  Test-harness changes do not alter the delivered server's authorization.
- Latest task records: #51/#58 MERGED; #60 IN_PROGRESS. It briefly displayed
  WAITING_FOR_INPUT, but the final read no longer reports that blocker.
  Available metadata does not expose another worker's live execution.
  This ledger describes work actually executed in this continuation, not a claim
  that another worker was resumed or #60 completed.

## Actual changes

1. `AdminGuard.jsx`: return immediately when a verification belongs to a
   cancelled effect or replaced token, including after JSON consumption.
   Previously a cancelled successful response could fall through to clearing
   the tab's valid exchanged-admin session. Current invalid credentials still
   clear and redirect; no server expiry, role or revocation check changed.
2. Three focused AdminGuard regressions: delivered response after cancellation,
   rejected old response after token replacement, and active rejection.
3. Administrator operation test substitute now supports billing transaction
   callbacks. Real session SQL remains real; business SQL remains an explicit
   substitute. This does not itself prove PostgreSQL rollback/timeouts.
4. New isolated release-package supervisor: persistent fixture-owned database
   and app restart handshakes; graceful shutdown. It is not deployed or added
   to the configured workflows.

## Installation and release package

PASS: git archive of the merged source into `/tmp/mmhb-clean-pHxVBV`, genuine
`npm ci --no-audit --no-fund` with no inherited application secrets and no copied/
symlinked existing node_modules. Lockfile hash stayed unchanged.

PASS: dependency-patch verification (including six test groups), TypeScript,
frontend build and server-package construction. The previous linked-bcrypt
package failure did not recur. This is not a fresh universal vulnerability scan.

The actual deliverable `dist/server.mjs`, its 34 packaged runtime dependencies
and packaged frontend booted at port 6088 against disposable PostgreSQL 58109.
Only the built deliverable was copied into this runtime, not source node_modules.
Provider discovery was substituted; a test-only preload blocked outbound
connections and side-effecting subprocesses. An unusable synthetic constructor
key allowed the bundled SDK to initialize, not contact a provider.

After the guard change, the existing fresh installation was retained, then its
type check, frontend build and package construction passed again. Updated assets
were installed into the isolated package and a genuine app restart was observed.
No configured main workflow restart, deployment or production operation occurred.
The fixture initializes session storage only on its new disposable database.
Private-history configured-store activation was not performed.

## Executed checks and retained failures

| Requirement | Result / scope |
|---|---|
| Recovery/private ownership API suite | PASS: 27 tests on combined source |
| Session boundary process checks | PASS: restart-persistent revocation, active session, DB failure denial, family/refresh expiry, account revocation/removal |
| Private-history process restart | PASS: full reopen, exact retry, rollback read-only, retained operations and preexisting data |
| Recovery restart/timezones | PASS: four timezone combinations; fresh/expired/reused links, login, exact journal reopen/retry |
| Older clients without stable IDs | Observed separate records; no duplicate-prevention claim |
| Billing focused tests | PASS: 20 |
| Administrator operation matrix | Initial 383 PASS / 8 FAIL: outdated business DB substitute lacked transaction API. After substitute repair: 391 PASS. Real session store plus substituted business effects, not 391 full-package browser journeys |
| Guard regressions | PASS: 3 |
| Type/frontend/server-package builds after guard edit | PASS |
| `npm test` | FAIL: authentication-contract BASELINE self-test. All three pinned auth/refresh/account hashes differ from current source. Pins were not changed to manufacture success |
| Remaining pipeline checks run independently | PASS: safety guardrails, Stripe contract, rate-limit, HealthKit, foundation. Not live provider acceptance; these passes do not erase `npm test` failure |

Sanitized raw logs: `.local/qualification/e8b80674/`, including initial admin
failure and successful rerun. Original temporary logs are not the sole evidence.

## Genuine billing failure, retry and restart evidence

Browser evidence: `docs/evidence/billing-recovery-current.json`, retaining the
initial failure and successful rerun. Browser automation only; no physical device,
onscreen keyboard, native zoom or assistive-technology claim.

Both methods used real synthetic account/admin login or real secret exchange,
not manually signed administrator-shaped credentials. Separate browser contexts
and API clients prevented revoked-token checks from contaminating valid tabs.

| Method | All three healthy reads | Real billing failure after auth | Visible Retry without reauthentication | Captured logout credential after DB restart |
|---|---|---|---|---|
| Account administrator | PASS | PASS: session verification 200, billing 503/55P03 | PASS: keyboard Enter, data restored | PASS: all three reads plus verify-session 401 |
| Secret exchange | PASS | PASS: session verification 200, billing 503/55P03 | PASS: keyboard Enter, data restored | PASS: all three reads plus verify-session 401 |

Fixture seed: exactly three subscriptions, two active/trialing; starter/active 1,
plus/trialing 1, starter/canceled 1. MRR/churn remain unavailable, never invented.
Full subscription and distribution bodies match before/after recovery; overview
data fields match while its generated updatedAt advances monotonically. Evidence
retains those differing timestamps rather than pretending byte equality.

Initial browser FAIL: exchange navigation removed session storage and produced
401s. Those were NOT counted as billing timeouts. After the guard fix, the same
route retained its valid session and rendered billing data. Both methods then
showed actual lock-induced reporting errors and recovered using visible Retry.

Real ACCESS EXCLUSIVE subscription locks caused PostgreSQL SQLSTATE 55P03, not
browser injection or an outer deadline. A live pg_stat_activity waiter snapshot
was not captured this turn; retain the prior pass's observation as prior evidence.
Current failure classification is supported by actual PostgreSQL error logs.

The first supervisor DB/app restart preserved active sessions and all three
seed rows. After both captured credentials were actually logged out, a SECOND
supervisor DB restart was observed: 16 before/after revocation checks passed,
with three/two seed counts intact. See
`docs/evidence/billing-revocation-restart.json`.

Exact restart-response evidence is incomplete: account overview (apart from its
timestamp) and distribution compare equal in retained JSON. Account subscriptions
have a report-format mismatch in masked userId (Unicode ellipsis versus three
ASCII dots); all other fields match, so this is not evidence of record mutation.
Exchange pre-restart bodies were retained only as a narrative, not complete JSON.
Do not present those two gaps as exact full-body restart-comparison passes.
See `docs/evidence/billing-complete-restart-comparisons.json`. This limitation
does not erase the separate successful before/after lock-and-Retry comparisons.

Actual same-connection helper test: backend PID 2335 retained lock_timeout=0 and
statement_timeout=0 before, after success and after failure. A genuine pg_sleep
query through boundedBillingRead failed with SQLSTATE 57014 at 5,007 ms. This
qualifies the helper's statement deadline and transaction locality, NOT a
long-running authenticated billing endpoint.

## Responsive/accessibility limits

PASS, targeted: visible lock errors and keyboard-triggered Retry for both methods.
320/375 CSS-pixel layouts had no document-wide overflow; tested controls were
in-view and unobscured. The table has a focusable horizontal scroll region.

UNRESOLVED: tested End/ArrowRight attempts did not move that table horizontally.
Other keyboard scrolling mechanisms and every page link were not qualified.
No claim of whole-app keyboard acceptance or WCAG conformance.

Screenshots: initial `0inf7s`, `20n19c`; rerun error states `ub3jlt`, `q9j6xv`;
restored data `tneqc6`, `4otqt6`; narrow focused controls `ewk5xp`, `3hgt8u`.

## Cleanup

PASS: zero lock waiters and zero idle transactions immediately before shutdown.
Fixture locker processes were released. Supervisor exited 0 after app shutdown
and PostgreSQL fast shutdown. Direct checks found no PostgreSQL server and both
6088/58109 closed. Both administrator-suite clusters were stopped; reset-suite
temporary directories were removed by their harness.

`docs/evidence/combined-fixture-cleanup.json` preserves this verification.
Disposable database files/credential receipts remain restricted in /tmp for
diagnosis, not running. Sanitized logs were saved before shutdown; credential
receipt files were not copied to project evidence. No .replit diff was introduced.

## Remaining gates and next action

FAIL / unresolved:
- Review and repair the stale pinned authentication-contract gate without
  silently accepting arbitrary source changes; then rerun the complete npm test.
- Resolve/verify narrow table keyboard scrolling and remaining final browser
  coverage. Account-history unavailable/unconfirmed-save warnings were visible:
  successful billing does not qualify private tools or activate their storage.

UNRUN this continuation:
- Billing connection failure after authorization (distinct from lock failure).
- Exact restart-response comparison gaps noted above.
- Genuine authenticated billing endpoint statement timeout (helper exercised).
- Complete final-package operation matrix, refresh/logout races on this package,
  broad private-surface multi-tab/late-response/editor failure acceptance.
- Actual screen reader, native zoom, physical-device/onscreen-keyboard checks.
- Fresh production runtime-target/schema/rollback review and any live delivery.

APPROVAL-BLOCKED: production session cutover/window/forced reauthentication and
any separately required configured private-history storage rollout. Development
session activation remains completed and was not repeated.

Release NO-GO. Upstream merge and clean-install/package gates are now cleared;
final application acceptance is not. Next focused work: repair the authentication
contract verification integration while preserving its drift-detection intent.
The existing #60 owns remaining qualification; no replacement task is needed.
Estimate remains conditional 2–4 focused passes for remaining integration,
browser/privacy coverage and production preflight, not a promised date.
