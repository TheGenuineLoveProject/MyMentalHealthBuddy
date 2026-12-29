# Development-only session activation

## Source and boundary
Application source: 0879699f19afaf9ae3af08a6d8f3f43f80492e27.
Owner authorized immediate development activation and development-wide sign-in-again.
Production activation was not authorized by this step.

## Reproduced evidence
- Queried the database selected by the running development process's connection
  setting without outputting connection credentials. Its cluster identity matched
  managed development and differed from managed production.
- Both session tables were absent before activation.
- Verified users identity column compatibility and schema creation permission.
- Executed the exact prepared manual migration in a transaction ending in ROLLBACK;
  all DDL succeeded. Then applied the unchanged migration to development with COMMIT.
- Restarted Start application, then inserted one explicitly synthetic administrator
  with a random password and invalid-domain email directly into development.
  No registration email flow or real customer account was used.
- Actual HTTP password login returned 200; protected administrator browser-health
  returned 200.
- Journal save returned 200 with exact multiline Unicode content and whitespace.
- Logout returned 200. Reusing its captured access token returned 401 from both
  /api/auth/me and /api/admin/browser-health.
- Restarted Start application again. Both old-token checks still returned 401;
  a separately issued valid token returned administrator 200 and reopened the
  synthetic journal with byte-for-byte string equality.
- Signed out the remaining synthetic session. Retained synthetic records and
  revocation evidence; removed the temporary credential receipt.
- Read-only final schema check: session tables present in development, absent
  in managed production. No production writes or publication.
- Main workflow logs show successful boot and canonical schema initialization.
  Separate mockup workflow reports a port conflict; not changed here.

## Limits and release gates
- ADMIN_TOKEN is not configured in development. Actual secret-exchange login
  could not be qualified; no credential was added or rotated.
- Existing customer journals were not read. Preservation evidence is additive
  migration structure and exact synthetic restart/reopen, not an audit of all data.
- No complete combined regression, frontend rebuild, concurrent refresh/logout,
  provider outage, recovery/browser or accessibility acceptance run in this step.
- Production runtime target mapping, activation timing and production legacy-token
  transition still require their own preflight and authorization.
- Release NO-GO. Development activation is applied, not full release qualification.
- Safe rollback retains session tables, tombstones and enforced checks; never
  revert to signature-only access verification. If needed deny protected routes
  rather than silently reopening revoked access.
