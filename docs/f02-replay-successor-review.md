# F02 replay successor — not activated, release NO-GO

Base: 1b7f2211acca544fce1e447b9bf8bb3556b44ea8.
Adapted retained G2 source, not its compiled artifacts or old session module.
F01's createSessionInTransaction and ordinary createSession wrapper are retained.

## Contract

Login holds the authoritative user-row lock, checks current enrollment, reserves
the unique matched time step, consumes the persistent challenge and creates the
session in one transaction. Credentials leave only after commit. Denials throw
inside the transaction to roll back partial state. Storage failure is an error,
not a fallback. Recovery consumption and session creation also share a transaction.
Enrollment and disable bind proofs to the locked password/factor state and use
the same reservation policy. No acceptance-window or rate-limit change.

The replay record contains user ID, digest of encrypted enrollment, and last
accepted step. The fence is monotonically increasing across enrollment changes:
a future-skew acceptance or replacement can require waiting for a later step.
It is not an independent counter reset for every enrollment. No raw OTP or seed
is stored. Ambiguous matches within the existing +/-1 window fail closed.

## Prepared migration / rollout boundary

migrations/manual/20261117_mfa_totp_replay.sql is additive and prepared only.
It has been exercised only against disposable synthetic databases. No configured
schema was inspected or changed. Existing session history/revocations are not
altered. Do not deploy this successor before separately approved schema validation
and rollout: old instances ignoring replay state must not remain authentication
paths. Packaging and readiness enforcement for this new migration remain pending.
Table existence alone is not compatibility proof.

Rollback must preserve replay fences and revocations and use compatible code or
deny MFA operations; reverting to an older accepting binary is unsafe.
Development rollback before activation can restore the source checkpoint, but
that is not a safe deployed-security rollback policy.

## Evidence scope and remaining gates

Evidence/checkpoints: .local/qualification/f02-successor-1b7f221/.
Tests run current copied source using retained route harnesses, actual Express
handlers and PostgreSQL 16.10, native Unix sockets, synthetic identities and
module-substituted database bindings. Email is forbidden and audit sink no-op.
Outbound socket guards restrict test connections. Dependencies are reused.
This is not full-server/package/browser or real-provider acceptance.

Main suite and restart passed, as did clock/storage and controlled lifecycle
races. Enrollment's first run failed (400 versus expected 200); a diagnostic
rerun passed. First-run cause is unproven; possible boundary timing is not a
diagnosis. Preserve both and resolve deterministic enrollment evidence before
closing F02. F01's seven disposable registration checks passed on this source.

Authentication contract expectations have deliberately NOT been updated; auth
and account pins need individual successor review. Complete packaged startup,
actual password-to-MFA browser flow, broader administrator/session regressions,
independent review and configured activation are not established by these tests.
