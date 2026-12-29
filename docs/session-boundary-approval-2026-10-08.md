# Revocable sessions — approval required

Status: owner approved isolated implementation with “Execute” after this proposal.
The source implementation and disposable-database migration are now prepared.
No configured database migration, secret rotation, or deployment was performed.
See `docs/session-boundary-verification-2026-10-08.md` for acceptance evidence.

## Evidence from current editable source

The existing `refresh_tokens` model has id, user_id, token_hash, expires_at and
created_at. Rotation already uses transactional DELETE/INSERT with exactly-one
consumption. It is not the older non-atomic implementation described in memory.
It does not retain a stable session family or consumed-token history.

Logout deletes only the presented refresh hash and suppresses database errors.
If refresh commits first, logout with the predecessor cannot find the successor.
Access JWTs carry no session reference and remain usable after logout.
Exchanged administrators have role/timestamp tokens but no account or refresh row.
Reusing a refresh row ID as the family would break on rotation; preserving the
row instead would still need consumed-token history and an administrator model.
Therefore existing refresh records alone are insufficient.

Source inventory (current server, excluding tests and archived/backup copies):

| Verifier | Required treatment |
| --- | --- |
| `middleware/auth.mjs`: optionalAuth, requireAuth, requireAuthStrict | One async session boundary; invalid supplied credentials must never establish identity |
| `middleware/adminAccess.mjs` | Same boundary for account JWT and x-admin-session; current account role, not stale JWT role |
| `routes/admin.mjs`: local requireAuth, verify-session | Remove independent authorization checks; exchange persists an admin session before returning a token |
| `routes/journal.mjs`, `journals.mjs`, `narrative-drafts.mjs`, `feedback.mjs` | Replace each route-local verifier |
| `routes/soft-launch-metrics.mjs` | Replace verifier even though no mount was found in app.mjs |
| `replit_integrations/auth/routes.mjs` | Replace local JWT fallback; qualify federated session identity too |
| `utils/jwt.mjs`, `auth/jwt.mjs` | Eliminate exported signature-only authorization bypasses; migrate callers and signers |
| `auth/tokens.mjs` | Audit re-exported utilities as part of the same change |
| `middleware/ordinaryRefresh.mjs` | Its ignoreExpiration check is a rejection-only classifier, not authorization; replace with session-aware refresh policy |
| `auth/mfa.service.mjs` | Separate purpose/issuer/audience/key challenge verifier; retain challenge-only use, never accept as an access credential |
| `routes/canva-oauth.mjs` | External public-key Canva verification is not local account authorization; retain separate trust domain |

Also cover `routes/login.mjs`'s legacy signer (not found mounted), every successful
password/MFA/recovery issuance in `routes/auth.mjs`, and role/account-security
changes. Search all signers and verifier aliases again after implementation.
Internal static health credentials are not browser sessions and remain separate.

Replit OIDC uses PostgreSQL `sessions`, not the unused middleware/session.mjs
development memory store. Logout destroys that row, but refresh/session-save can
race with destruction. A durable revocation boundary must survive a stale save;
deleting the session cookie/row alone is not sufficient proof.

## Recommended contract requiring approval

- Add two isolated tables, leaving legacy refresh and OIDC tables untouched.
- New JWTs reference an opaque server-generated session UUID, use an explicit
  local access-token purpose/issuer/audience and permitted algorithm.
- Store current account identity/role in the account table; check it on each
  authorized request. An exchanged administrator has a separate session kind,
  never an invented account UUID. It may access admin routes but not personal
  account data. Administrator refresh remains forbidden.
- Normal sign-out revokes only the presented session(s), not other devices.
  Password/security events revoke all applicable account sessions.
- Retain consumed refresh hashes until their family expires. A predecessor can
  identify its family for logout but can never refresh a second time.
- Refresh and logout lock the same family row. A refresh committed first can
  return a token, but logout then revokes that family and every successor.
  Logout committed first prevents refresh issuance. No positive process cache.
- OIDC sign-in binds a hashed local session identifier to a family. Checking that
  family prevents a stale session-store save from resurrecting access after
  logout. No real provider calls during qualification.
- Expired/revoked/unknown families fail closed. Database failures return a
  service-unavailable error, not authorized access or successful logout.
- Browser sign-out captures bearer/admin credentials before clearing local state,
  submits all applicable methods, and distinguishes local clearing from confirmed
  server revocation. Cover cookie-only and combined-credential states.
- Authorization checked before logout cannot undo work already committed.
  Acceptance promises denial of subsequent authorization checks, not retroactive
  cancellation of every request already authorized.

## Exact proposed additive SQL

Do not add this to automatic bootstrap or run it before approval. Execute only
in a disposable synthetic database during implementation. Applying it to any
configured database or activating it in a deployed app needs separate approval.

