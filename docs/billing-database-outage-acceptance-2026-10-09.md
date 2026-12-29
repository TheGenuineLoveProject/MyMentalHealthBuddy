# Genuine database outage / billing lock timeout — partial acceptance

## Identity and environment

Base HEAD: df8089410019a2345ed8bac911e3807e6a9ce8e2.
Committed billing UI repairs are preserved. Applied, uncommitted source changes:
server/routes/adminBilling.mjs, server/utils/billingRead.mjs,
server/tests/billing-read-bounds.test.js.

Scoped SHA-256:
`c0408e17360851a37738d039ad4e029065af20dd4adda8245607c1f65f89097f`.
Definition: base HEAD + NUL, followed by each sorted source path above + NUL +
file bytes + NUL. Documentation/memory excluded. It is not a whole-app hash.
These source changes survived the unexpected workspace restart.

The actual full server ran at isolated port 6088 with disposable PostgreSQL at
55093, TLS and Unix socket under /tmp/mmhb-full-xZ3trk. Only synthetic accounts
and three synthetic subscriptions were used. Node v24.13.0; browser automation
used the testing environment, not a physical device. No exact browser version
was returned in this pass; do not inherit the earlier pass's browser version.
The installed dependency tree was physically copied, NOT freshly installed.
The frontend was freshly built; outbound provider calls were blocked by the
existing qualification preload.

First boot failed because the workspace preload mocked a different OpenAI package
instance from the physically copied app. Copying the unchanged preload inside
the isolated runtime resolved startup without credentials or application changes.
No configured workflow, database, secret, billing setting or production service
was changed. Disposable session schema initialization was not development
reactivation. No real messages, payments or customer data were used.

## Confirmed defect and applied repair

Baseline: one actual account-admin overview request reached
SELECT COUNT(*) as count FROM subscriptions and waited on Lock/relation behind
a fixture-owned ACCESS EXCLUSIVE lock. At the caller's 8,001 ms abort, PostgreSQL
was still waiting. A separate real administrator-session verification request
returned 200. One app waiter plus two idle connections was below pool max 5.
This was a billing SQL lock wait, not authorization failure, pool exhaustion,
statement timeout or a database lock-timeout event. Releasing the lock ended it.

Repair: each billing SQL read now runs in a transaction with SET LOCAL
lock_timeout=1500ms and statement_timeout=5000ms. Local settings do not persist
on pooled authentication connections. Transaction rollback releases resources
on errors. Overview/distribution failures now return generic 503 unavailable
responses rather than passing raw database error messages to the response helper.
Authorization/session/role checks were not altered.

The lock deadline was exercised against real PostgreSQL. The separate
five-second statement deadline is configured and unit-checked, but was not
independently triggered by a real long-running statement in this pass.

## Endpoint / method / stage matrix

A = actual account-admin login; X = actual administrator-secret exchange.
Both used real handlers, not manually manufactured admin-shaped credentials.

| Method | Endpoint | Healthy seed before failure | Repaired real billing lock | Real DB stopped: auth gate | After persistent DB restart |
|---|---|---|---|---|---|
| A | overview | 200, total 3 / active-or-trialing 2, financial metrics null | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked account token 401 |
| A | subscriptions | 200, three masked synthetic rows | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked account token 401 |
| A | plan-distribution | 200, starter/active 1, plus/trialing 1, starter/canceled 1 | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked account token 401 |
| X | overview | 200, 3 / 2, financial metrics null | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked exchange check UNRUN |
| X | subscriptions | 200, three masked synthetic rows | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked exchange check UNRUN |
| X | plan-distribution | 200, exact three groups above | 503 ~1.5s | 503, generic session unavailable | Active token 200; revoked exchange check UNRUN |

Baseline DB-stop timings (overview/subscriptions/distribution): A 12/8/5 ms;
X 28/5/4 ms. Follow-up DB-stop requests ranged 115–212 ms across six cells;
individual follow-up timings were not retained in the returned report.
No diagnostic leakage was observed. These six outage responses stopped at real
session verification; billing handlers did NOT execute. Do not call this
post-authorization billing-operation network-outage coverage.

All six repaired lock failures were genuine PostgreSQL operations. The tester
observed SELECT/grouped SELECT queries waiting behind the fixture locker and
six SQLSTATE 55P03 events in verbose PostgreSQL logs, with zero 57014 events.
No browser-injected responses were used for this coverage. The recorded timing
is approximately 1.5 seconds per cell, not precision timing or a load test.

After lock release, zero lock waiters and zero idle-in-transaction app sessions
were observed. Original billing totals returned after actual reauthentication.
After the final parent-supervised database restart, direct SQL again reported
three rows / two active-or-trialing, and both active credential types returned
200 for every endpoint. Exact post-restart response-body comparisons and
individual response timings were interrupted; those remain UNRUN, not inferred
from HTTP 200 or SQL totals.

