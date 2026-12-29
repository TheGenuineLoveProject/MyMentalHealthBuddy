# Bounded accessibility / crisis repair

Scope: `AccessibilityToolbar.jsx`, `mobile-utility-controls.css`, and the actual
`CrisisResources.jsx` routed at `/crisis` by `App.jsx`. No Companion, Feedback,
private editor, auth, service, task, workflow, or provider changes.

## Modal containment

Accessibility now uses an always-mounted native `dialog`, opened with
`showModal()`. The browser supplies top-layer stacking and background inertness,
including the otherwise-covered Companion launcher. Escape uses native `cancel`.
Close calls `dialog.close()` **before** explicitly focusing the accessibility
launcher; native `close` also synchronizes state and restores launcher focus.
The old document-wide outside-mousedown listener was removed.

Panel sizing overrides its prior absolute/mobile placement. The dialog scrolls
within `100dvh - 2rem`; the close header is sticky at every size. Existing 200%
font option, single-column options, wrapping and enlarged close target remain.
Companion/Feedback native-dialog implementations were not modified.

## Source contrast audit (not rendered measurements)

Method: WCAG relative sRGB luminance and `(Llighter + .05)/(Ldarker + .05)`;
alpha composition is channelwise `alpha * foreground + (1-alpha) * backdrop`.
Normal text requires 4.5:1; large text and essential control graphics require
3:1. Do not classify all headings as large: the danger heading uses the
20px/600 `text-heading-md` source typography, not 24px or 18.67px/700.

Resolved default source tokens: final `index.css` root bridge supplies paper
`#faf9f7`, ink `#3a3a3a`, sage-deep `#2f5d5d`, gold `#d4af37`.
`brand-tokens.css` still supplies teal-400 `#1c6e6c`, teal-50 `#dff1ee`,
gold-dark `#c9701f`, rose-dark `#e11d48`, and sage-10
`rgba(30,200,144,.10)` (the root sage override does NOT recompute this alpha).
`hxos-vnext-crisis` overrides rose alphas to `rgba(196,120,122,alpha)`,
but does not override sage, paper, or rose-dark.

| Surface / source pair | Before | After |
| --- | --- | --- |
| Danger heading `#e11d48` on rose-15 over paper: composite RGB `(241.9,229.65,228.25)` | 3.842:1, fails normal | `#a32e2e` on opaque `#f2e6e4`: 5.762:1 |
| Warning icon: rose-20 over that rose-15 composite, RGB `(232.72,207.72,207)` | 3.210:1 (passes graphics, little margin) | `#a32e2e` on opaque `#e9d2d2`: 4.892:1 |
| Warning body `#3a3a3a` | backdrop-dependent | on `#f2e6e4`: 9.324:1 |
| Priority hotline text `#2f5d5d` on sage-10 over paper `(228,244.1,236.7)` / teal-50 | 6.493 / 6.312:1 | unchanged |
| Call text `#faf9f7` on teal-400 / sage-deep gradient | 5.708 / 7.016:1 | unchanged |
| Text-support label `#2f5d5d` on gold / gold-dark gradient | 3.511 / **2.046:1**, weakest audited normal-text endpoint | opaque gradient `#f3e6b2` / `#e7cb6a`, fixed `#2f5d5d` text: 5.896 / **4.622:1** |
| Website control boundary sage-20 over paper | 1.167:1, insufficient if boundary is essential | `#627c71` against paper / teal-50: 4.301 / 3.869:1 |
| Website label `#2f5d5d` on paper | 7.016:1 | unchanged |

The website label itself already identifies the link; the boundary repair
removes ambiguity about essential-boundary evaluation rather than asserting
that every card border must meet 3:1.

Limitations: these are authored source-pair calculations, not browser pixel
samples. Alpha hotline/warning pre-repair values assume the paper backdrop;
over white the old warning heading is 4.021:1 (still below normal-text 4.5).
Wellness-shell fixed radial overlays, ancestor backgrounds, active modes,
high-contrast overrides, hover opacity, gradient coordinates, and font raster
edges can change rendered composites. New warning surfaces and text-support
gradient endpoints are opaque to remove those specific uncertainties. Gradient
endpoint bounds apply to default sRGB interpolation; the actual glyph positions
may not reach either endpoint. Maintester must measure rendered text/background,
hover and control pairs and test native modal keyboard containment / 200% text.
No workflow, tester, build or rendered screenshot was run in this delegated pass.
