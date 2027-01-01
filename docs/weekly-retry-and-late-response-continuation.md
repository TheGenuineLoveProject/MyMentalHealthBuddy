# Task #60 — Weekly Reflection milestone, full scope remains open

## Reconciliation and candidate

The owner's reported candidate was preserved and committed before this turn:
HEAD `3a0861ecb6057a15528e7441da7cbfb34e462b1d`, initially clean.
Reconstructed initial application fingerprint exactly matches the supplied
`caa5ebde610158f1458e8c994beb7a962f9c51f553efcf8b57d61f17b190185c`.
Meaning Map and earlier repairs were not replayed or overwritten.

Final edited fingerprint:
`e7675496e46d3877c2eed809f22dca2011f08a31f7f12d105ca928fbf8a04193`.
Definition and cleanup are in `docs/evidence/weekly-current-candidate.json`:
SHA256 of sorted tracked/nonignored path NUL contents NUL, excluding docs/,
attached_assets/, .local/, .agents/. Only WeeklyReflection.jsx application code
changed this turn. Changes/evidence remain uncommitted.

Node24.13.0, PostgreSQL16.10, automated Chromium, disposable full application on
6088, PostgreSQL45477. Reused previously clean-installed dependencies; this was
NOT a new clean installation. Only the fixture received history schema/data and
synthetic A/B accounts. No configured database/service was modified or restarted.

## Demonstrated defect and repair

An actual encoded Weekly Reflection PUT received one controlled browser503.
Explicit global Retry sent the identical operation/body and obtained a genuine
fixture200 receipt, but the page falsely continued to say the save was unconfirmed.

Saved now derives from the full acknowledged answers/week-range payload with no
pending tool operation. Exact strings, including whitespace, are compared using
the existing JSON equality/prepare helpers. Matching receipts clear stale errors;
different current content is not considered saved. The positional form-state slot
before recordId remains intact, preserving its owner-bound identity mapping.
Success wording reports confirmation rather than promising safe storage.

The separate navigation-warning cause has NOT been repaired by disabling guards.
Real unsaved-content protection remains active.

## Requirement ledger

| Requirement | Expected / observed | Status |
|---|---|---|
| Failure retains five complete answers | Matching browser503, editable/review content retained, no false Saved, explicit Retry | PASS |
| Explicit retry | Same URL and byte-identical operation/body; actual fixture200 with matching operation ID/revision | PASS |
| Retry UI | Initial stale error reproduced; repaired Saved visible and error/retry UI cleared | FAIL → repaired PASS |
| Reconnect | Offline→online produced zero additional private PUTs before explicit Retry | PASS |
| Exact content | Previously confirmed A five answers reopened/inputValue matched Unicode, spaces, tabs and trailing blank lines; confirmed B record reopened with all five strings/week-range exactly matched | PASS for those records |
| Latest modified A retry record reopened | Its receipt confirmed; the later diagnostic reopened a B record, not that exact latest A record | UNRUN for that particular reopen |
| Newer edits during pending save | Exact-match implementation does not grant confirmation to different content; required browser race not exercised | UNRUN |
| Normal saved navigation | Fresh B normal200/requestfinished, disabled Saved, no pending:v1 keys, yet Reopen link triggers confirm | REPRODUCED unresolved |
| Earlier field-request settlement | Tracker began before final Save, not before field entry; no pending keys seen, but all earlier field requests were not enumerated | PARTIAL |
| Full regression | npm test exit0 with typecheck and unchanged authentication-contract check | PASS |
| Build/package | Frontend/full package built; safe stop-before-replace restart exit0, ready200 | PASS |
| Five JSON tests | Abstract JSON semantic equality tests rerun, all pass | PASS; not billing evidence |
| Cleanup | Zero idle transactions/lock waiters before stop; shutdown0, PostgreSQL stopped, ports6088/45477 closed | PASS |

