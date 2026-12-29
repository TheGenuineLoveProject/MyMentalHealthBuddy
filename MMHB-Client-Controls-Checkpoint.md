# MMHB — additional client build control review

## Owner-reported result

The latest pasted recovery receipt reports `ADDITIONAL_CLIENT_BUILD_CONTROL_REQUIRES_REVIEW` at `CONTROLLER_PREFLIGHT`, with both helper-invocation flags false and deployment false. The three-path exclusion adapter, delivery checksum/payload check, and original Git guard completed before this stop. No current recovery installation, patch tests, or compiler run is established.

The controller checks source_inventory, watched metadata, then nine additional client configuration paths. Consequently this receipt indicates that the preceding source-selection call returned on this attempt. It is not application acceptance or proof of a successful build.

## Exact meaning and boundary

At least one entry among the following triggered os.path.lexists under client: package.json, tsconfig.json, vite.config.js, vite.config.ts, postcss.config.mjs, postcss.config.cjs, .postcssrc, .postcssrc.json, .postcssrc.js.

The check is based on path presence. A file, directory, or symbolic link (including a dangling link) can satisfy it. The result does not reveal the triggering path, demonstrate a duplicate/error, establish active config selection, or authorize deleting a config. It is a limitation of the helper's currently reviewed input set.

The existing client/postcss.config.js is not one of those nine rejected names. Preserve it and the three excluded working node_modules directories. Neither recovery implementation nor live source was changed in this diagnostic preparation.

## Prepared action

Paste the content of MMHB-check-client-controls.sh into the existing workspace Shell. No upload, install, or execution of the old recovery is needed.

The diagnostic inspects all nine candidates in one pass, reads only bounded regular files for hashes and narrowly allowlisted JSON summaries, compares each with its same-named root counterpart, and repeats the snapshot for stability. It does not recursively traverse the project, read environment files, follow file symlinks, print raw config contents, execute JavaScript/TypeScript/config modules, or invoke Node/npm/Git/build/deploy/database operations.

Its static JSON summaries disclose known field presence, field/script/dependency counts, module type restricted to module/commonjs, known lifecycle key presence, an exact root-tsconfig-extends comparison, and selected boolean compiler flags. Arbitrary values, commands, dependency specifications, URLs, and unrecognized field names are not printed. Non-strict JSON and non-object JSON are not classified as invalid Vite/PostCSS/TypeScript configuration.

A complete successful capture returns READ_ONLY_CLIENT_CONTROLS_CAPTURED, which is an inspection result only. Unsafe types or oversized files return READ_ONLY_CLIENT_CONTROLS_REQUIRE_PATH_REVIEW. Permission failures, changed checked contents, unavailable paths or timeout return STOPPED. No outcome starts recovery or changes the NO_GO release decision.

## Local verification

Bash syntax and Python compilation passed. 23 local fixture tests passed with zero failures, errors, or skips. Tests cover the exact original nine-name list, present/absent files, root equality/difference, symlinks, special files, size limits, no JavaScript execution, privacy-safe summaries, non-strict and duplicate-key JSON handling, changed snapshot rejection, fixed-scope reads, permission failures, wrong-workspace stops and fixture preservation.

The actual source handoff ZIP was inspected without extraction over an application. None of these nine client configuration paths appears in that incomplete archive; this does not establish current Replit absence or absence from Git. The owner’s receipt remains the live evidence that the guard found at least one entry.

No target-side diagnostic, actual application test, install, compiler, or deployment was performed by this preparation. Historical helper-test counts were not rerun or added to this cycle.

## Next decision

Return only RESULT. Use the actual path and metadata to decide whether the candidate needs a reviewed additional input, a correctly preserved configuration dependency, or a separate ownership decision. Byte equality with a root file is not proof that the client file is redundant: file location can affect interpretation. Do not remove controls or bypass the guard to make progress.
