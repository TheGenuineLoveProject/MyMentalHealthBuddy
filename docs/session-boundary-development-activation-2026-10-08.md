# Development activation — 2026-10-08

## Authorization and scope

The owner approved development-only activation now, then separately approved
using the existing session tables after compatibility checks. Production
migration, production deployment, and testing real accounts are not authorized.
The one-time sign-in-again requirement was announced before restart.

## Database preflight

Read-only development catalog queries found both tables already present.
Column types, nullability, defaults, primary/unique/check/foreign-key constraints,
and indexes match `migrations/manual/20261008_revocable_sessions.sql`.
The account primary identifier is UUID. No DDL was applied and the migration was
not rerun. Existing session records were not inspected or changed.

The configured application connection matched the managed development target
using a database/server identity fingerprint, without printing credentials.
Production identity was not queried in this development-only authorization.
Prior development/production separation remains historical evidence, not a new
production inspection.

## Activation and qualification

Pre-change source reference: `1aae29e056f8144e3f3c2b56a0d00c21ec944c2a`.
`npm run build` passed. The Start application workflow restarted successfully
at approximately 23:02 UTC and served the current built frontend.

Passed:

- Disposable PostgreSQL session-boundary suite, including both refresh/logout
  orderings, replay, admin methods, OIDC stale saves, database failure and actual
  separate-process revocation persistence.
- `node scripts/security/verify-session-verifiers.mjs`.
- `node scripts/security/test-logout-controls.mjs`.
- Actual development HTTP synthetic password login, authenticated `/api/auth/me`,
  logout, captured-token replay returning 401, fresh successful sign-in,
  second logout, and anonymous `/crisis` returning 200.
- Login-page screenshot renders correctly; unauthenticated 401 appears in
  browser resource logs, not a failed page render.

The synthetic user was inserted specifically for qualification and removed
afterward. Its session families were revoked and retained, together with refresh
history; no existing account was used. No emails or external identity-provider
journeys were exercised.

## Rehearsed safe rollback

Set the non-secret `AUTH_SESSION_MAINTENANCE=true` for the affected environment
and restart its workflow. Keep the session-boundary implementation and both
tables; do not restore signature-only authorization or delete revocations.
Issuance (account, exchanged admin and OIDC), bearer authorization, OIDC
authorization, and refresh are refused. Logout can still persist revocation.
Anonymous public/crisis resources remain available.

The disposable rehearsal enabled the flag, proved these denials, logged out a
session during maintenance, disabled the flag, and proved that session stayed
revoked while another active session remained valid. An anonymous public route
with the real optional-auth middleware remained available. Maintenance was not
enabled against configured services. Already-authorized in-flight operations
cannot be retroactively cancelled.

Restore service only with a corrected database-backed boundary compatible with
retained records; rerun qualification before removing maintenance denial and
restarting. Production activation still requires its own approval and window.

## Limits

This qualifies development, not production. No full browser journey was rerun:
existing browser evidence is in the isolated verification report, with the new
activation verified through actual HTTP handlers and a screenshot. No live
OIDC-provider or MFA enrollment test is claimed.
