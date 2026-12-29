# Final isolated qualification — 2026-10-08

This supplement supersedes the **coverage status** in
`administrator-accessibility-review-2026-10-08.md`. It is verification of a
prepared candidate, not deployment approval, a clinical validation, or a WCAG
conformance certificate.

## Administrator inventory and actual handlers

`administrator-mounted-inventory-2026-10-08.json` resolves literal imports/mounts
from the current application entry point and classifies 121 administrator
declarations, 13 public/account diagnostics, and 52 unmounted candidates.
The earlier 831-row broad search is not the authoritative mounted inventory.
Inline application aggregates and internal guards are separately covered by the
original handler tests. Regenerate the inventory with
`node scripts/operations/classify-administrator-routes.mjs`.

**273 isolated tests passed**, using actual routers/guards and controlled
database, file, scheduler, subprocess and provider boundaries. Coverage now
includes mounted AI prompt/audit views, AI insights, analytics summary, blog
statistics, publishing diagnostics/status/signals, integration diagnostics,
feedback, leads/CSV export, narrative drafts, products/purchases, social signals,
social-posting diagnostics, kernel and system history.

Every inventoried remaining administrator route denies missing, invalid, expired,
and ordinary-user credentials before effects. Both administrator methods execute
every remaining read handler: account bearer JWT and the session returned by
the actual configured-token exchange. An absent synthetic draft-pack returns
the expected handler-level 404; it is not counted as successful retrieval.
Write operations outside diagnostics/maintenance are tested for denial, not
for sending mail, publishing content, or initiating payments.

Found and repaired:

- Mixed routers previously rejected the exchanged-session header. A path- and
  method-scoped guard now verifies it before existing downstream guards.
  Adjacent ordinary/public operations are not blanket-guarded.
- Analytics checked an `isAdmin` property not issued by the account-token method;
  it now uses the verified role.
- Lead exports/listing compared the bearer to the raw static secret. They now
  use the same expiring administrator-session verifier as browser administration.
  Raw-secret callers must exchange it at `/api/admin/verify-token` first.
- The browser request helper attaches administrator sessions to these explicitly
  privileged paths, for the appropriate HTTP method, only on the same origin.

Internal health/repair routes retain their different contract: browser
administrator sessions are denied; the internal credential is required. The
36 legacy repair branches remain covered with controlled effects. Some branches
describe actions without performing them; a successful envelope is not proof of
a genuine system repair.

The final sync preserved incoming current-role rereading for account
administrators. Additional actual-handler tests prove that demoted/deleted
accounts receive 403 and account-lookup failures receive 503 before effects,
including mixed-router exports. Shared exchanged sessions have no account ID.
Durable revocation remains part of the separate session-boundary work and its
approved migration window. No migration or legacy-session cutoff was applied.

## Accessibility findings

The isolated built frontend was checked at 320, 375, 768 and 1280px:
pricing reflow, larger text, two-times text size, toolbar keyboard activation,
Escape/focus return, and denied local/session storage. Startup has zero uncaught
page errors with storage denied and mounts the actual React consent dialog.

Additional 320px checks cover home, privacy, safety, research, FAQ, sign-in,
registration and administrator sign-in: no horizontal overflow or unnamed visible
controls were found in the sampled DOM. Each also passed a CSS 200% layout-zoom
check. This is CSS zoom/reflow evidence, not a claim about every native-browser
zoom mode or an iOS software keyboard. Protected personal histories were not
opened with real accounts. Administrator authorization is proved by the handler
suite, not by pretending the static frontend fixture is a live authenticated app.

The toolbar's 35-tab sample had visible focus targets. The visible solid-color
text contrast sample had no failures. The pricing heading's pale gradient and
translucent subtitle were removed to use the existing dark text colors.
Any remaining unmeasured entries are recorded rather than silently passed.
Floating controls are checked for
48px dimensions, viewport containment and center-point occlusion. The machine
record distinguishes absent helpers from visible helpers; no empty result is
proof of keyboard avoidance. Native assistive-technology certification and
gradient contrast remediation are release-quality follow-up, not a completed
conformance claim.

