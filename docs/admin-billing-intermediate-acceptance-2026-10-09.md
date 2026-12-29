# Administrator billing — bounded intermediate acceptance

## Source / scope

Before: clean committed HEAD `9f269af12f70fca7cb94f7125d433b549043fb4f`.
After: same HEAD plus uncommitted BillingViewer.jsx, billingRead.js and
billingRead.test.js under client/src/pages/admin. Previous utility/crisis,
administrator, recovery and session repairs remain unchanged.

Candidate fingerprint:
`c717e104e7f39292b4b220a2ec5d96bfc84483e0172afe822f346cf44277eeb3`.
Algorithm: SHA-256 of HEAD + NUL, then the three sorted source paths, each path
+ NUL + current bytes + NUL. Documentation is excluded.

Final served entry `/assets/index-DB65MXez.js`, SHA-256
`03a73c6bec65421d9c430920f254ea423dbff72cf5acd648e2eba64be2e454d8`;
billing chunk `BillingViewer-Bwut6ZG-.js`, SHA-256
`b87082c3af9db91494cfca78a94c8efa6f7d6d0ae6759a649c3c0d0841b3a9c9`.

This is intermediate acceptance, not #60 completion or final release acceptance.
#51 and #58 retain their owners and saved work. No worker resumption, task
ownership change, configured migration, development reactivation, real-provider
operation, production change or publication occurred.

## Confirmed integration gaps and applied repairs

- Source inspection: plan-distribution endpoint had no rendered billing view.
  Added a read-only distribution table alongside the existing two reads.
- Source inspection: default read had no finite transport/body deadline.
  Added a billing-local 30-second deadline, abort propagation and stale-session
  response rejection using existing session-generation/header helpers.
- Source inspection: missing/malformed lists could be interpreted as empty.
  Validate all three contracts, including HTTP-200 application errors; reject
  malformed data rather than invent zero counts or empty records.
- Added named loading status, truthful error/timeout guidance, explicit Retry,
  persistent return navigation and named keyboard-scrollable table regions.
  Automatic query retries and focus/reconnect refetches are disabled locally.
- Initial browser FAIL at 375px: Shift+Tab from the lower table focused Back
  while its link/focus ring remained above the viewport. Billing-local keyboard
  focus now cancels smooth scrolling and immediately reveals the return link.
  Final immediate and settled reruns at 375/320 passed.

MRR and churn remain Unavailable where the server returns null. No estimates
were added. Backend/session/authorization code and shared utility components
were not changed.

## Environment

Actual full-server application copied into a disposable runtime at
`/tmp/mmhb-full-IPquCo`, HTTP 6088, PostgreSQL 41257, database/user
`isolated_fixture`. Started with an empty inherited environment, synthetic
credentials and the existing network/provider barrier. Disposable session
schema was initialized only in this new fixture; configured development
activation was not repeated.

Browser: Chromium 140.0.7339.16, fresh/cache-disabled contexts with service
workers blocked. Desktop 1280px; mobile CSS viewports 375×800 and 320×800.
Existing installed dependencies were reused. This is not fresh-install evidence.

Both real sign-in methods:
1. Actual synthetic account registration, promotion of only that synthetic
   account in the disposable DB, then actual account-login UI.
2. Actual administrator-secret exchange through /admin-login, using only the
   fixture sentinel. No administrator-shaped JWT was manually manufactured.

Failure/timeout responses described below were browser-controlled substitutes,
not Stripe or real database-outage evidence. No real email, message, customer,
payment, subscription mutation at a provider, or financial transaction.

## Fresh executed state matrix

The three reads are /api/admin/billing/overview, /subscriptions and
/plan-distribution. Both administrative methods were exercised.

| Case | Expected | Observed / status |
|---|---|---|
| Missing dependency: exchange admin | All reads 503, no fabricated statistics | PASS: original incomplete fixture schema gave all three BILLING_SCHEMA_UNAVAILABLE responses and visible error |
| Missing dependency: account admin | Same denial of unverified reporting | PASS: reversible fixture-only tier-column rename gave all three schema 503s; restored afterward |
| Empty: account admin | Actual zero counts, empty lists, unavailable financial metrics | PASS: all three real reads 200, total/active 0, MRR/churn null/Unavailable |
| Empty: exchange admin | Same verified empty state | PASS: reversible synthetic-row backup/emptying gave all three 200 empty responses; rows restored afterward |
| Populated: both methods | Exact synthetic counts and masked rows, no invented revenue | PASS: all three real reads 200; total 3, active/trialing 2; MRR/churn Unavailable; masked identities; distribution count 1 each for starter/active, plus/trialing, starter/canceled |
| Controlled 503: each read, both methods | Visible unavailable error, explicit recovery | PASS: each endpoint independently intercepted; removing substitution and Retry restored actual fixture data |
| Malformed HTTP 200: both methods | No false empty/success | PASS: ok:false and absent-list response rejected; Retry restored real data |
| Transport timeout: all three, both methods | Finite deadline, truthful loading/error, no late success | PASS: six requests, one interception hit per endpoint per admin context; each held beyond 30 seconds and aborted with net::ERR_ABORTED; named loading without figures, then timeout alert; explicit Retry restored real data |
| No automatic recovery submission/read | Error remains until explicit retry | PASS: account-context foreground and offline→online after removing interception produced zero automatic billing requests |
| Guest API | No restricted data | PASS: 401 on all three endpoints |
| Invalid bearer API | No restricted data | PASS: 401 on all three |
| Ordinary account API/UI | No restricted data | PASS: 403 on all three; browser redirected to administrator login without billing disclosure |

