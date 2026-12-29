# MMHB direct-source continuation — October 10, 2026

**Release status: NO-GO. Task #60 remains open.** This record covers an isolated copy of the owner-supplied source. It does not establish a production deployment, migration, customer test, payment, publication, complete application build, native-browser acceptance, or revenue.

## Candidate identity

- Handoff-reported HEAD: `1bb84758325c07db62df23712482bbb83262c62c`
- Handoff inventory: `f294723783e4ebd50a1e496d2654e77d6dfce19c776e5b5ea33aa573b57c0848`
- Uploaded ZIP SHA-256: `d90aab653cea0b8d3657147048d732ce5d68feb0ec739b8f083ba759442aeaf1`
- Repaired code/test inventory SHA-256: `8e5db388335f15fe8be8c1e5a370b4432c6f76f869945a3033b796718702b694`
- Input/candidate code files: 2,165 / 2,175. The dated evidence document is excluded from the candidate fingerprint to avoid circular hashing.

The newly uploaded `(1)` archive is byte-identical to the earlier handoff and still uses collector v2. It does not contain the previously prepared repairs or the missing build resources.

## Confirmed repairs in the cumulative candidate

1. Draft confirmation now treats JSONB-reordered objects as equivalent while preserving exact whitespace, Unicode, array order, value types, pending writes, newer edits and owner boundaries.
2. Authentication completions are fenced by session generation. Old `/me`, refresh and logout results cannot mutate a newer account. Current conclusive `/me` denial now retires live identity, refresh timers, private queries and persisted credentials together.
3. Account export uses the generation-fenced download path and suppresses download/UI effects after identity change or unmount.
4. Grief Letter, Gratitude Prompt, Daily Reflection, the second Weekly Reflection surface and Silence Mode cannot mark newer content Saved from an older response. Silence Mode cannot clear newer text after an older save and no longer claims account-saved text stays only in the browser.
5. Journal create/update preserves and confirms exact title whitespace. Community sharing has a stable owner/journal-derived identity, an explicit partial result, verified reopen and retry behavior that does not duplicate the private journal.
6. Revenue Dashboard uses the validated, deadline-bounded, generation-fenced billing reader for both datasets; malformed data is not converted into plausible zeros; Refresh covers both datasets; the inert period selector was removed.
7. Global Search and Keyboard Shortcuts now provide modal focus containment, initial focus, Escape handling, return focus and an accessible close name.
8. The sensitive-path guard is again the first registered middleware, ahead of readiness handling, and retains all allowed/blocked path behavior.

## Executed evidence

On the exact cumulative source, 89 focused application regression cases passed: draft module 12, mounted draft/DOM 8, authentication source 34, mounted provider 9, account export 3, delivered private-history responses 6, private-save completion 8, modal contracts 2, Revenue Dashboard contracts 2 and semantic JSON equality 5. The sensitive-path verifier passed 165 path/order checks. Authentication contracts, rate-limit spoof prevention, session verifier inventory, safety guardrails, Stripe source contracts and PostgreSQL TLS policy also passed.

The five private-tool stale-completion checks, modal tests and revenue tests include source-contract assertions; they are not full native-browser acceptance. The journal community helper is executable-tested, but the full partial-failure route still requires disposable PostgreSQL and the packaged server. React suites use a separate pinned harness, not application `npm ci`.

Installer safety passed 20 synthetic cases, including exact payload validation, preview-only behavior, private backups, idempotence, drift refusal, symlink/traversal rejection, guarded rollback and upgrades from the earlier reviewed patch. Collector v4 passed 76 synthetic safety/coverage cases.

## Unresolved gates

The handoff still omits `client/index.html`, `server/db/schema.canonical.sql`, the local patched `vendor/braces` source, `vitest.repair.config.mjs`, `docs/API_CONTRACT_LOCK.json`, registry/clinical JSON, three publishing packs, `content/publishing/publishingRegistry.json`, public assets and governance source. Credential-flagged scripts remain intentionally omitted. Registry and clinical verifiers fail because their inputs are absent; dependency verification cannot run without an installed dependency tree.

Therefore clean `npm ci`, full `npm test`, typecheck, frontend build, server packaging, isolated boot, real database failure/restart, administrator endpoint timeout/connection-termination, native browser cookie ordering, broader accessibility and production runtime-to-database mapping remain unverified. Operational publishing-state JSON remains excluded and must be tested locally with sanitized evidence or supplied only after separate non-sensitive review.

## Next controlled sequence

Apply the cumulative guarded package in the ordinary project Shell, run its focused checks, then run collector v4. Review the omission summary locally and upload the resulting ZIP. On that complete candidate: validate every manifest hash; perform genuine clean installation; verify dependency patches; run typecheck, frontend build, full server packaging and isolated boot; then execute the remaining browser/database/admin/accessibility matrices. Production cutover remains a separate explicit decision.