Machine evidence: `administrator-browser-evidence-2026-10-08.json`.

## Public-copy audit

`public-claims-inventory-2026-10-08.json` scans the entire client source into
categorized, source-line-addressed candidates: ratings, clinical language,
privacy, pricing, safety, NLP/quantum. It includes dormant components and code
identifiers; a match alone does not prove public reachability or an invalid claim.

Reviewed category conclusions:

- **Ratings:** pricing/course display claims were removed earlier. A remaining
  `4.9★` User Rating in `components/BenefitsSection.jsx` has no provenance in
  this qualification and must not be treated as verified social proof.
- **Clinical:** `AboutSection.jsx` and `content/routes/marketingRoutes.js` still
  use “proven psychological frameworks”; the latter also calls a feature
  “AI Therapy Chat”. `GroundingTechniquesPage.jsx` links bilateral stimulation
  to EMDR and hemisphere integration. These need editorial/clinical review;
  generic research citations do not validate this app's efficacy.
- **Privacy:** removed an unconditional complete-control/removal implication.
  Processing/deletion limits now accompany the main policy. Assertions about
  marketing use or retention need owner/provider confirmation, not inference
  from application source. No HIPAA or end-to-end-encryption certification is
  supplied by this audit.
- **Pricing:** actual billing integrations were not invoked. Admin billing's
  count-times-assumed-price MRR is an estimate, not reconciled provider revenue.
  Static prices, entitlements and cancellation/refund copy require comparison
  with the owner's approved offer before launch; this is not a transaction test.
- **Safety:** disclaimers/crisis resources are present, but should never promise
  guaranteed detection, availability or clinical support. No crisis interception
  guarantee is inferred from the passing automated safety checks.
- **NLP/quantum:** visible NLP tile/module wording was changed to optional
  reflection prompts, explicitly not validated treatment. Internal names and
  comments are not consumer claims. The quantum concept now explicitly says
  “not quantum science or treatment”; the retained ID is compatibility, not
  scientific validation. An idiom about “quantum leaps” is not a clinical claim.

These are identified audit findings, not silently deferred checks or claims
that all marketing is approved. No external research/provider validation,
real-user interviews, payment, message or publishing operation was performed.

## Full package and isolated runtime

Final frontend build and full server packager passed; the packager materialized
34 runtime packages without relaxing symlink or lock checks.
The exact newly built distribution was copied into the isolated runtime before
starting it, preventing reuse of the earlier server bundle.

Production-mode startup passed with a fresh disposable TLS PostgreSQL instance,
synthetic discovery and disabled provider network calls. Missing administrator
credentials returned 401. **Configured `npm test` passed** against that fixture,
including TypeScript, security/session/safety/contract checks and TLS policy.
The generated live-status document was restored so fixture success is not
misrepresented as the configured application's status.

This does not establish a clean dependency installation, production deployment,
provider sign-in/delivery, or post-migration behavior. All application writes
were to disposable fixtures. Managed application workflows and `.replit` were
left unchanged.

## Candidate and rollback

Pre-sync candidate manifest and SHA-256 fingerprints:
`administrator-final-candidate-evidence-2026-10-08.json`.
The continuation baseline is `567ee4dc85090bc89c06696c97ca1b7ed2cca3fe`;
the earlier baseline/evidence remains in the original report.
Baseline blobs of changed tracked files are copied to the private candidate's
`rollback-final/` directory and byte-compared. Added files are listed separately.
No whole-repository reset or database rollback was performed.

To recover, preserve subsequent edits, restore only listed changed files from
that baseline and remove only the listed new qualification/helper files after
checking their users. This verifies file recoverability, not a deployed rollback.
Explicit human approval remains required before any release.

After syncing with the main project, see
`administrator-merged-candidate-evidence-2026-10-08.json` for the merged source
fingerprint and package hashes. Browser screenshots and measurements above
identify the pre-sync UI candidate, not unrelated UI changes arriving from main.
