# October 8 bounded application qualification

## Decision: NO-GO for deployment

Deployment is owner-authorized once qualified; generic deployment permission is
not being requested again. No publication or live-deployment change was made.
The persistent-session model and legacy-token cutover remain separately reserved.
The actual full application still accepts an issued access credential after
successful logout. The failing assertion remains intact.

Source baseline: `980717bf2cf45facf266f2a3b948cfa66ae6d944`.
Candidate fingerprint and per-file hashes: `repair-qualification-manifest.json`.
The owner's prior `019e7e14854c0bc3903b638a5cbf02cd554e9b28a883e6c42b1726eb93137ce9`
manifest was reproduced exactly before qualification. Existing continuation
repairs are committed in this baseline. No reset, old kit, or archived app was used.

## Applied in this pass

- Separate reachable GratitudePrompt now saves through the owned journal API,
  confirms identity/id/full content, preserves whitespace, uses a stable retry ID,
  locks editing while saving, prevents New Prompt from discarding an unsaved draft,
  and retains editable text after failure. The shared `gratitudeEntries` key is
  neither imported nor deleted. Success means an account-journal save, not a
  device-only write.
- Login placeholder contrast corrected with a scoped opaque color. The final CSS
  was built; its computed browser contrast has not been remeasured.
- Added reproducible clean full-server qualification with disposable TLS PostgreSQL,
  copied runtime SQL, existing installed dependencies, a synthetic OIDC discovery
  response, an unavailable AI substitute, and blocked outbound/subprocess effects.
  The preload is qualification-only, never a production authentication fallback.
- Added actual HTTP registration, both administrator sign-ins, read/export probes,
  role-demotion denial, separate-server-process journal persistence, and a second
  real logout-replay assertion. Failed billing/replay checks remain failures.

No real schema migration, backfill, secret rotation, mass sign-out, real customer
operation, provider delivery, financial transaction, repository, or integration
connection was performed. Database setup and mutations were disposable fixtures.

## Actual evidence

| Check | Result |
|---|---|
| TypeScript, `tsc --noEmit --incremental false` | Passed for application changes; final subsequent CSS-only edit compiled in the build. |
| Final frontend, `npm run build` | Passed, 52.28 seconds. |
| Full server compilation | Passed in isolated runner. |
| Actual `node server/app.mjs`, production mode, clean copied module graph | Booted with controlled providers; actual schema readiness returned 200. Canonical bootstrap reported 163 statements. |
| Fresh dependency installation | Not performed; copied runtime reuses installed packages. This does not qualify a publishing install. |
| Isolated regression suite | 14 passed, 1 failed: logout credential replay. Exit 1. |
| Separate-process recovery/journal tests | Four UTC/Los Angeles combinations passed: fresh, expired, reused recovery links, subsequent login, exact journal reopen and same-ID retry. |
| Older client without stable save ID | Repeated submissions produce separate records. Duplicate prevention is not claimed for those clients. |
| Actual administrator secret exchange | POST `/api/admin/verify-token` succeeded with a synthetic configured exchange secret. Not merely an administrator-shaped JWT. |
| Actual account-admin sign-in | Synthetic registration, disposable role promotion, and real `/api/auth/login` succeeded. |
| Both administrator methods | `/verify-session`, `/browser-health`, `/dashboard-stats`, `/health-deep/export` returned 200 through the full server. |
| Administrator denial | Guest/invalid credential browser-health requests returned 401; ordinary account billing request and demoted administrator browser-health request returned 403. Admin ordinary-refresh request returned 403. |
| Billing through both methods | Overview, subscriptions, plan-distribution each returned 500. Authentication succeeded; queries fail against missing canonical columns. |
| Genuine full-server restart | First server exited, second server booted against the same disposable database; exact full journal content reopened. |
| Full-server logout replay | Logout returned 200, original credential subsequently returned 200 from `/api/auth/me`; required 401 assertion failed. |
| Health-specific verification scripts | Both passed, including malformed/empty/error states and synthetic DB failure/timeout guards. Not exhaustive administrator coverage. |
| Browser, separate GratitudePrompt | Offline error retained editable text; no reconnect submission observed during the test window; explicit retry succeeded; exact whitespace/full content appeared in journal. Legacy canary was not read/displayed. |
| Browser, held save | Same-panel textarea `readOnly=true`, `isEditable=false`, Save disabled; success restored New Prompt. Initial tester failure was withdrawn after correcting its disabled-versus-readonly check and holding the request through assertions. |
| Browser, pending logout | Both fixture tabs navigated to login; synthetic draft absent from both DOMs before and after releasing the pending request. |
| Mobile/keyboard | At 375px: no login horizontal overflow or launcher/form overlap; labeled keyboard sequence and visible focus observed. Targeted checks, not accessibility conformance. |
| Settings cleanup | Replacement callback succeeded and immediate reread showed fixture ports absent, but subsequent effective `.replit` again contained them, including auto-added 6088. Durable cleanup is NOT confirmed. |

