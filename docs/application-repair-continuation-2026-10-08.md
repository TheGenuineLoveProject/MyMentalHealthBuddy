# Bounded continuation — 2026-10-08

## Reconciliation and candidate

Starting tree was clean at `b03e93197c1c441f0fe8f71ebba973a2e9bb9f58`.
The earlier repairs had been committed, not lost. Recomputing the review's
20-file fingerprint from that commit reproduced exactly:
`df35752da4f214422f25edc39765493e0fca0f15b4d785e63e592b845596223b`.
No archived app, old eight-file kit, reset, or restoration was used.

Current candidate is that commit plus the files in
`repair-continuation-manifest.json`. Its baseline-plus-change fingerprint is:
`019e7e14854c0bc3903b638a5cbf02cd554e9b28a883e6c42b1726eb93137ce9`.
The manifest specifies the hashing algorithm and individual file fingerprints.
Documentation and generated inventories are not included in that code fingerprint.

## Applied repairs

1. **Gratitude Jar** no longer reads/writes the unowned `gratitude-jar` localStorage
   record. Account-backed journal rows hold new jar entries, using stable UUIDs,
   owner-checked reads/deletes, exact content confirmation and explicit retry.
   Legacy local records are untouched and hidden. Failed writes retain editable
   text; successful writes are not reported before server confirmation. Editing
   is read-only during the save request, preventing later typing from being cleared
   by an earlier successful response. No schema migration.
2. **Administrator current-role authorization:** the browser namespace guard
   checks existing account records for account-bearing administrator JWTs.
   Demoted/deleted accounts are denied; lookup failure returns 503 without
   granting access. A five-second deadline bounds the authorization wait.
   The established id-less administrator secret-exchange session remains supported.
   This is NOT session revocation, a legacy-token cutover, or a replay fix.
3. **Mobile utilities:** companion, accessibility and feedback launchers move out
   of floating positions into document flow at widths up to 640px. Added explicit
   focus treatment and reduced-motion treatment for the companion launcher.
   Darkened login's secondary-text color. These are targeted changes, not a
   general accessibility certification.
4. **Claims:** removed absolute privacy/safety promises from the reviewed landing
   content and daily-reflection sharing copy. Explain that shared text itself
   can identify someone, and that educational activities are optional, not treatment.
5. Added a static boundary inventory and strengthened acceptance checks, including
   a deliberately failing logout replay gate and genuine separate-process journal
   reopen/retry checks.

## Reproduced evidence

| Check | Result and scope |
|---|---|
| Isolated PostgreSQL suite | **14 passed, 1 failed**. The failure is successful replay after successful logout, not a test setup failure. |
| Real account login → logout → `/api/auth/me` with original token | Login 200, logout 200, replay **200**, expected 401. **Release blocker reproduced.** |
| Real browser-health endpoint | Account login token allowed while current role is admin; same token denied 403 after DB role demotion; controlled lookup error returns 503. Valid administrator-session-shaped JWT allowed. Missing/ordinary/invalid/expired credentials denied. This does not exercise the actual static-secret exchange handler end-to-end. |
| Separate-process checks | Four UTC/Los_Angeles combinations passed. Writer process fully exits before reader starts; both use the same disposable PostgreSQL DB. Exact journal content reopens, stable-ID retries return the original ID. Password-reset expiry/reuse/login checks also pass across those processes. |
| Older journal clients | Requests without a stable ID create different records on retry. **Duplicate prevention does not cover these clients.** |
| Gratitude Jar browser acceptance | Account save/reload, exact content, offline failure, editable retention, no reconnect autosave, explicit retry and logout private-text absence passed with synthetic account/data. Seeded legacy canary remained byte-for-byte unchanged and invisible. |
| Administrator health scripts | Both existing request/render and synthetic health authorization/probe scripts passed. These are not all administrator operations. |
| TypeScript | Passed on final edited candidate. |
| Frontend build | Passed. |
| Clean copied frontend build | Passed with production build environment, no copied dotenv files, and installed dependencies reused by symlink. This is not a fresh dependency install or byte-identical reproduction of the default development-environment build. |
| Server bundle compilation | Actual `server/app.mjs` bundled with esbuild, Node/ESM target, external packages. Passed. **Bundle boot/full runtime was not tested.** |
| Mobile screenshot | At 375px the companion/accessibility launchers moved below form content. Follow-up feedback-selector and login-color edits passed build/typecheck but were not separately browser-inspected. |

The browser fixture deliberately returned 404 for unrelated APIs. Its dashboard
was therefore unavailable; those errors are not evidence about the real dashboard.
Browser acceptance preceded the final textarea read-only attribute; that small
follow-up was build/typechecked, not a second browser test. No real email
delivery was attempted or observed.