```sql
BEGIN;
CREATE TABLE public.auth_session_families (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('account', 'exchanged_admin', 'oidc')),
  user_id uuid,
  oidc_session_hash text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK (
    (kind = 'account' AND user_id IS NOT NULL AND oidc_session_hash IS NULL)
    OR (kind = 'exchanged_admin' AND user_id IS NULL AND oidc_session_hash IS NULL)
    OR (kind = 'oidc' AND user_id IS NOT NULL AND oidc_session_hash IS NOT NULL)
  )
);
CREATE INDEX auth_session_families_user_id_idx
  ON public.auth_session_families (user_id);
CREATE INDEX auth_session_families_expires_at_idx
  ON public.auth_session_families (expires_at);
CREATE TABLE public.auth_session_refresh_credentials (
  token_hash text PRIMARY KEY,
  session_id uuid NOT NULL
    REFERENCES public.auth_session_families(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX auth_session_refresh_credentials_session_id_idx
  ON public.auth_session_refresh_credentials (session_id);
COMMIT;
```

No raw refresh token or OIDC session ID is stored here. Application-generated
UUIDs avoid adding a database extension. No account foreign key is proposed
until the configured account schema is separately verified; missing accounts
must be denied on read. Table-name collisions must stop the migration for review,
not silently accept an incompatible existing table.

Family expiry: account 30 days absolute (rotation cannot extend it), exchanged
admin 4 hours, OIDC no later than the existing 7-day local session limit.
Access expiry is also bounded by family expiry. Retain all family/credential
records through family expiry; cleanup is not necessary to enable the boundary
and must not delete unexpired revocation/history records.

## Legacy transition

Recommended: no backfill or automatic conversion of old credentials. On eventual
activation reject local access JWTs without a family, legacy refresh cookies,
exchanged-admin JWTs without a family, and authenticated OIDC sessions without
a family. Existing signed-in users must sign in once again, including admins.
Both admin sign-in methods remain supported. Passwords, account data and configured
secrets remain unchanged. OIDC provider SSO may facilitate a new local sign-in;
local logout does not promise global logout from unrelated provider applications.

Grace acceptance of legacy tokens would leave the requested logout guarantee
false for those tokens. Do not implement a silent grace period.

## Rollback and activation controls

1. Before activation, retain the exact pre-change source and build references.
   Schema preparation alone does not change existing authentication.
2. If migration fails inside its transaction, PostgreSQL rolls back both new
   tables. Do not partially retry using IF NOT EXISTS.
3. If qualification fails before activation, leave current runtime unchanged.
   Dispose of the synthetic database; retain the proposal for correction.
4. After activation, do NOT simply restore signature-only auth: that would
   reaccept revoked JWTs while their signatures remain valid.
5. Safe post-activation rollback is maintenance-deny mode for protected routes,
   token issuance and refresh, retaining both new tables and all revocations.
   Keep public/crisis access available. Roll back unrelated code only while the
   session boundary or maintenance denial remains enforced.
6. Restore service through a corrected boundary compatible with retained records,
   and rerun acceptance before removing maintenance denial. Returning to the old
   insecure auth implementation is not a supported security-preserving rollback.
   No DROP TABLE, revocation reversal, account deletion, or secret rotation.
7. No deployment/restart against configured services is authorized by this
   proposal. Source preparation and synthetic qualification are separate from
   real database migration and activation.

## Required synthetic acceptance after approval

- Real handlers and disposable PostgreSQL: password, MFA/recovery issuance,
  ordinary account, account-admin, exchanged-admin and stubbed OIDC sign-in.
- Old credentials rejected at every inventoried boundary; challenge and external
  tokens cannot substitute for local access credentials.
- Every issued access token and refresh predecessor/successor denied after logout.
  Other devices remain usable; explicit account-wide security events revoke all.
- Force both commit orderings for refresh/logout and concurrent duplicate refresh.
  Duplicate refresh has one winner; no stale response can restore authorization.
- Expired access/refresh/families; consumed refresh replay; unknown family;
  wrong purpose/audience/issuer; missing/deleted account; role demotion/promotion.
- Administrator methods preserved, admin refresh denied, exchanged admin cannot
  act as a personal account; revocation persists across actual process restart.
- OIDC late save/refresh after logout cannot reauthorize a recreated session row.
- Database unavailable: protected access denied; logout does not falsely succeed.
- Client logout sends captured credentials and reports failure honestly, including
  cookie-only, multiple tabs, denied storage and mixed session methods.
- Static verifier inventory regression and existing scoped auth/admin tests.

The list above is the original acceptance plan; the verification report records
which checks actually ran and their evidence limits.
