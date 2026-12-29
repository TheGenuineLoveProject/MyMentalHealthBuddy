# Application repair review — 2026-10-08

## Status: partial repair, not release approval

The editable source, not an archived candidate, was the starting point. Initial
Git status was clean at `5e7f28fa66c1f2e3f85701c6ae80052b29a90053`.
The separately described eight-file kit was not transferred or applied.
Existing journal record ownership predicates and transactional password recovery
were preserved. No existing database, account, credential, or record was changed.

### Exact candidate

Baseline plus the uncommitted application/test changes from this pass.
SHA-256 of sorted application/test file paths followed by NUL, file bytes, NUL:
`df35752da4f214422f25edc39765493e0fca0f15b4d785e63e592b845596223b`.

Files in that fingerprint:

- client/index.html
- client/src/context/AuthContext.jsx
- client/src/lib/browserSession.js
- client/src/lib/queryClient.js
- client/src/pages/ForgotPassword.jsx
- client/src/pages/JournalPage.jsx
- client/src/pages/Reflection.jsx
- client/src/pages/Register.jsx
- client/src/pages/admin/HealthDashboard.jsx
- server/app.mjs
- server/db/helpers.mjs
- server/middleware/adminAccess.mjs
- server/middleware/ordinaryRefresh.mjs
- server/routes/admin.mjs
- server/routes/journal.mjs
- server/routes/reflection.mjs
- scripts/security/test-password-reset-isolated.sh
- scripts/operations/verify-admin-health-ui.mjs
- tests/auth/password-reset-isolated.test.mjs
- vitest.repair.config.mjs

Final built client/index HTML SHA-256:
`b0a5ab17365ddf6ae16c382b23987a8146ac56eb5ea4893be790b6a98ad1abf2`.

## Applied repairs

- Central browser administrator guard before the admin router mounts, supporting
  the existing account JWT and exchanged administrator-session header. Internal
  health/diagnostic credential guards remain separate and unchanged.
- Removed fixed healthy statistics response in favor of the measured aggregate
  endpoint. Billing now passes through authentication before its role guard.
- Administrator health no longer displays a fixed 45% heap bar or invented
  uptime/platform/build defaults. Unreported values remain unknown.
- Ordinary refresh endpoint rejects administrator-bearing JWTs and refresh
  credentials owned by administrator accounts. Expired admin bootstrap and
  periodic client refresh do not silently extend those sessions.
- Login acceptance checks complete matching identity and unexpired token results;
  registration cannot announce success without that check.
- Authentication changes cancel/clear query caches, reset descendant UI state,
  and reject late mutation results from earlier session generations. Stored user
  JSON no longer establishes identity. Request headers tolerate denied storage.
- Journal save identifiers use the existing UUID primary key: duplicate identical
  requests return the existing owned record, conflicts do not overwrite it.
  Journal responses are checked for owner, ID and complete content before clearing.
  Client-per-retry journal XP awards were removed pending durable award semantics.
- Reflection saves preserve whitespace and full content, use retry IDs, and do
  not report success until confirmed. Partial journal-copy failure retains text.
  Shared device reflection history/drafts are no longer automatically displayed,
  mirrored or deleted by the main reflection page. Legacy data is left untouched.
  No automatic owner assignment or deletion of legacy data was attempted.
- Offline mutations fail rather than silently queue. Both editors retain editable
  text and require an explicit retry after reconnecting.
- Password-recovery copy no longer claims email delivery. Unsupported aggregate
  ratings and unconditional free-price structured data were removed from the
  main HTML. This is not a complete public-claims review.
- Isolated test configuration excludes archived copies that previously collided
  on temporary database setup.

## Actual evidence

- Installed runtime: Node 24.13.0; PostgreSQL 16.10; Vite 8.0.16.
- `tsc --noEmit --incremental false`: passed.
- `npm run build`: passed with the real frontend configuration (3,277 modules).
  This command builds the frontend, not the full server deployment package.
- Node syntax checks: app and new administrator/refresh middleware passed.
- Administrator-health verification scripts passed: request timeout, session
  headers, error/empty/malformed responses, actual dashboard rendering including
  unknown values, synthetic browser-health authentication, DB probe failure and
  timeout, and concealment of internal diagnostic endpoints.
- Authentication source-hash/pipeline verifier: passed; this is NOT a runtime
  proof of logout isolation or deployed-artifact equivalence.
- Isolated PostgreSQL suite: **14 tests passed**, one current test file only.
  Actual account/auth/journal/reflection handlers and database operations were
  used. Email was a controlled substitute, never a real provider call.
  Covers long full-content persistence and reopen through a recreated HTTP app,
  concurrent identical journal retries, cross-account/guest read/edit/delete
  denial, reflection owner isolation, whitespace preservation and retry behavior,
  admin credential acceptance/denial, admin bearer-refresh denial, denied browser
  storage, cache clearing, password-reset issuance/expiry/reuse/concurrency/
  rollback and login compatibility, CSRF and structured client errors.
