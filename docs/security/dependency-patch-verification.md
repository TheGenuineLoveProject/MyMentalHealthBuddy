# Dependency patch verification

Scope: the root MyMentalHealthBuddy application, its npm/pnpm lockfiles, and the
separately managed Reflective Reset private preview's manifest and npm lockfile.
Archived candidate snapshots and historical repair-kit fixtures are unchanged.
Latest verification: 2026-11-06.

## Remediation

| Package | Resolved version / treatment | Assigned advisories covered |
| --- | --- | --- |
| proxy-addr | 2.0.8 | GHSA-jqcg-44mw-7w3h |
| source-map-js | 1.2.2 | GHSA-68fv-2mgg-jv7q |
| brace-expansion | 5.0.12 | GHSA-6j4f-fj2g-mc7p, GHSA-qhr7-859c-m2p7, GHSA-q2hr-2g5m-vwhr |
| @grpc/grpc-js | 1.14.6 | GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4 |
| compression | 1.8.2 | GHSA-vc2v-76pw-4v95 |
| braces | Local bounded-nesting fork of 3.0.3 | GHSA-vfj7-8cjw-p6xm |
| sharp | 0.35.5 | GHSA-wq5f-xc86-pv6w |
| ip-address | 10.7.6 | GHSA-2vr4-cq9g-pvrc, GHSA-h3mg-xc3c-68pw, GHSA-j6r3-76f7-8jcv, GHSA-rpw4-54j3-4h4q, GHSA-rxp7-6hxx-x8q5 |
| dompurify | 3.4.17 | GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr, GHSA-6688-9rhm-gjv2, GHSA-c6gr-qvv4-5v3f, GHSA-p98j-92pf-mc4p |
| postcss-selector-parser | 7.1.6 | GHSA-rj75-hqrm-r3gf |
| body-parser / Express | 1.20.9 / 4.22.3 | GHSA-27r3-jxmh-p828 |
| systeminformation | 5.33.19 | GHSA-3f7j-7jwc-fxfj, GHSA-7648-jmwf-vw7j, GHSA-4vjg-vx72-qq4g |
| Vite | 8.3.6 in app; maintained 7.3.7 in private preview | GHSA-587h-7wmj-h5pm, GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-rq7h-c2jc-7f22, GHSA-9jrq-w75r-8gcw |
| Vitest / @vitest/mocker / coverage-v8 | 4.1.12 | GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp |
| Zod | 4.6.7 in both active locks; preview resolver upgraded to 5.9.1 | GHSA-mrhx-c7xc-m3w5 |
| qs | 6.17.1 | GHSA-6pq8-jhm2-2vcw |
| minimatch | 11.0.5 | GHSA-g3hv-75wg-m249 |

The direct dependencies use upstream patched releases. Transitive overrides
ensure older parent requirements cannot resolve vulnerable versions, including
typography's selector-parser 6.x constraint (the fix is only available in 7.x).
The existing brace-expansion 5.0.12 lock resolution was retained.
The npm and pnpm override policies now agree, including existing UUID, esbuild,
protobuf, and Google transport fixes. The installed app and its npm lock agree
for all required version floors. The preview lock was regenerated without
reinstalling its unused Zod/resolver packages in the existing local installation;
the updated packages take effect on its next install. Neither library is imported
by the preview source, so its build does not exercise a Zod/resolver integration.

`braces` has no fixed upstream release. The MIT-licensed source is maintained
locally under `vendor/braces`, identified as `@mmhb/braces`, with parsing-depth
and public AST validation guards. This is an explicit local patch, not a claim
that the upstream 3.0.3 package is safe. Extremely deep patterns now raise a
controlled SyntaxError rather than exhausting the stack. See its README/license.

## Verification performed

- `npm run verify:dependency-patches`: 18 required app floors, installed/lock
  agreement, preview/alternate lock checks, override parity, local-link validity,
  patched consumer resolution, and all 10 regression tests passed. New tests
  exercise valid JSON/gzip, malicious trailing compressed bytes without process
  failure, application Zod schemas, and minimatch resolution from nodemon.
- This dependency verification also runs after `npm ci` in pull-request CI.
- `npm audit --json`, `pnpm audit --json`, and
  `npm --prefix artifacts/mockup-sandbox audit --json`: **zero findings**.
- The production dependency audit gate passed.
- `npm test` (including typecheck and existing auth/safety/billing/HealthKit
  contracts), `npm run build`, and
  `node scripts/build-server.mjs`: passed.
- Private preview build passed with its existing Vite 7 installation.
- Focused ESLint on the dependency verifier and new regression tests passed.
- Application workflow restarted successfully; public homepage rendered.
  The logged-out user endpoint returned its expected 401.
- The foundation portion of `npm test` probed the existing development server;
  that is only health smoke evidence, not disposable-database qualification.
  Signed-in UI was not verified.

## Full-workspace scan attribution

The workspace scanner initially reported 1,710 findings. Its final result reports
1,674: 101 critical, 521 high, 865 moderate, and 187 low. **None refer to an active
application lockfile.** Remaining paths are 56 historical lockfiles under
`.git/mmhb-review-evidence/` (1,656 findings), plus
`MMHB-Tailwind-Build-Repair-20261014/fixtures/package-lock.json` (18 findings).
The fixture preserves exact before-state hashes used by the old repair installer;
upgrading it would invalidate that historical evidence.

The full scanner returned its findings successfully, but retaining that response
exceeded the reporting notebook's memory limit even when only a summary was
printed. Scoped npm/pnpm audits completed normally. This work does **not** claim
to resolve all 1,710 historical records or produce a clean whole-workspace scan.
No history was deleted, no scanner exclusions were added, and no findings were
suppressed. Retiring historical evidence requires a separately approved decision.
Generated logs/audit JSON are in ignored `generated-artifacts/dependency-remediation/`.
No production deployment, credential changes, or migration edits were performed.
