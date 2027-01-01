# Authentication contract baseline review

Source inspected: 018a1d9aa297cb92659baec93de5662a0e400c52, initially clean.
No local qualification runner was observed before this continuation.

The prior literal pins match d248d98933244e5f750b92ff7cfbd80fed3e7bd4.
Auth and refresh pins originated at 15afbd262; account's pin was updated at
d248d9893. Every subsequent difference in these three monitored files comes from
1aae29e05, the merged durable-session repair. They are identical at e8b80674d
and the inspected HEAD. This is stale baseline integration, not wrong candidate
selection or new unexplained drift.

## Individual justification

- auth.mjs: replaces independent bearer/refresh issuance with createSession;
  refresh uses transactional rotateSession, which only rotates account families
  and rejects revoked/expired families. Logout revokes presented account,
  exchanged-admin, refresh and OIDC sessions before success, with failure reported.
  This intentionally closes access-token replay rather than restoring the
  refresh-only logout of the old pinned source.
- refreshTokens.service.mjs: account-wide revocation includes durable families.
  Without a supplied executor it opens a transaction; with one it shares the
  caller's transaction. Existing refresh credentials are still deleted.
- account.mjs: the sole difference adds revocation inside password-reset token
  consumption/password replacement's transaction. Failure rolls back the reset
  rather than reporting a changed password with sessions left active.
  The later security pin also records the password-reset fallback origin change
  to https://mymentalhealthbuddy.com.
- auth.mjs: the later security pin records a per-account login attempt limit
  beside the existing IP login limit. Failed and blocked attempts still return
  the same invalid-credentials response.

These changes match the approved development session repair. They do NOT
authorize configured schema changes or production activation. Existing recorded
runtime tests support them but are not newly executed evidence for this review.
No unintended behavioral delta was identified in the three-file comparison;
this is not an exhaustive audit of every transitive authentication path.

Only individually reviewed literal expectations change. All monitored paths,
exact package command/pipeline requirements, hook prohibitions and negative
self-tests remain. Runtime authentication code is unchanged. Restoring old
authentication source to satisfy old pins would reopen revoked-token exposure
and is not an acceptable rollback.

The checker remains a three-file integrity gate, not comprehensive coverage of
sessionBoundary.mjs, middleware, database schema or actual deployment. Runtime
regressions remain necessary; passing hashes alone cannot approve release.

## Welcome email on email/password registration — 2026-12-30

`server/routes/auth.mjs` now sends a fire-and-forget welcome email after a
successful registration commit. Session issuance, cookie handling, and the
registration transaction are unchanged. The auth source pin was updated to
match that reviewed addition.

## F01 registration atomicity — individually reviewed successor

Reviewed commit: e42189407b3b4303b9ef19fef8f43f5be6a4ea23, parent
7fb992df311ed182a5bcd5a52eae2c2db77c1894. The checkout was clean at review.
The authorized F01 repair intentionally changes only the registration contract:
user initialization, session family, refresh credential and token preparation
share the caller-owned transaction; cookie and HTTP success follow commit.
Unique conflicts return 409, and registration no longer logs raw DB errors.
The extracted session helper retains the existing maintenance, credential-state,
role, lifetime and signing checks; other callers still use the transaction-owning
createSession wrapper. No MFA, refresh, logout or schema behavior was changed.

Only the auth.mjs literal expectation changes, from
ab0fc7e3c4f87ffb42a41756bc2421689ab5abdbafd491b9eccce6c26bbe9dd6 to
dc9ef8b5ff6c60db21b505fca6878686bab0edc6a9fd72a4761433c8e278ed44. Signup now checks a birth date for the 18+ rule and stores only an over-18 flag, confirmation time, and health-data consent time.
The account and refresh-service pins, exact npm test pipeline, hook prohibitions
and all negative drift tests remain unchanged. This is not a blanket rebaseline.

The retained F01 receipt covers independent PostgreSQL connections, family and
refresh insertion failures, signing failure, dropped HTTP acknowledgment AFTER
commit, duplicate/concurrent registration and subsequent normal login.
It does not establish ambiguous database COMMIT acknowledgment handling, a full
packaged/browser pass, or production readiness. The new CI step runs the same
real-router fixture with a stripped environment and its own private-socket PG
cluster; it does not use the workflow service database. Missing native tools
fail the step rather than skip it or install dependencies. Each run retains a
distinct ignored receipt. The original root npm test pipeline is unchanged.
Release remains NO-GO pending remaining gates.

The auth.mjs pin changed again so the signed-in user payload includes `subscriptionExpiresAt`. Pricing and feature access use that date to treat an expired Pro account as able to buy again. Login, registration, profile refresh, and terms acceptance now return the stored expiry. Session issuance, refresh, logout, and MFA checks are unchanged.

The auth.mjs pin changed again so the signed-in user payload includes `billingFlag`. Pricing and billing use that flag so a past-due customer can open billing without the renewal checkbox. Session issuance, refresh, logout, and MFA checks are unchanged. The account.mjs pin changed because the password-reset email now uses the shared crisis sentences. Password-reset session revocation is unchanged.

The auth.mjs pin changed again so a welcome-email result with `success: false` is logged. Registration still returns only after the session commit, and the welcome send stays fire-and-forget. Session issuance, refresh, logout, and MFA checks are unchanged.

The auth.mjs and account.mjs pins changed again so route failures log only the error name and a code. Session issuance, refresh, logout, password reset, and MFA checks are unchanged.
