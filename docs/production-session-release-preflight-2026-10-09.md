# Production session release preflight — NOT release approval

## Source and scope

Reviewed application HEAD: e26f2ba31b06fd729706e193e930f5961d59ba0d.
Working tree was clean before this documentation-only addition. No application
code, dependency, task ownership, database, session, workflow or billing setting
was changed. No tests, installation, restart, migration or publication ran.
Completed development activation and persistent revocations remain untouched.

## Fresh read-only observations

- Deployment metadata reports a public VM at
  https://www.mymentalhealthbuddy.com with a successful prior build.
  This does not identify its deployed commit or qualify the editable candidate.
- Managed development metadata contains the expected columns in
  auth_session_families and auth_session_refresh_credentials.
- Managed production read-only inspection returns NULL for both relations.
- The supported development-to-production diff reports six additive statements:
  two CREATE TABLE statements, one refresh-to-family foreign key with DELETE
  RESTRICT, and three indexes. Checks and uniqueness constraints appear in the
  table definitions and match the prepared session design.
- Diff flags: hasDiff=true, hasStructuralDataLoss=false,
  maybeNonBackwardsCompatible=false; no removals, truncations or warnings.
  No SQL was applied. These are schema-compatibility flags, not a guarantee of
  uninterrupted authentication or application compatibility.
- Current deployment configuration builds with npm install, frontend build and
  scripts/build-server.mjs, then runs NODE_ENV=production node dist/server.mjs.
  This is not evidence of a clean lockfile installation.
- The post-merge script is a no-op. A successful merge is not session activation.

## Remaining target/packaging gaps

The production query and schema diff inspect Replit-managed databases.
Application source uses DATABASE_URL, but the actual live runtime's connection
has not been matched to that managed production target in this pass. No
configured connection secret was inspected or disclosed. Deployment metadata
alone does not establish this mapping.

Before approving a cutover, establish the actual live target using supported
secure inspection. If it is managed production, the supported Publish schema
review applies the diff; do not add custom production DDL/startup/build hooks.
If it is external, this diff is not evidence of that database's compatibility;
reconcile its authorized migration process separately.

The six-statement diff is concrete only for today's managed targets. Recompute
after prerequisite merges, especially if private-history introduces separately
approval-dependent schema changes. Never overwrite production with development
data. Do not rerun the existing manual session SQL on activated development:
it intentionally uses CREATE TABLE without IF NOT EXISTS.

## Rollback review

Source inspection confirms the session service checks AUTH_SESSION_MAINTENANCE,
requires session-family claims, and rejects revoked/expired families; service
failures map to unavailable responses rather than accepting legacy signatures.
This is inspection, not a fresh runtime rollback test.

After cutover, retain both session tables and all revocation records. Roll back
unrelated code only to a package that retains the durable boundary. Never restore
the older signature-only authentication package: it would reopen replay.
If a safe package is unavailable, deny protected access, token issuance and
refresh while preserving public/crisis access. The maintenance-denial behavior
and recovery must be exercised on the final disposable release package before
being treated as a verified rollback procedure. Do not toggle configured
maintenance settings merely to test this review.

## Execution dependencies and decision

#51 and #58 remain recorded IN_PROGRESS, without newer completion/merge-ready
records exposed by the task interface. The interface does not expose current
worker logs, checkpoint identifiers, continuation eligibility or a resume
control. Historical owner-observed credit exhaustion is not a current balance
measurement. #60 remains PENDING, blocked by prerequisites.

Current authorization covers application repair and general deployment.
Do not interpret the request to finish the release checklist as an immediate
production cutover with an unspecified window.

Once the candidate is qualified and live database mapping verified, the concrete
decision must specify:
1. Production as the target and the exact qualified source/build.
2. Maintenance start and timezone, with an agreed abort/recovery window.
3. Acceptance that existing user and administrator credentials are rejected and
   everyone must sign in again, with no silent legacy-token grace period.
4. Preservation of records/revocations and the tested fail-closed rollback.

## Result

PASS (read-only scope): managed schema diff is session-only and additive;
completed development schema remains present.
UNRUN/BLOCKED: live target mapping, final clean installation/package boot,
combined security/privacy/failure/accessibility acceptance, tested rollback.
APPROVAL-BLOCKED: specific production cutover window and transition.
Release: NO-GO.

The next prerequisite is continuing the existing #51/#58 workers from their
saved work via the task interface when allowance permits, then reviewing and
applying their results. Do not replace their tasks or redo their implementation.
No reliable completion date follows from the currently exposed task metadata.