The post-save dialog is a window.confirm from the document capture-phase
anchor-click guard, not a demonstrated native beforeunload warning. The captured
stack identifies useUnsavedPrivateWarning, but not the specific mounted hook
instance supplying dirty=true. The writer:v2 session value is an opaque writer
identifier, not malformed pending JSON. Do not remove guards or declare pending
work nonexistent solely from a disabled Saved button.

## Late-response matrix — no cancelled request counted as a pass

| Cell | Actual observation | Verdict |
|---|---|---|
| A save held, logout in second tab | Original document nonce/fetch observer disappeared; full-document navigation | UNRUN delivery |
| Controlled real-B credential replacement via native cross-tab storage events | Original nonce survived; B verified by real auth endpoint; B draft established | Setup demonstrated, not ordinary login/logout UI acceptance |
| Held A save response released after that replacement | Fetch aborted before release; null response status, no response.json handling | UNRUN delivery |
| A read success / failure / denied credential after B | Not delivered/handled | UNRUN |
| A save success / failure / denied credential after B | No qualifying delivered response | UNRUN |
| B state after cancelled attempt | B identity and draft remained, A answer text absent on target page | Limited observation, not post-response isolation |
| Held/failed logout and deliberate retry | Full requested matrix not exercised this turn | UNRUN |
| Server accepted A write before logout, ownership/order | No qualifying acceptance-order capture for held probes | UNRUN |
| Stale retry under B | Not attempted with surviving old operation callback | UNRUN |

The tester called the abort an application bug. That conclusion is NOT adopted:
the request has an existing30-second abort deadline, and elapsed hold time/abort
origin were not established. Do not weaken timeout/cancellation to force delivery.
The storage-writing tab retained an A-ID banner, but controlled localStorage
replacement bypassed its normal login state updater; native storage events go
to other documents. This does not independently establish a normal-login leak.

Next valid diagnostic should pre-stage the real B session, capture monotonic
request/abort/release timing and abort origin, and execute the switch/draft/release
within the existing request deadline. Require an unchanged document nonce AND
actual application handling. Do not repeat navigation-destroyed probes as passes.

## JSON test scope and retained evidence

The five tests cover JSONB object-key reordering; nested object equality versus
array order; exact string/identity differences; JSON types/key presence; and
input/prototype safety. They contain NO billing endpoint requests, restarts,
administrator login, financial totals or outage assertions. They close no billing
restart requirement. Prior billing body/restart evidence remains separately
recorded with its original candidate/environment, not rerun or expanded here.
Prior320/375 billing arrows still cover secret-admin only.

Raw sanitized reports:
- docs/evidence/weekly-failure-initial.json
- docs/evidence/weekly-retry-rerun.json
- docs/evidence/weekly-warning-delivery-diagnostic.json
- docs/evidence/weekly-cross-tab-delivery-attempt.json
- docs/evidence/weekly-current-candidate.json

Screenshot95sk3y visually inspected. Full test/build logs retained under
.local/qualification/weekly-retry/. Existing npm CI foundation-helper skipped/soft
probe behavior is unchanged; exit0 is not every release gate. The historical
authentication-hash mismatch is not a current failure.

## Remaining scope, authority and estimate

Keep all original #60 reachable private-surface, two-account/guest/multi-tab,
legacy-data, administrator denial/state, failure, exact-content and accessibility
requirements open where not already evidenced. Actual screen-reader, native zoom
and physical-device acceptance remain unrun. No replacement/follow-up tasks were
created because these gaps are already inside #60.

The owner-supplied hostname remains in private owner storage, not in this repository.
No repeat request for it, mapping inference or production permission was made.
Provider project/branch and active-runtime binding are still unverified;
production cutover timing/forced reauthentication remain separately reserved.
Development activation/revocations were untouched.

Release NO-GO. Next focused milestone is identifying the actual dirty guard and
obtaining one genuine delivered late-response cell before expanding the matrix.
Estimate1–2 further diagnostic/repair passes for that milestone, conditional on
findings; several further passes remain for full scope. External mapping-record
waiting time is unknown and separate. No completion date is promised.