The static inventory contains 387 identity-related matches, 604 storage matches,
232 administrator mentions, and other UI/copy candidates. These are **search hits,
not counts of vulnerabilities or a completed route inventory**. Some are
preferences, comments, or unused code. Mount reachability and semantic
classification remain unfinished.

## Unrun checks / remaining gates

- Every alternate auth verifier, every administrator maintenance/export/billing/
  diagnostic operation, actual secret-exchange login, revoked access, and full
  refresh/logout races still need controlled acceptance. Browser-health evidence
  must not be generalized to these routes.
- Remaining browser-only tools, histories, shared drafts and legacy recovery
  paths are not fully repaired or qualified. For example, the separate
  GratitudePrompt is not the repaired GratitudeJar component.
- Complete two-account/multi-tab acceptance, logout during pending work,
  administrator expiry/refresh, and browser registration/recovery/used links
  remain unrun. Backend recovery cases are narrower evidence.
- Full provider outage/timeout/partial-save matrix and older-client compatibility
  remain incomplete. No duplicate-prevention claim for old no-ID clients.
- Full keyboard/zoom/contrast/labels/error-announcement coverage and all public
  claims remain unreviewed. Only the listed visual/copy changes were made.
- Full server boot/package runtime and complete regression suite remain unrun.
  Startup isolation and controlled substitutes for all side-effecting services
  are still required. The configured main workflow was not used for acceptance.
- Temporary test processes ended. Ports 6000/6001/6002 were identified as prior
  fixture mappings. A validated configuration-cleanup request returned success,
  but the effective .replit still contained them on inspection; their removal
  is **not verified**. Legitimate workflow settings were not intentionally changed.

## Reserved decision — proposal only, not activated

Observed access credentials are signed, expiring JWTs. Ordinary user tokens
normally carry an account ID; the administrator secret exchange issues an id-less
four-hour administrator JWT. Refresh rows contain an ID, user ID, token hash and
expiry, but existing access JWTs are not bound to a revocable session family.
Revoking refresh rows or checking a current administrator role does not fix replay.

**Proposed direction for owner review:** add persistent session families and bind
new access/refresh credentials to them; require every protected verifier to check
the family. Illustrative additive schema, NOT executed:

```sql
CREATE TABLE auth_session_families (
  id uuid PRIMARY KEY,
  user_id uuid,
  credential_kind text NOT NULL
    CHECK (credential_kind IN ('account', 'administrator_secret')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX auth_session_families_user_idx ON auth_session_families(user_id);
ALTER TABLE refresh_tokens ADD COLUMN session_family_id uuid;
```

This is a review draft, not a deployable migration: ownership constraints, expiry
policy, indices/foreign keys, supported alternate identities and all verifier
coverage must be reviewed first. Token rotation and logout must coordinate on the
same family in a transaction; logout must prevent an in-flight refresh from
issuing a surviving family. Database authorization failures must fail closed.
Administrator-secret exchanges require revocable families too.

**Exact owner decision reserved:** whether to approve this persistent model and
the legacy transition. Immediate rejection of legacy tokens requires users and
administrators to sign in again. A grace period preserves compatibility but
continues the documented replay exposure until it ends. Existing tokens cannot
be reliably retroactively attached to the correct device/session family.
No backfill, mass sign-out, configured-secret rotation, migration, or activation
has occurred. The current failing replay assertion must not be weakened to pass.

**Rollback limits:** restoring old verifier behavior reopens replay even if
revocation rows remain. A rollback must retain revocations/additive tables and
use a reviewed restrictive maintenance or reauthentication policy rather than
quietly accepting legacy credentials. Cutover approval is separate from deployment
approval.

## Preservation, rollback and estimate

Current edits remain uncommitted; the baseline and per-file manifest provide
recovery evidence. No rollback rehearsal or workspace restoration was performed.
Any future rollback must preserve subsequent edits, not reset the workspace.
Rolling back the jar UI would hide its new server-backed records from that old
widget, but they would still exist in the account journal. Rolling back the role
check would restore the demoted-admin exposure until token expiry.

All test database writes were to disposable synthetic databases. Legacy device
records were left untouched. No configured secrets, real account records,
providers, payment transactions, messages, repositories or deployment were changed.

**Revised planning estimate:** 4–6 further focused repair/acceptance passes,
plus the reserved owner decision and any approved implementation. This is not a
promised date or an estimate of full completion from the search-hit counts.
Inventory classification and full-server isolation could expand the scope.
The application is not release-approved or production-ready.
