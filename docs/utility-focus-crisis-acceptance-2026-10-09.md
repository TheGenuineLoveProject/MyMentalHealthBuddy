# Bounded utility-focus / crisis-contrast acceptance

## Candidate

Before: clean HEAD `b1b9590e613d75988073c0e638a33667caa53886`.
After: same HEAD, uncommitted changes in AccessibilityToolbar, AICompanion,
FeedbackWidget, CrisisResources, mobile-utility-controls.css and new
utilityDialogFocus.js. Source calculation notes are in
client/src/styles/scoped-ui-repair-notes.md.

Fingerprint: `3d97a153c9b4dc85ea2b857e7020b40571e3b72a3467b89e7af827e038f500ff`.
Algorithm: SHA-256 of HEAD plus NUL, then sorted modified/untracked source
path plus NUL, bytes plus NUL; exclude docs/, .agents/, .local/ and Markdown.
Tested frontend entry: `/assets/index-FSQr-lEq.js`.

Existing committed evidence, development activation and configured persistent
revocations were preserved. No auth, private-editor, provider or schema changes.

## Coordination

Fresh task records: #51 and #58 remain IN_PROGRESS, last updated respectively
2026-10-08 21:09:21.754Z and 21:45:09.286Z. Neither record provides a new
completion, merge-ready result, worker output or pending question. #60 remains
PENDING, blockedBy PARENT. Active status is not execution evidence.

Worker execution panels are not exposed by the available task-record response.
No exact technical, approval or lock blocker can be established for either
owner. Required interface action: inspect the latest execution output/pending
input in each existing task's execution panel, resume/answer there if indicated,
or review and merge its existing result if available. No replacement tasks,
duplicate implementations or forced merges were created. This pass does not
change their ownership or #60's dependency boundary.

## Repairs and retained failures

1. Earlier confirmed defect: nonmodal accessibility panel covered the Companion
   launcher while leaving underlying controls in keyboard navigation. Replaced
   with native modal containment/background inertness and explicit native
   close-before-launcher-focus. Existing enlarged scroll/sticky header retained.
2. Initial executed rerun FAILED: native modality alone still let real Tab leave
   all three dialogs for BODY. Covered Companion launcher itself was not reached.
   Added shared capture-phase boundary wrapping for Tab/Shift+Tab, excluding
   disabled, hidden, inert, negative-tabindex and non-rendered controls. Escape,
   close and initiating-launcher restoration preserved.
3. Source-confirmed low-contrast crisis warning heading and text-support
   gradient corrected. Opaque warning surfaces remove alpha-backdrop ambiguity;
   revised gold gradient preserves visual language. Website boundaries
   strengthened. Optional educational language and public access unchanged.

The first fixture was interrupted by a workspace restart. Its /tmp data and
logs were lost; later connection refusal was an environment interruption, not
passing recovery evidence. A fresh disposable full-server fixture was created,
without repeating session suites or development activation.

## Environment / actual browser method

Chrome 140.0.0.0 Linux; fresh contexts, service workers blocked, cache disabled.
Only isolated `/crisis` on port 6088; disposable PostgreSQL and controlled
network/provider substitutes. Fresh fixture `/tmp/mmhb-full-FXvWmj`.
No account/customer data, email, feedback/AI message, hotline call, external
site activation, audio playback or financial operation was used.

Keyboard checks used actual browser-automated Tab/Shift+Tab/Escape key presses,
not only programmatic focus or element counts. Observed focus, settled
scrolling, bounding rectangles and hit tests were recorded. This is browser
automation, not a physical keyboard or assistive-technology test.

## Final keyboard / enlargement evidence

| Viewport | Expected / observed |
|---|---|
| 1280×900 | All three dialogs wrap forward/reverse without BODY or background focus. Accessibility High Contrast through Close; Feedback categories through Hide 7 days/Close; Companion Voice, Close, Crisis Support, log, input; disabled Send skipped. Escape and explicit Close restore each initiating launcher. |
| 375×812 | All three dialogs wrap forward/reverse. Real full-page Tab reaches all three visible, hit-testable 48×48 launchers; no closed child stops. Escape restores focus. At 200%, sampled text 14→28px; Tab reaches Reset with Close visible; Reset restores 14px. |
| 320×800 | Same modal forward/reverse containment, disabled-control skipping and Escape restoration. Adjacent launchers reached visibly by Tab/Shift+Tab once native focus scrolling settles. At 200%, 14→28px, Reset reachable, Close visible, reset to Medium/14px. |