## UI and revocation findings

- PASS: exchanged-admin billing reload under a real lock displayed generic
  reporting-unavailable and an enabled Retry control, not invented zero totals.
- UNRESOLVED: clicking Retry after unlock encountered missing exchanged-session
  browser storage and 401 responses. Reauthentication restored data but is NOT
  successful explicit-retry evidence. Whether other denied-token checks
  contaminated the browser session could not be established.
- UNRESOLVED: account-admin billing reload redirected to admin login; a clean
  still-valid-session retry scenario remains needed.
- During DB outage, already-rendered billing data remained cached until another
  read/navigation. This is not evidence of live availability. Hard reload
  redirected to admin login; command-center errors were generic.
- PASS (limited): 390×844 layout had no document-wide horizontal overflow,
  labelled table scroll regions and visible Back-link keyboard focus.
- UNRUN: requested 320/375px error→Retry journeys on the final repaired runtime;
  do not substitute the 390px observation or prior pass's narrower screenshots.
- PASS before restart: actual account UI logout and exchanged-session logout,
  followed by 401s across all three reads using their ended credentials.
- PASS after restart: captured revoked account credential denied across all
  three reads. UNRUN after restart: revoked exchange credential was not retained;
  an invalid token was not substituted to manufacture coverage.

Screenshots returned: baseline lock context `786bmj`; baseline outage `0p0p6t`,
`6qfkfv`; unresolved billing Retry `on95je`; 390px focus `hq7j43`; outage
unavailable `6lhvic`; recovered billing totals after reauthentication `5198t0`;
environment-reset 502 `ppp1ay`. These are scoped evidence, not whole-app
accessibility or screen-reader acceptance.

## Checks and retained failures

- PASS: frontend build before backend-only changes.
- PASS: 20 tests (17 existing billing read contracts + 3 new billing deadline/
  generic-error tests), and TypeScript no-emit after the backend changes.
- FAIL: release package construction:
  LINKED_PACKAGE_REVIEW_REQUIRED: bcrypt in scripts/build-server.mjs.
  Compilation reached completion before package assembly rejected the installed
  dependency layout. The guard was not weakened; dependencies remain #58's work.
- FAIL retained then corrected: original unbounded SQL lock wait.
- Interrupted fixture restarts: PostgreSQL launched from the tester's foreground
  shell was reaped after the shell returned. The parent restored the SAME cluster
  using a persistent background supervisor. The successful later restart is
  distinct from those failed attempts; no initdb or migration was rerun.
- Final interruption: the workspace/browser environment restarted, destroying
  the disposable runtime and temporary reports before remaining UI acceptance.
  No allowance-denial message was observed. Balance/worker eligibility remains
  unknown; do not attribute this reset to credits.

## Cleanup and preservation

Before the environment reset, the final direct inspection found zero relation
lock waiters, zero blockers, zero idle-in-transaction sessions and no remaining
subscriptions ACCESS EXCLUSIVE lock. The original three subscriptions remained.
Pool capacity was not load-tested.

The platform then reported both remaining parent background supervisors lost
because the workspace restarted. Fresh parent inspection confirmed fixture
directory /tmp/mmhb-full-xZ3trk absent and ports 6088/55093 closed.
Thus no fixture listener remains in the current workspace. This is environment
teardown evidence, NOT a gracefully executed final shutdown or removal of every
temporary setting by a cleanup script. Detailed /tmp logs were lost; this ledger
preserves returned observations, not unavailable raw logs.

The configured preview was also stopped by the workspace reset. It was not
restarted against real providers as a substitute for isolation.

## Task integration / next bounded step / release

Latest records during this pass: #51 IMPLEMENTED (not merged), #58 MERGING with
WAITING_FOR_LOCK, #60 PENDING blocked by prerequisites. This pass neither
changed task ownership nor bypassed their integration. Evidence precedes those
merges and does not qualify an eventual combined candidate.

Next bounded acceptance: restore a new disposable full-runtime fixture of the
then-current candidate, retain distinct ended account/exchange credentials across
a genuine same-cluster restart, and finish valid-session explicit Retry plus
320/375px keyboard checks in isolated browser contexts. Never reuse the destroyed
fixture or label this incomplete pass fully accepted.

Release remains NO-GO: upstream integration, clean installation/package assembly,
final combined acceptance, live-target compatibility/rollback qualification and
the separately reserved production cutover/window/credential transition remain.
General deployment approval is not immediate cutover approval.
Estimate: one focused recovery/browser follow-up for this bounded scope if the
fixture remains stable; broader 2–4-pass estimate remains conditional on upstream
integration and newly observed failures, not a promised delivery date.
