# Scoped utility/auth accessibility repairs

No redesign, provider/dependency/workflow/backend/storage changes. Private editor
components, including GratitudePrompt, were not edited.

## Mounted-utility audit

App mounts FeedbackWidget, AICompanion, AccessibilityToolbar, ConsentBanner and
GratitudePrompt after main content. The first three are the persistent helper
launchers; all three were inspected. Consent settings is an additional utility
launcher and was inspected/repaired. GratitudePrompt's private reflection/save
UI is owned by the private-history task and deliberately excluded. The discovery
rail was inspected: its destinations are ordinary named links, not modal launchers.

## Repairs

- AccessibilityToolbar: explicit 200% setting, pressed-state announcements,
  launcher/dialog association, local Escape handling rather than closing a
  background panel from another dialog.
- utilityTextScale: captures the authored computed font AND line-height per HTML
  element with scaling suspended, then applies the selected multiplier. Fixed px
  text, inline font sizes and form-control text enlarge, not merely rem text.
  Root font size is not changed. New DOM content, resized viewports and loaded
  fonts are remeasured. Measurement attributes/CSS variables do not persist data.
- AICompanion: native modal dialog supplies background inertness, keyboard focus
  containment and Escape; close immediately returns focus. Incoming messages no
  longer steal focus. Message field has a name; voice has pressed state; message
  log is named, announced and keyboard-scrollable. Enter respects composition
  and pending response state. Existing gratitude-on-close becomes a transient
  nonblocking status, not an inaccessible full-screen overlay.
- FeedbackWidget: retained launcher, focus on opening/step changes, ordinary
  Close/Escape returns focus; existing separate seven-day suppression action
  remains available and transfers focus before its launcher disappears. Message,
  email and sending controls have names. Success stays available until dismissed
  instead of closing after two seconds. Submission/storage payloads unchanged.
- ConsentBanner: settings transitions retain meaningful keyboard focus,
  Escape returns to the summary, save transfers focus before removing focused
  content, tall banners scroll and enlarged buttons wrap. Consent logic unchanged.
- Persistent helpers: removed focus-triggered hiding of companion/feedback
  launchers on small screens; preserved hiding while consent is present.
- Scoped CSS: darker sage launcher/control colors, identifying input borders,
  high-contrast focus outlines, readable helper secondary text, wrapping and
  bounded scrolling instead of fixed-width/height clipping. Dialog foreground
  and message/input backgrounds are paired explicitly, including dark mode.
- Login: validation returns focus to the first invalid field; MFA validation
  returns focus to its field. Scoped text/control contrast and button wrapping.
- ForgotPassword/ResetPassword: added scope markers and shared utility CSS for
  input borders, focus, button wrapping and compact narrow/enlarged form padding.
- RecoveryPage: removed button nested inside a crisis link, made card links
  block-level without changing inline prose links, added focused reflow styles.

## Modified/added files (all under client/src)

components/AICompanion.jsx; components/AccessibilityToolbar.jsx;
components/FeedbackWidget.jsx; components/ConsentBanner.jsx;
components/utilityTextScale.js (new);
pages/Login.jsx; pages/ForgotPassword.jsx; pages/ResetPassword.jsx;
pages/RecoveryPage.jsx;
styles/accessibility.css; styles/mobile-utility-controls.css;
styles/persistent-helpers.css; accessibility-repair-notes.md (new).

## Verification and exact limitations

Static JSX parsing and diff whitespace checks only. No servers, workflows,
testers, browser fixtures, SQL or external APIs launched. The parent owns final
isolated browser qualification. No claim of complete WCAG conformance is made.

The 200% mechanism operates on HTML elements in the current document; it does
not enlarge raster images, canvas-rendered text, SVG text, pseudo-element-only
text, cross-origin frames or shadow roots. Inline `font-size: ... !important`
would outrank the stylesheet multiplier. Authored styles changed solely through
class/style attributes without DOM insertion, viewport resize or font-load
events are not automatically remeasured. Scoped forms/helpers were repaired for
wrapping and scrolling; arbitrary fixed-height layouts on other routes and the
excluded private editors still need the parent's 200%/320 CSS-pixel checks.
Dark-mode and all contrast pairs across unrelated routes were not audited.
Browser zoom, short landscape viewports, virtual keyboards, speech playback,
screen-reader announcements, async feedback/AI failures and concurrent utility
opening require browser testing. Native dialog support is required.

## Targeted follow-up from parent's finalbuild browser findings

- Feedback is now a native modal top-layer dialog. It calls `close()` before
  restoring launcher/fallback focus, handles native cancel and scoped capture
  Escape, and isolates fields/category controls from background helper launchers.
  No blanket document Escape handler was added.
- At 200%, accessibility settings use the available viewport width, a single
  font-option column, wrapping settings rows and a sticky closing header.
  Word-breaking overrides were removed from these controls.
- Reset recovery card is explicitly scoped, uses compact padding at 200%,
  shrinkable/border-box form fields and normal word wrapping. Brand text has
  deliberate word-boundary opportunities rather than arbitrary fragments.
  Existing oversized decorative orbs are clipped in their own noninteractive
  absolute layer, so the right-offset orb cannot expand the form's scroll width.
- ForgotPassword failure presentation no longer exposes transport status/JSON.
  503 gives a friendly temporarily-unavailable message with the existing submit
  retry; email state, mutation behavior and truthful success copy are unchanged.
- Health refresh buttons are nonshrinking single-word controls; only their
  immediate header/action rows wrap. This is CSS-only, with no health logic edits.
- Existing parent's companion `dialog.close()`-before-focus fix was inspected
  and preserved. Previously tested contrast colors remain unchanged.

Follow-up modified only FeedbackWidget.jsx, ForgotPassword.jsx,
ResetPassword.jsx, mobile-utility-controls.css and this note. No browser
testing/services were started; parent owns rebuilt-fixture affected checks.
