# Authentication verification continuation — partial qualification

Base: 018a1d9aa297cb92659baec93de5662a0e400c52, clean before edits.
Source changes: reviewed literal verifier pins and provenance documentation only;
no application authentication or UI behavior changed. The prior candidate's
AdminGuard repair and merged prerequisites remain intact.

See authentication-contract-baseline-review.md for each pin's provenance.

## Executed now

- Disposable negative-check copy: baseline exit 0; each of three altered source
  files and three missing source files exit 1; malformed package JSON, missing
  package JSON and incorrect pipeline each exit 1. All ten expected outcomes
  observed. Temporary mutation copy removed. Checker assertions unchanged.
- Complete npm test: first exit 0 used default port 5000 health probes; exclude
  it from isolated acceptance. These were health GETs, not customer operations.
- Explicit isolated target first exited 1 before fixture readiness; preserved.
- After readiness, complete npm test with VERIFY_BASE_URL=http://127.0.0.1:6088
  and CI=true exited 0. No subset substitution. Includes typecheck, authentication
  checker, safety, Stripe contract, rate-limit, HealthKit, foundation and TLS.
- Session-boundary process suite exit 0; disposable recovery/ownership suite
  exit 0, 27 tests passed.

Installation: reused the previously genuine clean-installed qualification copy
at /tmp/mmhb-clean-pHxVBV, updating only the reviewed verifier. This was NOT a
new clean installation this turn. The unchanged previously built deliverable
booted against a newly created disposable PostgreSQL fixture, with outbound
barriers and synthetic credentials. No application build inputs changed.
Earlier administrator/billing/browser successes remain prior evidence.

Fixture /tmp/mmhb-full-yT9vEc: app 6088, PostgreSQL 50751. Graceful supervisor
exit 0, database_stopped=true and pg_ctl reports no server. Negative-test copy
and recovery-suite database cleaned up. Machine-readable fingerprint and port
cleanup observation accompany the saved evidence.

## Not completed in this continuation

Exact full billing restart captures for both login methods; endpoint-level
statement timeout and post-authorization connection outage; narrow table keyboard
repair; reachable private-tool warning diagnosis, two-identity/retry/full-content
browser acceptance. No new proof for those gaps is claimed.

Screen reader, native zoom and physical-device checks remain UNRUN.
Production compatibility review remains pending qualification; production
cutover/timing/forced reauthentication remain APPROVAL-BLOCKED. Development
activation was not repeated. No configured data changes, publication, spending
changes, messages or payments.

Release NO-GO. The authentication-contract regression blocker is resolved, not
the whole qualification task. Continue under existing #60; no replacement tasks.
Next work: exact-response capture and endpoint failure/recovery in the disposable
billing fixture, followed by the remaining UI/private-history acceptance.
Retain a conditional 2–4 focused-pass estimate; no date or allowance guarantee.