No underlying launcher received focus while another utility was modal. Panel
switching was tested by dismissing the active modal and opening the next.
Mobile explicit-Close behavior was not separately repeated for every panel;
all-panel explicit Close was observed at desktop, with mobile Escape observed.

A one-off desktop Companion crisis-link center hit miss was investigated rather
than ignored. Its union rectangle spanned two wrapped lines; the center was in
the inter-line gap. Actual Tab focus plus both painted-fragment center hit tests
confirmed the link itself, no overlay, and visible focus on both fragments.

## Crisis contrast

Criteria: W3C WCAG 2.2 Understanding Contrast Minimum and Non-text Contrast:
https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html

Normal text >=4.5:1; large text and required control/focus indicators >=3:1.
The danger heading is 20px/600 and was evaluated as normal text, not assumed
large simply because it is a heading. No exemption was used to excuse failures.

Fresh default-mode desktop rendered-style measurements:

| Surface | Foreground / visible background | Ratio |
|---|---|---:|
| Danger heading | #a32e2e / opaque #f2e6e4 | 5.762:1 |
| Warning body | #3a3a3a / #f2e6e4 | 9.324:1 |
| Warning icon | #a32e2e / #e9d2d2 | 4.892:1 |
| Call 988 text | #faf9f7 / rendered #1c6e6c→#2f5d5d | 6.282:1 minimum sampled |
| Text-support labels | #2f5d5d / #f3e6b2→#e7cb6a | 4.840:1 weakest sampled, Text START to 678-678; others 4.847–4.902 |
| Website label | #2f5d5d / #faf9f7 | 7.016:1 |
| Website boundary | #627c71 / fill #faf9f7; / local card RGB(224,242,237) | 4.301 / 3.896:1 |
| Website keyboard outline | #173f3c / local card composite | 9.975:1 |
| Call keyboard outline | RGB(23,63,60) / adjacent card composites, four sides | 10.023:1 weakest |

Method: live CSS, actual text-node Range rectangles, 5×5 background sample grid,
gradient interpolation and alpha compositing through card/section/body/shell
layers; not screenshot raster-pixel sampling or antialiased glyph-edge analysis.
Report sampled minima as sampled, not exhaustive per-pixel minima. The opaque
gold gradient's source endpoint lower bound is 4.622:1; its full monotonic
background range stays above the normal-text threshold.

Website :hover was observed after settling; opacity stayed 1, colors/border
unchanged. Call :hover also stayed opacity 1. Therefore contrast passed in the
observed hover states; authored opacity utilities did not visibly alter them.
Text-support rows are non-focusable labels, so link hover/focus does not apply.
Website/Call actual keyboard focus exposed 3px dark outline, 2px offset and sage
shadow. Boundary thresholds were evaluated conservatively even where visible
text already identifies the control.

These ratios are scoped to measured desktop default/hover/focus states; mobile,
high-contrast mode and every other route/state are not claimed exhaustively.

## Evidence and verification

- Final build PASS (35.95 seconds), TypeScript no-emit PASS, diff whitespace PASS.
  Existing installed dependencies reused; not a clean-install qualification.
- First browser failure retained above; affected fresh-fixture rerun PASS.
- Initial screenshots: ex0lau, 0ytgvq, kld24x, flkk0h, x77bsm; interruption 55v7xw.
- Final screenshots: p5a9yl crisis surfaces; e061ix Website focus;
  p64v4o 320px Feedback; w9odcq 320px Companion input;
  59dxlw desktop Companion wrapped-link focus; gtj433 Call focus.
- Prior session/admin/recovery suites and unrelated private histories were not
  rerun or relabeled as current-candidate passes.
- Cleanup verified after stopping the disposable runner: PostgreSQL reported
  no server running and port 6088 was closed. The configured workflows remained
  stopped following the workspace restart; they were not used for acceptance.

## Boundaries / remaining gates

This bounded focus/contrast pass passed its executed cases, not whole-app WCAG
conformance or final release acceptance. Native browser 400% zoom, physical
devices/onscreen keyboards, actual screen-reader announcements and broader
untested route/state coverage remain UNRUN.

Release NO-GO: upstream #51/#58 results/integration; clean installation and
release packaging; final combined-candidate acceptance; read-only production
compatibility/rollback review; separately reserved production-session cutover,
maintenance timing and forced reauthentication decision.

Estimate remains conditional: 2–4 focused passes after upstream integration,
subject to findings, not a promised elapsed completion time. No additional
tasks proposed because remaining work is already owned by existing tasks.