- Browser: actual built frontend with actual scoped handlers, temporary database
  and synthetic account. Sign-in, 2,136-character journal save/reopen, logout
  redirect/private-text absence, mobile 375px typing/no horizontal overflow,
  and storage-denied gratitude error retention observed.
- Browser initially exposed queued offline mutations. After correction, a narrow
  follow-up verified immediate errors, editable draft retention, no submission
  merely on reconnect, and successful explicit retry for journal and reflection.
- Other fixture APIs intentionally return 404, so dashboard completeness was not
  tested. The administrator test marker is only a protected test target: it is
  not evidence that every administrator operation succeeds.

Temporary browser fixtures served on ports 6000/6001, then 6002 (6000 is blocked
by Chromium). Each disposable PostgreSQL fixture is timed and cleaned up by its
runner. Replit recorded temporary preview-port mappings in .replit. These are
not production deployment settings; the automatically recorded mappings remain
in .replit after the timed fixtures ended. The forwarding process was stopped. No release or publish
action was performed. The main workflow was not restarted against configured
services; runtime acceptance evidence is from the isolated fixtures only.

## Critical unresolved gates

1. **Server ended-session boundary:** clearing UI/revoking refresh credentials
   does not invalidate an already-issued access JWT everywhere. Legacy alternate
   token verifiers remain. Access-token replay after logout was NOT qualified.
2. **Remaining private surfaces:** other journals/tools/history, browser-only
   widgets and legacy draft recovery need an inventory, ownership enforcement,
   full-content/selection validation, and additional isolation tests. The main
   journal/reflection repairs are not proof for all screens.
3. **Administrator coverage:** exercise every real maintenance/export/billing/
   diagnostics operation with both sign-in methods and current role changes.
   The namespace guard and synthetic tests do not prove the complete inventory.
4. **Persistence:** no process-restart acceptance or full provider/DB outage
   matrix; recreated HTTP-app persistence is narrower evidence. Old clients not
   sending stable IDs are not covered by the new retry guarantee.
5. **Accessibility/claims:** mobile floating controls crowd lower forms; contrast,
   zoom, full keyboard navigation, and all public wellness/service/privacy/pricing
   claims still require review. No broad WCAG conformance claim is made.
6. **Recovery and sessions:** recovery's server cases pass; full browser recovery,
   multi-tab identity changes, logout during in-flight recovery, and administrator
   cookie refresh need additional acceptance. No real email delivery was tested.
7. Full server packaging/runtime, full regression suite and a clean isolated
   reproduction of the final candidate remain unqualified.

## Prepared, NOT applied: session-boundary design and rollback

Before an authorization/schema cutover, inventory every JWT verifier (including
custom route guards) and both administrator methods. Prefer a shared verified
session boundary with a server-stored revocable session identifier; evaluate
whether existing refresh records can safely represent it before adding schema.

If a new session-family table is necessary, propose an additive table with an
opaque session ID, account ID, creation/expiry/revocation timestamps and an index
for account revocation. New access tokens reference that ID; all protected
requests must check it. A transaction revokes the family on logout. Browser-admin
secret exchanges need revocable sessions too. Legacy-token transition policy
must be explicitly approved, not silently invalidate or indefinitely trust old
tokens. Test concurrent refresh/logout, role changes, replay, expiration, denied
DB access, restart persistence and both administrator methods before activation.

No SQL migration, new table, backfill, configured-secret rotation or session
cutover has been performed. Do not apply this proposal without reviewing the
actual schema and obtaining owner approval.

## Rollback evidence and limits

The baseline commit is available and the changes remain uncommitted. Recover
only the listed changed files from that baseline after first preserving any
newer edits. Remove new repair-only files only with owner approval. Do not reset
the entire workspace or restore an old repository snapshot over subsequent work.
Built client output is reproducible from the chosen source version.

No application database rollback is needed for this pass: all SQL writes were
confined to disposable synthetic databases. Legacy device records were neither
deleted nor reattributed. A rollback rehearsal was NOT performed on the actual
workspace. If future additive session schema is approved, roll code back while
retaining additive tables; do not undo revocations or delete account data.

## Remaining-work estimate

Planning estimate: **3–5 further focused repair/acceptance passes**, not a promise
of elapsed hours or a complete-app delivery date. Session-boundary decisions,
the remaining private-surface inventory, and isolated full-runtime reproduction
can change that estimate. Explicit approval is required before any deployment.
