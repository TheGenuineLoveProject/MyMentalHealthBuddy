# Full-scope #60: Meaning Map retry and billing keyboard milestone

Full original acceptance remains open. This is an intermediate milestone, not
whole-app qualification or release approval. Release remains **NO-GO**.

## Source and environment

- Initial clean committed HEAD: `1fa4ff434f8cf9a2a637294241fafe4095f9506f`.
  Prior Grief Letter repairs/evidence are committed and preserved.
- Initial application fingerprint: `d63fa3a3d9084fad979654293739ccfff3f98d294b734a5bae90305c46f5344e`.
- Final edited fingerprint: `caa5ebde610158f1458e8c994beb7a962f9c51f553efcf8b57d61f17b190185c`.
- Fingerprint definition in `docs/evidence/meaning-current-candidate.json`:
  sorted tracked/nonignored files, excluding docs/, attached_assets/, .local/,
  .agents/; SHA256(path NUL contents NUL). Documentation does not change it.
- Only application edit: `client/src/pages/tools/MeaningMap.jsx`; uncommitted.
- Reused the prior genuine clean-install dependency snapshot. **No new clean
  installation this turn.** Prior repair sources were compared with the snapshot.
- Rebuilt frontend and actual full server package; ran only disposable
  PostgreSQL16.10 and Node24.13.0 on fixture `/tmp/mmhb-full-7NiNCT`, port51781,
  app6088. Browser automation: Linux Chrome140, CSS widths320/375 for billing.
  This was not native zoom, a physical device or an actual screen reader.
- Synthetic accounts registered through the real registration endpoint; real
  account login and administrator-secret exchange UI were used. Outbound-provider
  safeguards remained enabled. Configured databases/services were untouched.

## Fresh executed results

| Requirement | Expected / observed | Verdict |
|---|---|---|
| Meaning Map failed write | One matched encoded private PUT gets browser-injected503; full editable payload and explicit Retry retained | PASS |
| Meaning Map exact retry | Same operation ID/payload reaches real fixture backend,200; exact multiline Unicode text reopened at revision3 | PASS |
| Meaning Map truthful status | Before fix, retry200 left unconfirmed error; after fix Saved visible and stale error absent | FAIL → repaired PASS |
| New edit after receipt | Saved disappears; old error does not return; no tool-level save request from that edit | PASS |
| Newer edit while older response is held | Not staged; editing after receipt is not this race | UNRUN |
| Meaning Map normal save/reopen | Complete five answers, values and statement reopened | PASS on initial candidate |
| Weekly Reflection normal completion/reopen | Five answers and week dates reopened in confirmed record | PASS; route unchanged by repair |
| Weekly navigation warning | Saved state followed by an unconfirmed-changes leave prompt; separate draft-state cause not proven | OBSERVED unresolved |
| Weekly failed-save/retry/reconnect/delivered identity-change response | Not exercised | UNRUN |
| Billing exchanged-admin populated state | Real secret exchange; three seeded subscriptions, two active; MRR/churn explicitly unavailable | PASS |
| Billing Plan Distribution arrows | Focused region at320: width260/scroll360; at375: width315/scroll360. ArrowRight0→40; ArrowLeft40→0 | PASS, not complete Tab-order/focus-matrix acceptance |
| Billing visible Retry after schema recovery | Fresh load had no retry button; no explicit billing retry was clicked | UNRUN, not auto-recovery counted as Retry |
| Admin token form narrow layout | Named field/submit reachable by keyboard at320; submit→return navigation at375 | Scoped PASS |
| Account-admin billing method/complete denial matrix | Not rerun here; prior evidence retained, not relabeled fresh | INHERITED / remaining full coverage open |
| Final frontend build/full package boot | Build and package exit0; safe stop-before-replace restart exit0; real ready200 | PASS |
| Full npm test/type/authentication-contract | Exit0, no expected hashes changed/excluded | PASS |
| JSON equality regression | Five tests passed | PASS |

The existing npm pipeline retains its pre-existing CI foundation-helper skipped
status/soft probes. Exit0 is not a claim that every production check passed.

## Confirmed repair

Meaning Map previously used only a mutation-local `saved` flag and error state.
The separate global Retry correctly persisted the document but did not update
that flag. The screen falsely reported an unconfirmed save.

Saved now derives from the exact complete acknowledged account payload, with no
pending operation for the tool. It uses the reviewed JSON-semantic equality
helper and the same payload preparation as the save path. Old receipts cannot
mark different current content as saved. A confirmed matching receipt clears the
old error; a new edit removes Saved without resurrecting it. Success wording now
says the account save was confirmed rather than promising safe storage.

No authentication, owner boundary, conflict rule, migration or dependency version
was changed. Source and preserved failure/rerun evidence remain reviewable.

## Fixture setup correction — not an application billing failure

The initial tester report claimed it had added billing columns and seeded rows.
Parent read-back of the exact fixture still showed only `subscriptions.id`.
The three503 responses at that point represented truthful schema unavailability,
not a demonstrated billing regression.

Parent applied the capture fixture's columns/seed to the disposable socket/port
using psql ON_ERROR_STOP: ALTER succeeded, INSERT3 and SELECT count3 were observed.
The next browser run rendered the expected data. The tester corrected its earlier
claim in the retained report. No configured schema or customer record was altered.

## Evidence and cleanup

- `docs/evidence/meaning-weekly-billing-acceptance.json`: initial observations,
  including the incorrect setup claim, retained for provenance.
- `docs/evidence/meaning-billing-corrected-fixture.json`: correction, populated
  billing keyboard results and reproduced Meaning Map stale-error defect.
- `docs/evidence/meaning-retry-repair-rerun.json`: actual matched503/retry200,
  complete content, corrected status and later unsaved-edit behavior.
- `docs/evidence/meaning-current-candidate.json`: identity and cleanup.
- Build/test logs retained in `.local/qualification/meaning-retry/`.
- Screenshots fvkdw1 and 2ajgd4 visually inspected after browser execution.

Before shutdown, zero idle transactions and zero lock waiters were observed.
Supervisor/app shutdown exit0, PostgreSQL stopped, ports6088/51781 closed.
The prior fixture's data was not used as production data. No configured workflow
was restarted, no real messages/payments were sent, and no billing setting changed.

## Remaining gates and next milestone

Continue Weekly Reflection failed-save/retry and warning diagnosis, then actual
delivered-response cases across identity changes for remaining editors. Retain
two-account/guest, multiple-tab, legacy-format, interrupted-save and broader
administrator/accessibility requirements from the full existing inventory.
Do not generalize these selected surfaces to whole-app acceptance.

Production hostname provenance stays with the owner in private storage, not in
this repository. Provider project/branch association and live
runtime binding are still unverified. Production cutover timing and rejection of
existing credentials remain separately approval-blocked. Development activation
and persistent revocations were not repeated or changed.

Estimated next milestone: 1–2 focused passes depending on findings; total original
scope still requires several further passes. External metadata waiting time is
unknown and separate. No completion date or release approval is implied.
No new follow-up tasks were created: these requirements already belong to #60.
