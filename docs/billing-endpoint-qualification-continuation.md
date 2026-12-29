# Billing endpoint continuation — intermediate, release NO-GO

## Source and ownership

Base HEAD 0cd04cd1566432c7d021b038940cdb70412e2f80 was clean.
The existing task metadata reported #60 IN_PROGRESS / WAITING_FOR_INPUT.
No local qualification runner was observed before this run. Its pending prompt
and worker steering control were not exposed. No task ownership changed.

The owner's newer retry/browser results are not in this checkout's accessible
ledger. Do not duplicate or overwrite their implementation, or call them qualified
on this checkout without the corresponding source/result integration.

## Executed independent acceptance

Disposable full deliverable, synthetic registration/account-admin login and real
secret-exchange handler; no manually fabricated credentials. The previous
clean-installed dependency copy was reused, not another clean installation.
Fixture billing metadata and three fixed subscription rows were added only to
new disposable databases. Expected totals: three subscriptions, two active or
trialing, starter/active, plus/trialing, starter/canceled; unavailable MRR/churn
remain null.

PASS: all three complete parsed JSON responses before/after actual restart of
the same database, through both login methods. No report-time identity masking
changes. The only excluded comparison field is overview.updatedAt, a generated
report timestamp; both values are retained and monotonic. Sessions remain valid
without signing in again. Source synthetic bodies contain no credentials.

## Real failure and repair

The fixture temporarily replaced its subscriptions table name with a view whose
volatile predicate performs PostgreSQL pg_sleep. This is controlled SQL fault
injection, not an HTTP response substitute. Live pg_stat_activity verified the
actual billing COUNT query reached PgSleep. Authentication remained 200 during
the wait.

Initial FAIL: account overview correctly returned 503 on statement timeout and
on backend termination, but a checked-out pg client emitted an unhandled error.
The unchanged global uncaught handler correctly exited the process one second
later, interrupting subsequent exchange acceptance. The first 503 was NOT proof
of recovery. Preserve billing-endpoint-failures-current.json as failed overall.

Repair: server/db/client.mjs installs a persistent error listener on each pool
client. pg-pool's own idle listener is not sufficient while clients are checked
out. Query/transaction rejection still reaches the route; no auth denial,
transaction timeout, global crash handler or success assertion was weakened.

The rebuilt actual server package passed these reruns:

| Method | Failure stage | Expected / observed |
|---|---|---|
| Account admin | Actual overview SQL statement timeout | 503 BILLING_DATA_UNAVAILABLE, 5.015 seconds, SQLSTATE 57014 |
| Secret exchange | Actual overview SQL statement timeout | 503 BILLING_DATA_UNAVAILABLE, 5.015 seconds, SQLSTATE 57014 |
| Account admin | Terminate observed checked-out billing backend | 503, 0.101 seconds, SQLSTATE 57P01; session stays valid |
| Secret exchange | Terminate observed checked-out billing backend | 503, 0.089 seconds, SQLSTATE 57P01; session stays valid |

This connection-outage proof kills the specific billing backend AFTER real
authorization. It is not an authorization-store outage, full database shutdown,
pool exhaustion, browser deadline, lock timeout or production failure simulation.
Timeout/termination coverage is for overview, not all billing endpoints.

After restoring the fixture table and removing the fault function/view, all
three full billing bodies matched original seed values through both methods.
Session verification also passed after the deferred-exit interval. No idle
transactions or lock waiters remained. HTTP clients explicitly requested recovery;
browser Retry/focus was NOT rerun here.

## Regression and cleanup

- Actual deliverable server package rebuilt successfully after the repair.
- Session-boundary process suite: exit 0.
- Recovery/ownership suite: 27 passing tests, exit 0.
- Full npm test against disposable port 6088: initial startup /ready 503
  caused exit 1. After actual readiness, entire pipeline exited 0, including
  the unchanged reviewed authentication-contract drift gate and TypeScript.
  Both attempts retained. No current-source hash regeneration occurred.
- Frontend code/build inputs unchanged; no new frontend build/browser claim.
- No new clean installation claim; no new 391-test administrator-suite claim.

Three supervised fixtures were shut down. pg_ctl confirms each stopped.
Final fixture locks/functions were released/removed and original table restored.
See billing-endpoint-cleanup.json for closed-port observations and final source
fingerprint. Failed fixture data remains isolated in /tmp for diagnosis.
Logs are retained under .local/qualification/billing-endpoint-continuation/.

## Remaining / not done

UNRUN here: UI keyboard/horizontal table, actual browser Retry after these injected
failures, reachable private-tool unavailable/unconfirmed-save diagnosis and
two-account browser acceptance, screen reader, native zoom, physical device.
The screenshot's additional browser passes remain owner-reported until their
candidate and evidence are integrated. No private/legacy record was reassigned.

No production or configured-data action occurred. Prior read-only inspection
provided a managed-production migration row at 2026-10-09 14:49:19 UTC (six
statements) whose build label c7f50abc... matched a successful deployment build.
This is prior tool evidence, not inference from table presence or deployment ID.
It does not identify the initiating session/approval, deployed Git revision or
live runtime-to-database mapping. Those remain unknown; do not infer an incident.
No fresh production query was necessary in this execution pass.

Production cutover remains separately reserved. Preserve existing tables and
revocations; never roll back to signature-only authentication.

Next: reconcile #60's newer reported retry/browser candidate through its existing
panel/result, then qualify remaining UI/private-history behavior on the integrated
source. Do not create replacement tasks. Conditional remaining effort remains
2–4 focused passes, subject to integration and acceptance results; no promised date.