In the first follow-up, the account context no longer had session storage, so
its three concurrent timeout paths were initially UNRUN. The tester incorrectly
treated re-login as prohibited. This was clarified: normal synthetic re-login
was authorized. The final follow-up used the existing synthetic account's real
login UI and completed those three paths, without issuing fabricated credentials.

Timeout coverage is concurrent per-endpoint request/abort evidence and aggregate
screen error/recovery, not six individually isolated timeout screenshots.
Controlled 503 coverage was individual per endpoint.

## UI / keyboard / enlargement

- Named loading status explains the 30-second limit and does not show counts
  before verified data. Errors are visible and expose explicit Retry.
- At 320px (document width 310), 375px (365), and 1280px (1270), no document-wide
  horizontal overflow was measured; tabular content uses local scrolling.
- Both named table regions support keyboard horizontal scroll.
- Initial 375px Back-link focus failure retained in screenshot `rl4j9n`.
- Final 375/320: Plan Distribution → Shift+Tab twice reveals Back immediately
  and after one second, hit-testable with visible focus. Back and Retry likewise
  remain visible/hit-testable in error states.
- App toolbar 200% selected and retained through reload at 320px. Back and Retry
  individually visible and keyboard-focused with 3px outlines after scrolling;
  Plan Distribution remained focusable; ArrowRight settled at scrollLeft=40.
  This is author text scaling, not native browser zoom.

## Evidence

- Missing schema: `d9jsdo` (exchange), `bdfohb` (account).
- Empty: `wdrv75` (account), `fymb5h` (exchange).
- Populated: `p11nj8`; controlled exchange error `8rv13u`.
- Ordinary denied UI: `jxappi`; narrow table focus: `npggfs`.
- Fixed Back: `5dobzw`, `mxngh5` (375 immediate/settled);
  `4t000z`, `oumsyf` (320 immediate/settled).
- Narrow error/Retry focus: `xgyj5v`, `vbj19x`.
- Exchange loading/timeout/retry: `m4q4me`, `6fko0k`, `hzs7be`.
- Account loading/timeout/retry: `olvyqa`, `1qzfif`, `xj9oyl`.
- Author enlargement: `cpoe4j`, `m1c6a5`, `342irg`, `qg4xcn`.
- Detailed runner output during the pass:
  `/tmp/mmhb-billing-acceptance-report.txt` (temporary, not durable).

## Build and affected regression

- PASS: 17 billingRead tests, including strict response contracts, authentic
  database count strings, current auth headers, transport and body deadlines,
  caller cancellation reason identity, stale-session rejection and retry policy.
- PASS: final frontend build (50.38 seconds), TypeScript no-emit and whitespace.
- PASS: actual isolated complete backend boot/readiness and actual frontend/API
  journeys above. Backend unchanged; runtime was not replaced with success stubs.
- Initial browser FAIL repaired; affected browser reruns PASS.
- Earlier 391 administrator tests, recovery/session tests and previous utility
  acceptance remain prior evidence, not re-executed current-candidate passes.

## UNRUN / APPROVAL-BLOCKED / release gates

- UNRUN: actual live payment-provider delivery, billing-provider outage,
  database-outage/lock timeout, full fresh dependency installation and final
  packaged-candidate qualification. Browser failures are explicitly substitutes.
- UNRUN: fresh expired/demoted/removed/revoked credential matrix in this pass;
  authorization source unchanged and no historical tests relabeled.
- UNRUN: native browser zoom, physical devices/onscreen keyboards and actual
  screen-reader speech. Status/alert markup is not announcement evidence.
- APPROVAL-BLOCKED: production session cutover, maintenance timing and forced
  reauthentication remain separately reserved. General deployment approval does
  not satisfy that boundary.
- Upstream #51/#58 completion/merge and remaining #60 final-candidate acceptance
  remain necessary. No duplicate tasks proposed for already-owned gates.

No allowance-related execution denial was observed in this pass. Current credit
balance/worker-resumption eligibility was not verified; no credit purchase,
extra usage setting, plan/limit change or billing setting adjustment occurred.

## Verified cleanup

Stopped the disposable runner after final acceptance. `pg_ctl status` reported
no server running; independent socket checks confirmed ports 6088 and 41257
closed. Before shutdown the fixture had its three unique synthetic subscription
rows and tier column restored, with no temporary backup table remaining.
Configured application workflows, databases and persistent revocations were
not restarted or modified by fixture cleanup.

Release recommendation: NO-GO. This scoped billing pass is intermediate evidence.
Conditional estimate: 2–4 focused integration/qualification passes after upstream
completion and executable allowance, subject to new findings; no elapsed-time or
revenue promise.
