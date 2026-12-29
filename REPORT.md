# MMHB Tailwind build repair — 2026-10-14 UTC

Status: one frontend build blocker repaired and qualified on an isolated copy. The Replit workspace has not been changed by this review. Production readiness and deployment remain unverified.

## Verified starting point

- Source ZIP: `MMHB_Source_Handoff_20261014T035119935258Z_1bb8475.zip`
- ZIP SHA-256: `d0bd6fa80c241b206487f59ecdc2315ce5a60d87bd86eb939fd5a798d609953e`
- Reported commit: `1bb84758325c07db62df23712482bbb83262c62c`
- Reported branch: `mmhb/deploy-ed35be885b6d`
- All 2,360 file sizes and SHA-256 values match the archive manifest. ZIP CRC and canonical inventory hash match.
- All 26 files from the October 10 cumulative repair package match their reviewed replacement hashes. Those repairs are already installed in the uploaded working source; reapplying them is unnecessary.
- All 2,360 original extracted source hashes remained unchanged after this review.

The packet is a selected working-source export, not a complete Git checkout. It does not independently prove remote HEAD, deployment state, or omitted file contents. Four files were omitted by the collector's credential-pattern filter, and runtime publishing JSON was deliberately excluded.

## Cause, repair, and qualification

`client/src/index.css` imports Tailwind with `source(none)` and uses Tailwind directives. The uploaded source has no PostCSS configuration. The original Vite build transformed 3,193 modules, then failed in `vite:css-post` with `SyntaxError: [lightningcss minify] Unexpected token Function("source")`, at `@media source(none)`.

The repair adds only the project-root `postcss.config.mjs`:

```js
export default {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};
```

The processor is already declared in the project dependencies. No dependency version, application feature, authentication behavior, database policy, or CSS source needs to change for this repair. This is the PostCSS integration documented by Tailwind: https://tailwindcss.com/docs/installation/using-postcss

The same frontend build then passed in 29.94 seconds. Parsed output from all 24 CSS files contains no remaining `@theme`, `@source`, `@config`, `@tailwind`, `@apply`, or `@media source(...)`. Actual declarations for flex, grid, screen-reader-only, and semantic background utilities were verified. These checks do not prove visual or accessibility acceptance in a browser.

## Dependency qualification boundary

The source lockfile has 37 tarball URLs on Replit's internal registry. The original locked install failed outside Replit with HTTP 502 for that registry. An initial local invocation also failed because npm rejected using the same /dev/null file for both user/global configuration; separate empty files corrected that setup. A direct-network attempt failed DNS before the environment proxy was retained.

For the successful qualification only, a second source copy changed those 37 `resolved` prefixes to the public npm registry. Every package version, integrity value, dependency edge, and other parsed lockfile field was preserved and compared. `npm ci --ignore-scripts --no-audit --no-fund` then installed 863 packages. Node was 24.19.0; npm was 11.9.0. No lifecycle scripts were enabled.

**The portable lockfile is not part of the repair to apply in Replit.** The installer requires the original uploaded lock hash and never writes it. A clean install in the actual Replit environment remains a separate qualification item. Optional packages for other platforms were not installed, as expected for this Linux environment.

## Actual results in this review

| Check | Result | Scope |
|---|---|---|
| Archive and source hashes | PASS, 2,360 files | Uploaded selected source |
| Previously installed repair hashes | PASS, 26/26 | Exact replacement bytes |
| Focused application regression suites | PASS, 72/72 | VM, source assertions, and local synthetic HTTP fixtures |
| Focused verifiers | PASS, 9/9 | Includes 165 sensitive-path cases, registry inputs, taxonomy structure/phrases |
| Portable locked install | PASS, 863 packages | Isolated registry-location variant; integrity retained; scripts disabled |
| Dependency patch verifier | PASS | Installed versions, patched braces, actual consumer resolution |
| Braces regression suite | PASS, 6/6 | Actual installed patched implementation |
| TypeScript `tsc --noEmit` | PASS | Actual installed dependency tree |
| Original frontend build | FAIL | Tailwind processor absent from exported configuration |
| Frontend build with added config | PASS | Only new config plus separately disclosed registry-location variant |
| Generated CSS checks | PASS | 24 CSS files; four concrete utility declarations |
| Server packaging | PASS | Server, schema, frontend, 34 runtime packages staged; server not started |
| Installer safeguards | PASS, 9 tests | Includes all competing configuration names as subcases |
| Full `npm test` | NOT RUN | Required pretest script was omitted by credential filter |
| Mounted React suites | NOT RUN | Separate jsdom harness not installed in this review |
| Packaged application boot / database / native browser | NOT RUN | Requires next isolated acceptance stage |
| Deployment / production checks / payments | NOT RUN | No production action performed |

Package/build warnings remain: deprecated tooling warnings during install, plugin timing warning, and a 5.4 MB bundled server size warning. They did not fail their completed gates and have not been treated as release acceptance.

## Safe application

`apply_repair.py` defaults to preview. `--apply` adds only the absent root PostCSS config. It checks workspace, Git root, branch, commit, and exact hashes of package.json, package-lock.json, Vite config, Tailwind config, and index CSS. It refuses competing root/client PostCSS configurations, a new client package boundary, symlinks, and a different target file. Existing identical configuration is an idempotent no-op. No clean checkout is required; unrelated edits and artifacts are preserved.

This matters because the exporter can omit ignored or differently named configuration. If the installer stops at an existing configuration, preserve it and review its contents before choosing a repair. Do not delete that configuration to force this installer through.

Writes use exclusive creation and are followed by source/config verification. On a handled post-write failure, the installer removes only its same-inode, byte-identical new file. Concurrent edits are preserved. A process crash or partial I/O failure may leave a file requiring review; this is not an operating-system transaction.

Rollback of a successful application is removal of this one new file only after checking its SHA-256 equals `4cae941be9bc3bee9a6905e47ea7a51aee216d587d34a8cc4ae48f78fd6d8159`. This restores the pre-repair absence and also restores the diagnosed build failure; it is not a production release rollback.

## Next bounded work

1. Apply the additive configuration only if all installer guards pass in Replit.
2. Qualify the Replit build without erasing its existing build outputs or installing into its active dependency tree.
3. Reconcile the omitted pretest/admin test inputs locally with safe evidence. Preserve `docs/architecture/platform-status.md`, which was modified but not included in this handoff.
4. Validate packaged boot against a disposable database, then required session/admin/persistence/browser/accessibility journeys.
5. Repair the deployment command's `npm install` and pre-build output deletion separately; prepare a verified release and rollback artifact before production cutover.

The user's deployment authorization is retained, but production cutover cannot be substantiated from this artifact. Full completion time remains unknown until the remaining acceptance results identify their actual failures.
