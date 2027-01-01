# Task #60 continuation — full scope open, release NO-GO

## Source, environment and boundaries

Initial clean HEAD: 495cfd8e304f0e8040b044e7f08e28f8b535e80f.
Initial code fingerprint: 8066b075c9428feabd9ab034b47c45fdda079726e9b91a1f7da481e0fc58c184.
Final edited fingerprint: d63fa3a3d9084fad979654293739ccfff3f98d294b734a5bae90305c46f5344e.
Definition: sorted tracked/nonignored untracked files, excluding docs/,
attached_assets/, .local/, .agents/; SHA256(path NUL contents NUL).

Fresh git archive + actual npm ci, not reused/symlinked dependencies.
Node24.13.0, PostgreSQL16.10, full packaged application on isolated port6088.
Only disposable /tmp/mmhb-full-H8LW4H received history schema and synthetic
accounts. Configured services/databases, production, recovery settings,
credentials, billing and task ownership were not changed.

## Repairs actually applied

1. Grief Letter now distinguishes an acknowledged draft retry from a finished
   letter. A matching confirmed draft replaces the stale failure with explicit
   guidance to choose Save Letter; it does not automatically complete that action.
2. usePrivateHistory's acknowledged-payload comparison now ignores JSON object
   member order. PostgreSQL JSONB reorders keys; stringify comparison previously
   missed a matching receipt, causing a repeat draft write with an obsolete
   expectedRevision and a false conflict. Arrays, types, exact strings, identity
   and genuinely changed content remain distinct. The client's active-identity
   assertion also runs before reusing an acknowledged item. No blind revision
   rebasing, conflict bypass or authentication relaxation was introduced.
3. Removed the Grief Letter's unconditional safe-storage footer; confirmation
   language distinguishes unconfirmed drafts from saved letters.

## Executed evidence and limits

| Requirement | Expected / observed | Status |
|---|---|---|
| Clean installation/build/package boot | Fresh npm ci; frontend and server package exit0; real isolated ready200 | PASS |
| Entire npm test after final edits | Exit0; typecheck and unchanged authentication-contract drift checker included | PASS |
| JSON equality focused regressions | Five tests: JSONB ordering, nested objects, array ordering, exact content/identity/types, no prototype mutation | 5 PASS |
| Recovery/ownership isolated suite | Existing disposable harness executed; 27 pass | PASS; not every browser surface |
| Grief failed draft retains text | Matching encoded draft PUT receives controlled503; exact editable Unicode draft and operation retained | PASS on initial candidate |
| Reconnect without automatic submission | Zero matching grief PUTs during offline→online observation with Retry untouched | PASS on initial candidate |
| Manual retry | Matching real200 operation receipt, exact revised draft in account history | PASS |
| Separate final save | Retry alone does not complete final letter; explicit Save updates final record with exact payload | PASS after repair |
| Final edited candidate/restart | C letter exactly reopened; explicit save200, receipt owner matches C, new guidance visible | PASS |
| Newer edit versus older receipt | Older v2 receipt did not claim v3 saved; changed v3 required conflict review | PASS before comparison repair; exact-text rejection additionally unit-tested after repair |
| Offline logout | Honest failure, A remains signed in; later successful logout removes A content in both tabs | OBSERVED, not offline revocation or guaranteed local privacy lock |
| Account switch | B Grief/Meaning editors blank, old tab follows B without A text | PASS on initial candidate, limited surfaces |
| Unowned legacy marker | Exact supplied glp_gratitude sentinel unchanged/undisclosed in checked A/B pages | PASS for that opaque sentinel only |
| Weekly currentStep warning | Transient warning clears after requests settle, no pending entries; response statuses not captured | LIMITED PASS, not durable receipt proof |
| Exact billing bodies/restart, endpoint timeout/post-auth connection termination | Existing committed server evidence retained; backend unchanged here | INHERITED PASS, not rerun |
| Billing Plan Distribution keyboard / broader state matrix | Not exercised in this browser continuation | UNRUN |
| Delivered pending response across identity change | Not held/delivered during this run | UNRUN |
| Remaining private editors, historical legacy formats, broad multi-tab failures, administrator matrix | Original #60 requirements retained | UNRUN beyond existing scoped evidence |
| Screen reader / native zoom / physical device | No such observation | UNRUN |
| Production project/branch/runtime association | Owner hostname supplied, authoritative associations unavailable | RECORD/ACCESS-BLOCKED |
| Production cutover/window/reauthentication | No separate authorization | APPROVAL-BLOCKED |

The normal npm pipeline's foundation helper retains its existing CI skipped
status/soft probes; exit0 is not proof of every release or production check.

## Failures preserved and reruns

- Initial tester lacked usable synthetic credentials. Parent created A/B through
  the real registration endpoint and supplied fixture-only inputs; no real account
  or secret was requested.
- Early matcher missed the encoded draft path and allowed a normal save. That
  event is NOT counted as successful failure injection.
- Draft retry receipt was initially ambiguous; actual operation/item capture
  proved successful draft persistence and the separate unfinished final record.
- An edited-during-retry case required legitimate409 conflict review and did not
  establish the simple matching-receipt guidance. A fresh no-edit case did.
- That clean case exposed the stale revision/key-order defect: draft retry200
  followed by final Save's draft409. Corrected comparison passed in fresh C.
- C's first armed interception missed a deduplicated draft request; observer
  recorded injected:false and an explicit setup save created revision1. Corrected
  timing produced the intended503→matching Retry200→explicit final Save200,
  revision2. No earlier record/conflict was deleted to obtain a pass.
- Final post-restart smoke on final edited code returned final revision3 and
  exact prior C text, confirming the active-identity guard did not break saving.

Evidence files: private-failure-matrix-current.json,
private-failure-matrix-rerun.json, grief-retry-receipt.json,
grief-retry-repair-rerun.json, grief-simple-retry-rerun.json,
grief-final-retry-acceptance.json, grief-final-candidate-smoke.json under
docs/evidence/. These retain screenshots, expected/observed results and failures.
Screenshots t0hdt0 and wmw26w were visually inspected. They are browser evidence,
not screen-reader or native-zoom observations.

## Mapping handoff and cleanup

The complete owner-provided PGHOST is stored privately by the owner, with
provenance and the minimal provider/deployment-owner handoff kept out of this
repository.
No hostname suffix, provider project ID, branch ID or live binding was inferred.
Neon integration-directory metadata was not_setup; nothing was connected.
Seven-day PITR/scheduled-backup screenshot settings are not restore-test evidence.

Before cleanup: zero idle transactions, zero lock waiters. Safe package restarts
and final app shutdown exit0; PostgreSQL stopped and ports6088/40383 closed.
See private-failure-current-candidate.json. Logs are retained under
.local/qualification/private-failure-matrix/. No main workflow was restarted.

## Next accessible milestone and effort

Continue remaining billing Plan Distribution keyboard/state coverage and
Meaning Map/Weekly Reflection failure, explicit-retry and delivered identity-change
cases. Do not repeat unchanged SQL billing passes or expand a single opaque legacy
sentinel into every-format coverage. Separate account-field multi-version recovery
warnings observed during A's conflict flow remain to be fully qualified.

Engineering estimate: 1–2 focused passes for that milestone, then several further
passes for the larger original inventory, conditional on findings. This is not an
estimate of completion date. Waiting for authoritative external mapping records
is unknown and separate. Full #60 remains open; no replacement tasks or reduced
assessment closure were created.
