# Administrator and accessibility qualification — 2026-10-08

**Historical first-pass report.** Coverage status is superseded by
`administrator-qualification-final-2026-10-08.md`; retain this file for the
original baseline and the distinction between initial and final evidence.

## Status: partial qualification; task remains open; not release approval

Starting point: current editable source at
`b03e93197c1c441f0fe8f71ebba973a2e9bb9f58`, initially clean.
No archived application kit was substituted. No deployment, payments, messages,
provider installation, configured database connection, or real-user data access
was performed. The regular application workflow was not restarted against its
configured services. Only isolated processes were started and stopped.

## Administrator evidence

`tests/auth/admin-operations-isolated.test.mjs` runs actual Express route handlers
and existing guards, with controlled database, subprocess, filesystem-report,
scheduler, AI diagnosis, and security-log boundaries. The internal early guard is
evaluated directly from application source. The test does not import application
startup or the production database modules.

**138 tests passed.** Reproduction:

```sh
env -i PATH="$PATH" HOME=/tmp NODE_ENV=test \
 JWT_SECRET=synthetic-qualification-secret-32-characters \
 ADMIN_TOKEN=synthetic-admin-token \
 node node_modules/vitest/vitest.mjs run --config vitest.admin-qualification.config.mjs
```

Covered actual handlers:

| Mount | Local operations |
| --- | --- |
| `/api/admin` | root, verify-token, verify-session, dashboard, stats redirect, dashboard-stats, browser-health |
| `/api/admin/health-deep` | report, metrics, alerts, diagnostic export, run, self-heal, AI analysis, scheduler pause/resume |
| `/api/admin/billing` | root, overview, subscriptions, plan-distribution |
| `/api/admin/security` | root, rate-limit logs/statistics/deletion, CSRF statistics, websocket statistics, overview |
| `/api/admin/audit-logs` | list, actions, JSON/CSV export, statistics |
| `/api/admin/platform-evolution` | status |
| internal `/api/admin/health`, `/diagnostics` | concealment from browser credentials; acceptance of synthetic internal credential |
| internal `/api/health` | all 36 repair command branches, git-status, platform-integrity |

The browser routes accept both an account administrator JWT and the session
returned by the actual static-token exchange handler. Missing/invalid/expired
credentials receive 401, ordinary account credentials 403, before controlled
effects execute. Internal endpoints intentionally do **not** accept browser
administrator sessions: they require a separate internal credential.

Counts, attachment headers, no-store headers, redirect behavior and selected
outage responses are asserted. These are handler/integration-boundary tests,
not proof that a real provider succeeds. Database query correctness, arbitrary
provider payloads, internal repair effects, durable scheduler controls and CSV
spreadsheet safety are not established by these tests. Several legacy repair
branches return descriptions of work without performing the described work
(for example `restart-service`).

### Remaining administrator qualification

`administrator-route-inventory-2026-10-08.json` contains **831 candidate route
declarations** and the 36 repair commands. This intentionally broad static
inventory includes ordinary endpoints in mixed routers and unmounted modules;
it is **not** 831 confirmed administrator endpoints or runtime coverage.
Mount/role classification remains necessary, especially outside `/api/admin`:
blog statistics and test-send, analytics summaries, AI prompt/audit endpoints,
leads, redirects, kernel, narrative/feedback and publishing/social operations.
They are not covered by the 138-test result.

Current guards trust the role carried in the JWT. They do not re-read an account's
current role or check a revocable session. Exchanged sessions have no account ID.
Immediate demotion/revocation and attribution therefore cannot be certified.
Do not silently add a session schema, cut off existing sessions, or alter the
previously proposed session transition while its owner decision remains pending.
The separate sign-out/session-boundary work is a prerequisite for that proof.

## Applied UI and public-copy repairs

- Accessibility toolbar tolerates denied/corrupt stored preferences, validates
  preference fields, names switches, focuses the close button when opened and
  returns focus to its trigger on Escape/close. The panel scrolls within the
  viewport. Failed persistence is disclosed instead of claiming settings saved.
- Explicit helper positions and 48px targets avoid dependence on missing utility
  CSS. Consent controls hide competing floating helpers. Companion/feedback
  launchers hide during mobile text entry; bottom content has additional space.
- Guarded inline appearance and reminder-startup storage reads. These produced
  two uncaught errors in the first denied-storage browser run.
- Removed the pricing page's unsupported rating/check-in counts and its
  unconditional free/unlimited copy. Removed visible fabricated course ratings.
- Replaced blanket encryption/never-shared promises in Safety Center, FAQ, Q&A,
  and route content. Clarified third-party AI processing and deletion limits.
- Removed the research page's “no side effects” meditation claim and app-treatment
  implication. Changed visible NLP reframing wording and quantum framing to
  optional reflection/metaphor, not validated treatment.

