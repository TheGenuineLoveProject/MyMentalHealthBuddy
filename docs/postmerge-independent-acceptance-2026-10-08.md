# Independent post-merge qualification — 2026-10-08

## Candidate and scope

- Base HEAD: `b109f13b81d64e0d33ee39db003464f82bff77fb`.
- Base tree: `ab5cd088732718442d9e0e51596d11711d209d0d`.
- Candidate SHA-256: `f9e61fe5d61f221547da194fb624a10234129b4ce90bb4d59af42c42627029c7`.
- Same fingerprint algorithm as the earlier combined ledger: HEAD plus NUL,
  then sorted changed/untracked non-documentation/non-memory/non-local paths,
  path plus NUL, bytes plus NUL.
- Included edits: `scripts/security/qualify-full-runtime-isolated.sh` and
  `tests/auth/admin-operations-isolated.test.mjs`. No application source edits.
- Administrator/accessibility and session changes are merged. Private-history
  and dependency work remain recorded Active, without a new completion result.
  Accepted final qualification task remains queued behind them. These are
  executed independent checks, not final acceptance of their eventual merges.

## Repairs actually made

The pre-session administrator handler fixture issued legacy JWTs and supplied
no durable-session SQL executor. Reproducing it after the merge yielded
**268 failures and 5 passes**. It now uses actual session issuance and the
actual secret-exchange handler, with real PostgreSQL session transactions in
a guarded disposable Unix-socket fixture. Business/provider effects remain
controlled substitutes, not real messages, customer exports or payments.

Synthetic accounts satisfy the current required name field. Role/deletion
fixtures restore their own accounts between cases. Missing accounts require
401; demotion remains 403. Billing schema metadata is supplied explicitly and
billing provider/database failure requires the current explicit 503 contract.
Cooldown clock advancement is cumulative; test-only access lifetimes accommodate
that clock without changing configured application lifetimes.

Added both account and exchanged-administrator revoked-session denial to
118 route cases. The full-server harness now invokes this suite against its
disposable database. Its new shell wiring passed syntax validation; the suite
was executed separately on that same live isolated full-server fixture.

## Executed results

| Check | Actual outcome |
|---|---|
| Frontend build | PASS, 35.98 seconds, installed dependencies reused |
| TypeScript, no emit/incremental | PASS |
| Actual isolated full server boot/readiness/frontend | PASS |
| Real registration, password admin login and secret-exchange login | PASS in full server |
| Three billing reads, populated data and missing schema, both methods | PASS in full server |
| Account/exchange expiry, removed administrator, demotion | PASS in full-server probes |
| Real disposable database stop/restart and protected-route recovery | PASS |
| Exact journal content after separate server process restart | PASS |
| Revoked administrator remains denied across process restart | PASS |
| Refresh first, logout first, simultaneous refresh/logout | PASS; old and successful successor credentials denied |
| Session-boundary isolated regression | PASS, including actual exchange/logout/replay, separate-process revocation, missing DB failure, OIDC and account removal |
| Recovery/ownership suite | 15/15 PASS |
| Updated real-handler administrator suite | 391/391 PASS |
| Shell syntax and git whitespace checks | PASS |
| Isolated 375px login screenshot | Renders without manifest failure; expected unauthenticated 401 logged |

The administrator suite is a router/guard fixture with actual session SQL,
not all operations through the complete HTTP application. Existing read,
diagnostic and maintenance successes plus write-denial cases do not establish
authorized successful execution of every publishing/customer-affecting write.
No real provider delivery or financial side effect was tested.

## Delivered late-response browser evidence

Fresh browser context, service workers blocked, isolated port 6088 only.
Synthetic accounts registered with actual handlers. Original document at
`/wellness` held A's real HTTP 200 journal response. A second tab performed B's
real login and stored its issued token/user, exercising the existing cross-tab
identity listener. The original document's random window sentinel survived,
and its actual `/api/auth/me` confirmed B with HTTP 200 before release.

B entered a distinctive new draft. The original held A response was released
and consumed: `handled: 1`, `textConsumed: 1`. B's draft remained unchanged,
no A content or stale success/alert appeared. Real journal reads confirmed
the A-only entry existed for A and not B.

Two earlier attempts exceeded the 30-second request deadline and did not
establish consumption; they are NOT counted as passes. The minimized final
attempt did. This closes the delivered-success gap for this gratitude editor,
not every editor or every late-failure interleaving.

Browser evidence references: `xsxrvw` (before release), `iy4j2r` (after release).
Tester: delivered-late-identity. No existing users or configured services used.

## Fixture cleanup

The held isolated runner was stopped after browser acceptance. `pg_ctl status`
confirmed no server running for `/tmp/mmhb-full-zDKY4f/data`, and a socket probe
confirmed isolated port 6088 closed. Temporary evidence files remain; the
configured development workflow and persistent development revocations were
not restarted or changed.

## Remaining gates — NO-GO

- Await private-history and dependency completion/normal merge, preserving
  their ownership. Active records do not independently prove worker liveness.
- Reconcile lockfile/installed versions and verify a genuinely fresh
  installation and complete release package; current build reused dependencies.
- Complete private-surface inventory, legacy recovery, timeout/partial-save/
  conflict cases, and full credential-appropriate operation coverage.
- Complete final native 200-percent browser zoom, control contrast,
  error-announcement, keyboard and utility-control checks. Today's screenshot
  and narrow race test are not full accessibility acceptance.
- Requalify affected checks after upstream changes. Do not transplant this
  passing summary onto a different candidate.
- Production runtime-to-target/schema/rollback preflight was not rerun here.
  Development activation remains completed. General deployment approval is
  recorded; production session cutover, timing and forced reauthentication
  remain reserved. No production changes or publication occurred.

Conditional estimate: 2–4 further focused integration/qualification passes
after upstream completion, not an elapsed-time promise.
