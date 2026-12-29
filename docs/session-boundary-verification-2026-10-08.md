# Revocable session boundary — isolated verification

## Prepared, not activated

Historical status below describes the original isolated preparation. For the
subsequent owner-approved **development-only** activation, see
`session-boundary-development-activation-2026-10-08.md`. Production remains
unactivated by this work.

Owner approved isolated implementation after reviewing the additive schema and
one-time sign-in-again policy. Source now requires the new session tables.
**Do not activate this source against an unmigrated configured database.**
Missing tables fail closed; they are deliberately not created by automatic boot.

Manual migration: `migrations/manual/20261008_revocable_sessions.sql`.
Runbook/rollback: `session-boundary-approval-2026-10-08.md`. No configured database
or real account was touched, no provider was contacted, no secret was rotated,
and no deployment was performed. Main workflow was not restarted against
configured services; only disposable fixture processes were started.

## Implemented

- Shared database-backed session boundary for every inventoried local JWT
  verifier, including legacy helpers and route guards.
- Existing refresh table evaluated, then replaced for new credentials by stable
  families and retained single-use refresh hashes. No legacy credential backfill.
- Family-serialized refresh/logout; predecessor cookies can revoke successors.
  Concurrent losing refresh returns 409 without deleting shared cookie state.
- Both account-admin and exchanged-admin sessions remain available. Current
  account roles override token claims; exchanged administrators cannot access
  personal-account routes. Administrator refresh is denied.
- OIDC local sessions bind to a durable family independently of session-store
  saves; logout tombstones that family before destroying the cookie session.
- Password reset and existing account-wide MFA revocation also revoke families.
- Browser captures all available credentials for logout, always submits the
  cookie, and checks server success before clearing credentials. Server failures
  no longer silently report successful sign-out.

## Checks actually run

`env -i PATH="$PATH" HOME=/tmp bash scripts/security/test-password-reset-isolated.sh --session-boundary`

Passed against fresh PostgreSQL with no configured connection string:

- Single winner for duplicate concurrent refresh; consumed-token replay denied.
- Refresh-first and logout-first ordering, plus simultaneous real HTTP
  refresh/logout races; returned successor tokens unusable after logout.
- Cookie-only logout with a consumed predecessor; other devices unaffected.
- Actual shared guards, legacy JWT denial, role promotion/demotion.
- Actual administrator secret-exchange endpoint, verification endpoint, logout
  and replay denial; no real administrator credential used.
- Exchanged-admin identity derived from verified session ID; actual enterprise
  social create/update handlers persisted a synthetic draft and its edit.
- Expired access, expired family, expired refresh; expired bearer can revoke.
- Wrong audience/issuer/purpose, unknown family, missing account.
- Synthetic OIDC session binding: a reconstructed stale saved session fails after
  revocation. This tests the local boundary, not external provider integration.
- Separate OS process verifies revoked credentials remain denied and a different
  active session still works against the same disposable database.
- Missing database tables produce 503 on protected access and logout.
- Explicit account-wide revocation denies existing access.

`node scripts/security/verify-session-verifiers.mjs`: passed. Local access,
purpose-bound MFA challenges and external Canva verification are the only
allowed direct JWT library consumers in server runtime code.

`env -i PATH="$PATH" HOME=/tmp bash scripts/security/test-password-reset-isolated.sh`:
15 tests passed after integrating concurrent administrator/private-history repairs,
including actual password login, reset concurrency and rollback,
journal/reflection ownership, administrator guards, and CSRF.

`npx tsc --noEmit --incremental false`: passed.
`npm run build`: passed (frontend build, not full deployment qualification).
Changed server entry points passed Node syntax checks; `git diff --check` passed.

## Browser evidence

Actual built frontend, real scoped handlers, synthetic password account,
disposable database on port 6002:

- Sign in, open second tab, navbar sign-out: both tabs returned to login and
  removed their local token.
- Captured access-token replay to `/api/auth/me` returned 401.
- Fresh sign-in issued a different usable token; `/api/auth/me` returned 200.
- Post-logout screenshot inspected: unauthenticated navigation/login form.

The tester's attempted injected-503 interception did not match the request, so
browser error rendering for that case is **not verified**. Server 503 behavior
was tested. `node scripts/security/test-logout-controls.mjs` executes the actual
dashboard, settings, alternate-nav and timeout handler bodies with a rejected
logout: each awaits it, displays a failure alert, and does not navigate away.
This is handler-level evidence, not browser interception evidence. Dashboard data was
intentionally unavailable in the scoped fixture; no full-dashboard claim.

## Evidence limits

No real OIDC discovery/provider logout, MFA authenticator enrollment journey,
production schema compatibility, full-suite acceptance, or deployment was
performed. Those must not be inferred from these focused synthetic checks.
Existing MFA/recovery issuance paths converge on the same new session issuer.
An already authorized in-flight business operation cannot be retroactively
cancelled; the guarantee covers subsequent authorization decisions.