This is not a complete legal, clinical, pricing or content sign-off. Remaining
claims include general “evidence-based”/trauma-informed wording, feature entitlement
and price consistency, policy statements about complete deletion/export and
marketing use, testimonials and research citations across the wider content tree.
No external scientific validation or provider-policy confirmation was performed.

## Browser evidence and limits

`scripts/operations/qualify-public-accessibility.mjs` serves only the isolated
built frontend. All API calls return an explicit synthetic 503; external browser
requests are blocked. It does not sign into the live application.

Pricing checks cover 320, 375, 768 and 1280px widths, horizontal reflow, toolbar
keyboard opening/closing/focus return, larger text, 200% root text sizing and
denied local/session storage. Additional output includes a 35-tab sequence and
visible solid-color text contrast checks; gradients/alpha are explicitly
unmeasured. Text sizing is not a substitute for real browser zoom testing.

Evidence is retained in the isolated candidate directory:
`accessibility.json`, `browser-final.log`, `public-*.png`, `storage-denied.png`.
The first run passed the four viewport/reflow/focus checks but exposed the two
startup storage errors subsequently repaired. Do not confuse the static fallback
HTML remaining visible with a successfully mounted React app.

The final rebuilt client passed the same viewport, text-sizing and toolbar-focus
checks. Denied storage produced **zero page errors**, and the React consent dialog
was visible. All 35 sampled keyboard focus stops were visible. The limited
solid-color contrast sample reported no failures, but three visible texts
(including the gradient heading and translucent subtitle) remained unmeasured.
This is sampled evidence, not a contrast or keyboard conformance certificate.

Full keyboard navigation of every page/dialog, signed-in lower forms and mobile
keyboard occlusion, real 200%/400% browser zoom, gradient/opacity contrast, and
full WCAG evaluation remain unqualified. The screenshot in
`screenshots/administrator-qualification-pricing.jpg` is an earlier iteration,
not an exact screenshot of the final rebuilt candidate.

## Build, regression and isolated runtime evidence

- TypeScript `--noEmit --incremental false`: passed.
- Frontend build: passed, 3,277 modules.
- Full `scripts/build-server.mjs`: passed, 34 packaged runtime dependencies.
- First packaging attempt rejected symlinked bcrypt as designed. The disposable
  copy then preserved physical packages and their nested lockfile-relative paths.
  Flattening qrcode's nested yargs caused a false lock-path mismatch; preserving
  nesting resolved it. Neither lockfile nor packaging guard was weakened.
- Production-mode bundled server started from a separate runtime directory with
  a fresh disposable PostgreSQL TLS database and synthetic OIDC discovery.
  `/healthz` responded; missing administrator credentials returned 401.
- `npm test`: passed against that isolated server using
  `VERIFY_BASE_URL=http://127.0.0.1:6094`. Its first attempt without a fixture
  failed the pretest because port 5000 was unavailable, not because a route failed.
- These are the configured npm regression checks, **not every test file** in the
  repository. Foundation verification's generated status page was restored to
  its previous content so the temporary fixture is not presented as deployment
  health. Its synthetic log entry remains identifiable by the loopback port.

Run the package fixture with:

```sh
env -i PATH="$PATH" HOME=/tmp \
 bash scripts/operations/qualify-package-runtime.sh /tmp/mmhb-operations-PepmlK
```

The fixture stops its application and database and removes temporary database
files on exit. The test-only preload is outside the packaged runtime, provides
synthetic discovery metadata and blocks provider requests. External sign-in,
payment/email delivery, production behavior, restart persistence and a clean
lockfile-driven dependency install are **not** established by this startup proof.
The workspace installation differs from the lock in some development tooling.

## Exact candidate and rollback

`administrator-candidate-evidence-2026-10-08.json` records the baseline, exact
source fingerprint definition and file manifest, plus original-content SHA-256
values for changed tracked source files. Consult that generated file for the
final fingerprint rather than the earlier repair review's fingerprint.

Private disposable evidence/build root: `/tmp/mmhb-operations-PepmlK`.
Rollback originals were materialized there under `rollback/` and compared
byte-for-byte with baseline Git blobs. This rehearses content recovery only,
not rollback of the running workspace or a production release. Temporary files
are not durable off-site backups; the baseline commit is the durable reference.

To reverse these repairs, preserve any subsequent edits first, recover only the
manifest's changed tracked files from the baseline, and remove only newly added
qualification/helper files after reviewing their users. Do not reset the whole
repository. No application database rollback is needed: all database writes
were confined to disposable fixtures. `.replit` was checked against its
pre-qualification hash; no deployment configuration was intentionally changed.

## Completion gate

Do not mark the task complete on the strength of the narrower passing tests.
Finish mount classification and actual-handler coverage outside the central
namespace, the remaining browser/contrast/content checks, and session-policy
dependent role-change/revocation proof. This report distinguishes repairs and
measured results from those remaining requirements.
