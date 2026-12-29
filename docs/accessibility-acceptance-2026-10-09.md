# Scoped merged-interface accessibility acceptance — 2026-10-09

## Source and boundaries

Before: clean `1579c1b5a76dbab088abed91c6022cfc54df687a`, preserving the
committed independent session/admin/recovery qualification.

After: same HEAD plus uncommitted frontend-only utility, login/recovery and
stylesheet changes. Candidate SHA-256:
`d6f649143a8bfa8c388fe3c21e1552e0424d9995f399860643759bf5293e16aa`.
Fingerprint: HEAD plus NUL, followed by sorted changed/untracked source paths,
path plus NUL, bytes plus NUL; exclude docs/, .agents/, .local/ and Markdown.
Final tested frontend entry: `/assets/index-CEi19KH-.js`.

Private-history and dependency implementation ownership was not duplicated.
Private editor files, authentication/session enforcement, configured databases,
production, secrets and application settings were not edited. Development
activation and persistent revocations were untouched. Existing session suites
were not rerun without an affected change.

## Guidance consulted live

Official W3C WCAG 2.2 Understanding pages:

- https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html — text and
  text controls enlarge to 200% without losing content/functionality.
- https://www.w3.org/WAI/WCAG22/Understanding/reflow.html — vertically
  scrolling content reflows at 320 CSS pixels; 1280px at 400% zoom is equivalent.
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html —
  ordinary text 4.5:1, large text 3:1, subject to documented exceptions.
- https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html —
  required identifying/control-state information 3:1 against adjacent colors.

No WCAG conformance certificate or release approval follows from these checks.

## Repairs applied

- Companion uses a native modal, named input/log and voice state; background
  keyboard access is constrained while open. Close explicitly releases native
  modal inertness before returning focus. Incoming messages do not steal focus.
- Feedback retains its launcher, gives message/email/action controls names,
  moves focus between steps, uses a native modal and supports Escape/Close with
  focus return. Separate seven-day suppression is retained. Success stays
  available until dismissal; request payloads were not changed.
- Accessibility toolbar offers author-supported 200% text enlargement,
  including computed fixed-pixel text and control text, not merely root sizing.
  New content/resizes/font loads are remeasured. Enlarged options use one column,
  normal word wrapping and a sticky closing header with internal scrolling.
- Consent settings transitions preserve meaningful focus.
- Login validation focuses an invalid field. Recovery uses accessible labels,
  readable errors and responsive card/field sizing. Forgot-password transport
  errors no longer expose raw status/JSON; retained email and existing submit
  provide explicit retry.
- Scoped borders, solid colors and focus outlines improve utility/auth contrast.
  Removed focus-triggered hiding of mobile launchers. Recovery decorative layers
  no longer inflate content width; administrator Refresh does not split words.
- Removed a nested interactive crisis-support button/link.

Implementation scope and text-scaling limitations are additionally recorded in
`client/src/accessibility-repair-notes.md`. Text scaling does not cover SVG,
canvas, pseudo-element text, shadow roots or frames; attribute-only font changes
may need a subsequent measurement trigger. It is not proof of all-page resizing.

## Environment and method

Chrome 140 on Linux, fresh contexts, service workers blocked, cache disabled.
1280×900, 375×812 and 320×800 CSS viewports, DPR 1.
Only isolated HTTP port 6088, disposable PostgreSQL fixture
`/tmp/mmhb-full-zDKY4f`, safe provider/network substitutes. Its prior synthetic
records were preserved; no migration or configured-service restart was needed.
Newest frontend distribution was copied into the isolated server and verified
by served asset URL. Synthetic account registration and administrator-secret
exchange used actual handlers. No real messages/payments/provider operations.

200% used the application's actual text-enlargement setting. Native browser
zoom shortcut did not change innerWidth=1280, DPR=1, visualViewport.scale=1 or
CSS zoom=1. Therefore **native 400% zoom is UNRUN**, not inferred from emulation
or increased device pixel density.

## Failures preserved and affected successful reruns

| Initial observed failure | Repair / final observed result |
|---|---|
| Companion Escape closed but left focus on BODY | Modal closed before external focus; Escape and explicit Close restore launcher focus |
| Feedback Escape left panel open and focus on BODY | Native modal/capture handling; actual Escape and Close dismiss and restore launcher |
| Other launcher overlapped feedback input/category | Native top layer isolates modal; no control occlusion in recheck |
| Enlarged toolbar fragmented words/clipped choices | 359px-wide single-column panel at 375px; Close remains visible at scrollTop 129 and 265, Reset reachable |
| Reset card clientWidth 299 / scrollWidth 379 at 200% | Final card 267px, form/fields/button 233px border-box; document client/scroll 365/365 |
| Forgot-password 503 displayed raw JSON | Exact intercepted POST count 1; friendly unavailable guidance, email retained, enabled Send Reset Link |
| Administrator Refresh split into fragments | 99px nonshrinking nowrap control, wrapping header; document width 365/365 |

