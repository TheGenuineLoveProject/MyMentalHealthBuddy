# Combined application acceptance — bounded pre-merge pass

## Candidate
- Base HEAD: `0bd3f0b64cc03692a46f6be691d0e39f42dc479d`.
- Application code is unchanged in this pass. Pending administrator/accessibility
  work was not in this HEAD. No locked merge was forced.
- Candidate SHA-256: `1dbe2cbe894a7deed5a4284a777b5e5c6910097db2fccb76d9bcd07ef1509f06`.
- Fingerprint algorithm: SHA-256 of HEAD plus NUL, then each sorted changed or
  untracked non-documentation/non-memory path plus NUL, file bytes, NUL.
  Inputs: scripts/security/probe-full-runtime.py,
  scripts/security/probe-full-session-races.py,
  scripts/security/qualify-full-runtime-isolated.sh,
  tests/auth/password-reset-process.mjs.

## Repairs applied
- Require 401, not the obsolete 403, when a deleted administrator no longer
  authenticates. Demoted existing administrators still must receive 403.
- Extend full-server qualification with pre-restart administrator revocation,
  an optional bounded browser lease, real refresh/logout orderings and races,
  populated billing reads and missing-schema behavior through both real methods.
- Apply the prepared session schema only inside the disposable recovery/restart
  fixture, which previously failed before recovery issuance.
- No configured database changes, secrets, customer data, workflow restarts,
  production cutover or publication in this pass.

## Reproduced checks
- Fresh frontend build: passed, 31.65 seconds. TypeScript no-emit passed.
- Actual server esbuild compilation and full source-module runtime boot: passed.
  Reused installed dependencies; NOT a fresh install or packaged release closure.
- Isolated full-server runner: passed (exit 0), disposable TLS PostgreSQL and
  test-only blocked outbound/provider substitutes. Main preview was not used.
- 51 first-process HTTP observations plus restart assertions:
  actual registration, actual password administrator login and actual administrator
  secret exchange; verify-session, browser-health, dashboard-stats, three billing
  reads, health-deep export, scheduler pause/resume through both methods.
  This list is not every protected operation in the application.
- Guest/invalid credentials denied; ordinary billing denied; expired credentials
  of both administrator kinds denied; demotion 403, deleted account 401.
- Two-account and guest journal read/edit/delete denied; owner exact content
  unchanged. Actual server process restart reopened multiline Unicode content.
- Database stopped: protected administrator lookup 503. Database restarted with
  its original socket, port and TLS options: same protected read 200.
  This is actual outage recovery, not a successful restart command alone.
- Exchanged administrator revoked before restart remained denied afterward.
  Account token after logout rejected with 401; assertion remains enforced.
- Additional full-server race probe: refresh-first, logout-first and simultaneous
  refresh/logout all denied original and returned successor credentials after logout.
- Billing: empty compatible schema 200; MRR/churn null rather than invented
  financial metrics. Populated synthetic subscription verified in overview, list
  and distribution through both methods. Missing status column returns explicit
  BILLING_SCHEMA_UNAVAILABLE/503 on all three reads through both methods.
- Scoped session-boundary process suite passed: rotation, concurrent races,
  actual exchange/logout, token-domain/expiry, OIDC stale-session local denial,
  separate-process revocation, missing database, account-wide revocation/removal.
  Local OIDC proof is not external-provider acceptance.
- Scoped isolated password-reset suite: 15/15 passed.
- Separate-process recovery: all four UTC/Los Angeles combinations passed,
  including fresh/expired/reused links, login, exact reopen and same-ID retry.
  Older requests without stable identifiers still create separate records.
- JWT verifier inventory and four actual logout-handler failure checks passed.
- Shell syntax and git whitespace checks passed.

## Browser evidence on the same isolated full application
- Two actual UI registrations; distinct-account journal isolation; exact saved
  content reopen. Two-tab logout returned both tabs to login.
- Offline gratitude save reports unconfirmed save, retains editable draft and
  explains explicit retry. Observed zero auto-POSTs for 700ms after reconnect;
  explicit retry saves, and a fresh journal tab reopens the exact text.
- Synthetic ownerless gratitudeReflections record remained untouched and absent
  from rendered content. Not all historical legacy formats were covered.
- Actual account-admin and secret-exchange forms used. Billing and revenue pages
  rendered truthful empty fixture data and Unavailable financial metrics.
  Missing-schema UI state was not separately exercised in the browser.
- Injected logout503 initially inconclusive (route interceptor hit zero).
  Corrected browser fetch interception hit once; authenticated dashboard and token
  retained with readable failure alert. Restored fetch: actual logout succeeded,
  token removed and login shown. This proves UI response to an injected failure,
  not real-provider delivery.
- Recovery UI: missing token guidance; malformed, expired and reused tokens
  rejected; fresh seeded token reset succeeded and new-password login succeeded.
  Only synthetic token hashes inserted in disposable DB. No real email sent.
  Malformed token is rejected on submit, not initial page render.
- 375px billing/journal reflow and named keyboard skip link observed; isolated
  login screenshot inspected. 200% zoom, full contrast, comprehensive focus/error
  announcement checks and all launchers remain unverified.
- Browser lease expired before the pending-save/logout check could start.
  Reopened the same disposable database/server only for that targeted check.
- A reused browser context then reported logout503 without corresponding server
  evidence. In a mandatory fresh context without inherited interceptors, a real
  journal200 response was held while Saving; actual logout returned200 with a
  server request ID, redirected both tabs to login, and retained the ownerless
  sentinel. Navigation destroyed the release callback. Logout during pending
  work passed; releasing a held response after another account signs in was NOT
  verified. The earlier503 was not reproduced as an application defect.

## Production and release boundary
Read-only managed production checks still show both session tables absent.
Users id/email/role types match the migration's assumptions. No destructive DDL
is in the prepared additive migration. This is not proof of the deployed runtime's
actual connection target; that mapping remains unverified.

Existing deployment metadata reports https://www.mymentalhealthbuddy.com.
This pass did not change or requalify that live deployment.

Development activation was already completed; do not rerun it. Production
session cutover, maintenance timing, and rejection of old user/administrator
credentials remain separately reserved despite general deployment authorization.
Before requesting that cutover, qualify the final merged source and verify the
actual production target. Rollback must retain revocations and session checks or
deny protected access, never reinstate signature-only legacy access.

## Remaining gates / explicit unrun coverage
Release NO-GO. Pending administrator/accessibility merge and final-source
acceptance, complete administrator operation matrix, remaining private tools and
legacy formats, full accessibility checks, real provider delivery, fresh dependency
installation/release package closure, and production target/cutover preflight
are not established by these passing checks. Provider timeouts/partial writes and
all concurrency conflicts are not exhaustively covered.

Planning estimate: 2–4 additional focused passes, conditional on pending changes
and new failures, plus production authorization/preflight time. Not a delivery date.
