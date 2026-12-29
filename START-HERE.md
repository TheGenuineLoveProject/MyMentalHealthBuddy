# MMHB release review and Positive Talk Space pilot
November 4, 2026 · Private owner and implementation handoff

## Owner decision

Keep the MMHB release on hold. Start with the session-management finding below in the existing implementation thread. For the business pilot, open Team-Huddle.html in a browser and print one page per participant. The included Owner-Pilot.md sets the price, buyer, follow-up rules and decision thresholds. Both are private drafts. The educational pilot can be demonstrated independently of MMHB.

## Candidate and evidence

The provided transcript ends with a structured transfer. Each of its 32 embedded files matches its declared length and SHA-256. Sixteen selected source files match entries in the 417-file manifest. The package inventory contains 953 distinct paths; its server entry agrees with the recorded server digest. The checker reads only the transfer. An independent original, signed attestation, full tree bytes, runtime tests, deployment configuration and live behavior were outside that verification. The transcript describes a clean main workspace at the time of the earlier observation; current working tree state is unknown.

| Identity | Historical record | Current capture |
|---|---|---|
| Source tree | 7b777ffb8aa2f8b376a314b85f303ead48fbe787db31c68832de051f535c037b | bb27496c4235892e31ba6098e4ab6f266b81626a1f2876e2d269c0c9b48b28b3 |
| Package tree | 9e4166ac482db384cc5a8cfb225b0e03b0aa103ae0ff149e26a0e042d2d1d4e4 | e000c47737906ab41b28e3a80be0b4574e029cc1a722836aba7663db03b8c13e |
| Server artifact | 31306657a01069fa347addcb32343dd5d355751e6e3bef0b4d6cc9732d24c22d | Same recorded digest |

Remote TheGenuineLoveProject/MyMentalHealthBuddy integration resolved to ed35be885b6dd1d99d2a744455c67dbdd2970af1; main resolved to c6642e4cb7f2d7ec50455f891820ae42d0a39729. Remote lookup for the locally reported 509810b152f1187367b920008eccdfb9a1ec094d returned 422. The deployment revision and relationship between these refs and the isolated candidate require evidence.

## Implementation owner acceptance queue

These findings apply to the supplied candidate. Consequences inferred from source need synthetic runtime checks. Routes appear mounted in server/app.mjs at 569 and 717.

| Priority / source | Observation and consequence | Acceptance evidence |
|---|---|---|
| 1. Session management, server/routes/account.mjs 393–439 | Session list fabricates one current entry. Revoke logs and returns success without invalidating the selected session. A person trying to sign another device out could believe it is safe to leave it unattended. | List two owned sessions. Revoke the other, then try its existing access and refresh credentials. Both must fail. Retain the current session. Reject a foreign session ID without revealing its owner. Retry revocation safely. |
| 2. Login state, server/routes/auth.mjs 211–268 and services/sessionBoundary.mjs 48–55, 83–103 | Password and MFA state are read before the session transaction. Its locked reread omits both. Login overlapping a password reset or new MFA enrollment could issue credentials from stale state. | Pause login after password verification, complete reset or MFA enrollment on a second connection, then resume login. Verify no session from the old proof and no MFA bypass. Check normal login and real password-to-challenge issuance as controls. |
| 3. Account deletion, server/routes/account.mjs 314–327 | Five independent deletes follow a pre-deletion audit entry. A mid-operation failure could erase part of someone's private history and leave the account active. | Inject failure after the first delete. Verify atomic rollback or a durable resumable process, then successful retry, correct audit outcome and isolation of another user's records. |
| 4. Packaging, scripts/build-server.mjs 10, 107, 132–139; g2-test.mjs 87–90 | Fixture applies replay SQL separately; package includes canonical SQL and copies an existing frontend. Prior report says canonical SQL lacks replay storage. Default start launches source. | Bind source, lockfile, toolchain, frontend, SQL resource and compiled package digests to one successor. Record the intended database provisioning path. Start the assembled runtime on disposable state and exercise MFA through its intended entry point, including unavailable replay storage. |
| 5. Fixture integrity, run-fixture.sh 6–14 | Cleanup can report a surviving PostgreSQL process without a failing exit status. The main runner lacks an overall timeout. Referenced session-fixture.sql bytes are absent from the transfer. | Supply fixture SQL digest and bytes. Bound execution, inject startup and shutdown failure, and require failure status plus independently checked cleanup. |

The TOTP verification service does combine time-step reservation, challenge consumption and session creation in one transaction, with credential delivery after commit. Preserve that behavior through retries and process restarts. OWASP guidance on session visibility and remote termination: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html

## Test accounting and release decision

The historical identity inventory maps 89 nodes across ten suites. October 14 reports 72 across eight suites. The remaining 17 split into eight account-draft React nodes and nine auth-provider React nodes. Five nested nodes are included in the 89. The supplied G2 runners declare 16 main checks, one restart check and four clock checks. Historical reports describe the 17 main/restart groups and a separate clock run. Do not add these to the 89 or carry their results across candidate hashes.

The next implementation receipt should include a row per test with suite, test title, source and package identity, result and evidence location. Include password-to-MFA, replacement-factor race, protected identity after login, revoked access after restart, negative cross-user access, and the 17 React cases. Include the deployed-version mapping, packaged startup and private browser journeys before release sign-off. Keep any missing row explicitly open. This review changed no application source and performed no deployment, migration, installation or application test. Historical identity gaps and source-to-build provenance remain open. There is insufficient evidence for an overall percentage or launch date.

## Reproduce the attachment check

The optional verify_transfer.py accepts the original pasted text file and prints the counts in verification.json. It reads the attachment as data and performs no network or application action. Supply the original text file path as its sole argument. The handoff omits the private source export.