Full-server HTTP status evidence is preserved separately in
`repair-qualification-http-evidence.json`, without tokens or private test receipts.
Temporary databases were stopped. The configured main workflow was not restarted
for qualification. Its running state is not release or production evidence.

## Reachability and remaining inventory

This is a classified verified subset, **not** a completed all-route inventory:

| Active surface | Classification and evidence |
|---|---|
| `/api/auth/register`, `/login`, `/refresh`, `/logout`, `/me` | Account JWT/session surface. Exercised through actual mounts; replay remains open. |
| `/api/admin/verify-token`, `/verify-session` | Separate secret-exchange administrator credential; real exchange exercised. Needs durable revocation just like account tokens. |
| `/api/admin/*` browser namespace | Global administrator guard plus route-specific guards. Current account-role denial verified; selected real operations exercised above. |
| `/api/admin/health`, `/diagnostics` internal namespaces | Earlier machine/internal guards are distinct from browser administrator access. Guard concealment checked by dedicated script, not full operational acceptance. |
| `/api/login`, `/api/callback`, `/api/logout` | Mounted OIDC/Passport paths. Discovery substituted for isolation; provider login/logout/refresh and cookie-session replay were not accepted end to end. Provider-discovery outage prevented boot in an earlier isolation attempt. |
| `/api/account/password-reset/*` | Real recovery handlers exercised in controlled backend/process tests. Browser registration/recovery and real email delivery remain unverified. |
| GratitudePrompt in App, Wellness and Insights imports | Active separate reflection widget, now account journal-backed. `/wellness` UI exercised; no automatic legacy recovery. |
| GratitudeJar, journal, reflection and remaining tools/history | Prior repairs preserved. This pass does not establish complete reachable storage/ownership coverage for every widget or recovery path. |

Remaining work includes complete semantic route/storage inventory, two-account
switching beyond same-account multi-tab logout, missing/deleted account and expiry
matrices for every alternate path, refresh/logout races, maintenance write
operations with safe success substitutes, full database/provider outage and
partial/conflict matrices, browser recovery/registration, denied storage, 200%
zoom, comprehensive public-claim review and broader regression coverage.

The canonical `subscriptions` definition contains only `id`; billing handlers
expect status, tier, user and billing-period fields. Do not fabricate subscriptions,
return false zero revenue, or add schema to real databases to make the UI pass.
Prepare the authoritative billing-data contract and migration/rollback proposal.
Existing assumed-price revenue calculations also require review.

## Reserved session decision — proposal only

Recommend an additive durable session-family record for every accepted credential:
account JWTs, refresh credentials, secret-exchange administrator credentials, and
the mounted OIDC/cookie/alternate paths after completing their inventory.
The earlier continuation report includes a starting SQL proposal; it is not an
applied migration or a validated finished implementation.

- Each newly issued access credential references a durable family, principal
  type, absolute expiry and revocation state. Account authorization also checks
  current account existence/role. Secret-exchange families have no invented user
  account and retain their established restricted administrator flow.
- Refresh and logout must serialize on the same family row in a transaction.
  Refresh cannot revive a revoked family; an access token delivered after a
  concurrent logout must fail the next protected request. Ordinary refresh must
  still reject administrator credentials.
- Reject revoked, expired, unknown or unavailable authorization state. Database
  failure must produce denial/unavailable, not stateless acceptance. Restart
  must preserve revocation. A request admitted before logout is not retroactively
  undone; pending response isolation and write/dispatch boundaries need explicit
  tests, especially for external side effects.
- **Owner decision required:** approve additive schema/session activation and
  immediate rejection of credentials lacking the new durable identity, including
  forced reauthentication of existing account and secret-exchange sessions.
  Existing unbound tokens cannot safely be assigned to a device family. A grace
  period preserves the known replay exposure during that period and is not
  equivalent to the strict cutover. The owner has not selected either transition.
- Rollback must keep revocation records and enforcement. Do not roll back to a
  binary that ignores the new identity, drop the additive tables, or restore a
  database snapshot that silently removes revocations. If compatibility cannot
  be retained, hold protected routes unavailable and roll forward.
- Before activation, isolate tests for every credential path, restart persistence,
  role/removal, expiry, DB outage, concurrent refresh/logout and failed writes.
  This pass reproduced the failing old behavior; it did **not** validate a new
  persistent-session prototype.

## Preservation, rollback and estimate

Only the recorded source delta was edited; no prior work or legacy data was
removed. Baseline plus the candidate manifest identifies the rollback scope.
This is preservation evidence, not a rehearsed production rollback. Any future
revert must preserve later edits, not reset the workspace. Fixture-port changes
are platform-managed and still need effective cleanup.

Estimated remaining effort stays at **four to six focused repair/qualification
passes**, excluding owner decisions and separately authorized real-provider
verification. The incomplete inventory and newly reproduced billing mismatch
make this a planning range, not a promised completion date. The whole application
is not complete, and production readiness has not been established.