The final feedback native `cancel` event counter was zero: observed Escape
behavior passed through the application's handler/programmatic close path.
Do not claim that native cancel dispatch was verified.

## Other executed acceptance

- Public crisis guidance, 988 and safety content rendered as guest.
- Consent Settings Escape/focus return passed before the final targeted rebuild;
  that unchanged behavior was not repeated.
- Real text enlargement measurements: crisis paragraph 14→28px, line height
  21→42px; hotline heading 18→36px; login heading 23.2→46.4px,
  label/input 15→30px, button 13.125→26.25px. Root remained 16px.
- At Medium, login/crisis 320px and crisis 375px had no document-wide overflow.
  Final enlarged recovery/card and toolbar checks above cover their specific
  repaired layouts, not every route/state at every scale.
- Accessibility Escape restores launcher, closed children removed from DOM,
  Reset reachable by Tab with a visible 3px outline.
- Empty login exposed both errors and stable focus on invalid email input.
- Actual synthetic private journal save with sharing unchecked, and gratitude
  account saves on journal/wellness, displayed confirmation. No new claim about
  cross-account isolation or late responses beyond the previous ledger.
- Guided Common Humanity reflection reached step 2/4 with named Back/Next.
- Synthetic administrator login opened health and billing. Billing truthfully
  showed zero subscriptions and unavailable MRR/churn; no billing mutation.
  Health showed unknown deep-health/probe state; Re-probe/Self-heal not activated.
- Controlled feedback/recovery 503s retained input. Feedback showed failure
  feedback; forgot-password explicit resubmission was observed before the
  friendly-copy repair. Final copy repair recheck proved one intercepted request
  and enabled retry action. Reset retained both fields during its earlier
  injected failure; no final reset submission was made.

### Measured solid-color contrast samples

| Pair | Ratio |
|---|---:|
| Login text rgb(47,93,93) / rgb(250,249,247) | 7.02:1 |
| Login identifying border rgb(98,124,113) / field background | 4.30:1 |
| Focus outline rgb(23,63,60) / field background | 11.01:1 |
| White Sign In text / rgb(47,93,93) | 7.38:1 |
| Billing statistic and empty-state text / white | 11.37:1 / 11.54:1 |
| Crisis website link / resolved background | 7.02:1 |
| Utility launcher white / teal | 7.38:1 |

These resolved pairs pass applicable thresholds. Gradient/translucent crisis
warning, hotline and call surfaces, transparent error/title pairs and other
unsampled states remain unmeasured. Colors were unchanged in the targeted fixes.

## Screenshots

Browser evidence IDs:

- Initial failures: `c5gdzv` companion focus lost; `7kv151` feedback Escape;
  `ciuy0k` feedback failure/overlap; `ijhnpb` raw recovery error;
  `icekyd` reset overflow; `s4x0f3` administrator wrapping.
- Post-fix: `0ghazb`, `kzictj` companion dismissal;
  `ftw4nz`, `9k20fa`, `so5d5l` feedback modal and dismissal;
  `0d6cmb`, `c5vtgl` enlarged toolbar scroll;
  `m8obz0` reset geometry; `d8d0tg` friendly recovery;
  `o7fl3d` administrator Refresh.
- Broader journey: `timvku` synthetic journal, `mwpota` gratitude,
  `rgpx5i` guided reflection, `w70dfj` billing.

## Build / verification

Final frontend build PASS (46.79 seconds), TypeScript no-emit PASS,
git diff whitespace check PASS. Installed dependencies reused.
Initial browser pass failed; broad follow-up exposed additional failures;
final targeted rerun passed the repaired cases. None were silently skipped.

Fixture cleanup verified: disposable runner stopped, `pg_ctl status` reported
no server running, and isolated port 6088 was closed. Synthetic records were
not deleted. Configured development/production services were not restarted.

## Remaining gates and limits — release NO-GO

- Private-history/dependency upstream completion and normal integration, then
  exact combined-candidate qualification, clean installation/release packaging.
- Complete keyboard-order/unobscured-focus coverage across all panels/routes;
  accessibility panel can cover the companion launcher until dismissed.
  Feedback top-layer control overlap is fixed, but its rectangle still
  intersects a behind-modal launcher's empty bottom margin by 11px; no
  click-through hit test was performed.
- Full contrast coverage including composited colors; complete enlarged layout
  coverage including crisis warning content at narrow widths.
- Feedback Confusion/Praise paths, all four guided reflection steps, all
  enlarged intermediate settings/states and final reset retry remain unrun.
- Native 400% browser zoom, physical devices, onscreen keyboards and actual
  screen-reader announcements unavailable. ARIA inspection is not speech proof.
- Read-only production compatibility/rollback handoff and separately reserved
  production session cutover/timing/forced reauthentication. No publication.

Conditional estimate remains 2–4 focused passes after upstream integration,
depending on findings; no promised elapsed completion time.
