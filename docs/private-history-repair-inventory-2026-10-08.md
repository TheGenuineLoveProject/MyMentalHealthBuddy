# Private history and legacy recovery inventory

## Status: isolated implementation qualified; not rollout or release approval

### Final qualification, 2026-10-08 (America/Los_Angeles)

Final CSRF follow-up: **27 API/integration tests pass**. The shipped history
transport now obtains `/api/session-boundary/csrf-token` before cookie-authenticated
mutations and sends its token on private-document PUT/DELETE and existing-record
PATCH/DELETE. It rechecks the session generation after obtaining the token.
The regression exercises this exact client transport over HTTP through the
application's real CSRF middleware, token endpoint and history routers against
disposable PostgreSQL. No bearer or guest-header bypass is used; omission of
the token is explicitly rejected. Both CRUD paths and revocation pass.
TypeScript and the final build pass. This HTTP integration check is not an
additional browser-provider login test.

After integrating the main project's revocable-session work, the final disposable
API suite passes **26 tests**. Private history and existing-record management now
accept either a verified bearer session or a verified durable OIDC session family;
they never trust a client-supplied owner or fall through from an invalid bearer.
The OIDC regression covers create/read/update/delete, mismatched-session denial,
revocation, full documents over 100 KB and oversized-body rejection. The JSON
parser now admits the history API's bounded document size. The separate-process
restart/rollback test also passes with real disposable revocable-session tables.

- 24 API tests passed against disposable PostgreSQL, including full owner CRUD,
  stale-revision rejection, atomic failure/retry, pagination and preexisting rows.
- Separate exited/restarted OS processes reopened exact content and partial
  progress and rehearsed read-only rollback without deleting either store.
- 20 client protocol/integration tests passed; TypeScript and build passed.
- A real browser using two synthetic accounts verified unchanged unowned legacy
  bytes, no cross-account history, complete save/edit/reload, retained unfinished
  fields, failed-request recovery and exact retry without duplicate logical entries.
- Browser qualification exposed a stale recovered draft automatically queueing
  a conflicting PUT after an edit in the history viewer. Recovered stale drafts
  now require review instead of automatic submission. A targeted follow-up
  verified no stale PUT, successful reviewed conflict resolution, successful
  deletion at the displayed revision, and cleared selection after deletion.
- Cross-tab conflicts/independent versions and in-flight logout are qualified by
  protocol/integration tests, not an additional browser journey. The isolated
  fixture deliberately does not provide unrelated dashboard/catalog APIs; the
  browser did not qualify those advanced catalog-dependent paths. This is not
  exhaustive browser coverage of every tool or final combined-app acceptance.

No existing database was migrated and no legacy device content was imported or
deleted. Application startup does not apply the additive history SQL. Activation,
backup/rollback-window approval and deployment remain separately gated.

### Approved continuation

The owner approved the additive storage/rollback proposal for **isolated
implementation only**. The source now includes the additive migration, an
owner/revision/operation-scoped API, and conditional full-content management of
existing account records. The SQL is not in startup or `ensureSchema` and has
been applied only in disposable fixtures. Activation in any existing database
remains a separate approval gate.

The isolated API suite now passes **24 tests**. A separate OS-process fixture
also passed: the writer fully exits, a new process reopens exact text and partial
progress, repeats the original operation without creating a second mutation,
rehearses read-only rollback, and verifies synthetic preexisting data unchanged.
Commands:

```
env -i PATH="$PATH" HOME=/tmp bash scripts/security/test-password-reset-isolated.sh
env -i PATH="$PATH" HOME=/tmp bash scripts/security/test-password-reset-isolated.sh --private-history-restart
```

Frontend work and its outstanding qualification are recorded separately in
`client/PRIVATE-HISTORY-REPAIR-EVIDENCE.md`. Do not read the original inventory
below as a claim that its source findings are still all unresolved, or treat
passing protocol tests as end-to-end acceptance.

This inventory extends `application-repair-review-2026-10-08.md`. It is based on
the editable source, not existing user records. No configured database, browser
profile, production account, integration, or legacy record was inspected or
changed. No legacy import, deletion, migration, or deployment was performed.

The main journal/reflection repairs are not an application-wide isolation
boundary. Shared browser storage remains reachable from other screens.

## Surface inventory and unresolved behavior

Paths below are relative to `client/src` unless prefixed with `server/`.
This groups the source inventory by persistence behavior; it does not claim
runtime acceptance for every component.

### Account-backed journal, reflections, gratitude, and tools

- `pages/JournalPage.jsx`, `pages/Reflection.jsx`:
  confirmed server saves and retry IDs already exist. Open editor text and retry
  IDs are component state, not a durable operation ledger. Reload after an
  uncertain or partially successful save is not yet qualified.
- `server/routes/journal.mjs`, `server/routes/journals.mjs`,
  `server/routes/reflection.mjs`, `server/routes/gratitude.mjs`:
  review both journal response shapes, all owner read/edit/delete paths, and
  the differences between main reflections and tool-specific reflections.
  Gratitude creation does not yet accept a stable retry identifier and trims
  submitted response text.
- `server/routes/wellness-tools.mjs`:
  values, boundaries, movement, coherence, meaning maps, grief letters, weekly
  reflections, and challenge progress use existing account-backed tables.
  Most creates still generate a new ID for every retry. Read limits do not
  provide an exhaustive history or by-ID reopen contract for every tool.
- `pages/tools/{GriefLetter,MeaningMap,WeeklyReflection}.jsx`:
  shared browser fallback on account-save failure; success messages can be
  shown without confirmed durable account storage. Grief-letter device-only
  copy contradicts its server POST. Grief draft load/clear touches an unowned
  key. These frontend behaviors remain **unrepaired** in this pass.
- `pages/ChallengeDay.jsx`, `pages/Challenge.jsx`, `pages/ToolsPage.jsx`:
  browser challenge progress, reflection cards, and tool output require the
  same ownership boundary as server records.

### Direct text histories and draft readers

- `components/{GratitudePrompt,GratitudeJar,WeeklyReflection,CBTThoughtDiary,
  PositiveReframing,SleepTracker,ResilienceStories,SelfCompassion}.jsx`
- `pages/{GuidedJournalingPage,DailyRitualPage,InsightCardsPage,
  WisdomPracticesPage,KnowledgeSynthesisPage}.tsx`
- `pages/Dashboard.jsx`, `components/growth/GrowthTimeline.tsx`,
  `components/patterns/InsightPatternLab.tsx`,
  `pages/ProgressDashboardPage.tsx`, `lib/export/reflectionExport.ts`

Shared keys include `gratitudeEntries`, `gratitude-jar`,
`weekly_reflections`, `cbt-thought-diary`, `reframing_history`,
`sleep_history`, `resilienceStories`, `glp_reflections`,
`glp_saved_reflections`, `glp_state_history`, `glp_grief_letter_draft`,
`glp_meaning_map`, and dynamic `glp_weekly_*`.
The main reflection page's decision to hide legacy content is bypassed by
secondary readers and exports. Preview truncation must not become the source
for full reopen; selected records must be tracked by immutable IDs, not list
positions or cached objects that survive deletion.

### Saved tools, health logs, favorites, and progress widgets

`components/`:

- AchievementBadges, AchievementSystem, AffirmationCards, DailyAffirmations,
  CopingStrategies, PositiveVisualization, EmotionalIntelligenceQuiz.
- HabitTracker, SelfCareChecklist, SelfCareBingo, WellnessStreakDashboard,
  GoalProgress, WellnessScore, MorningEveningRituals, MindfulnessChallenges.
- BodyScanMeditation, MeditationTimer, MindfulWalking,
  ProgressiveMuscleRelaxation, PowerNap, MindfulnessBell, LaughterTherapy.
- AngerManagement, BoundaryBuilder, ValuesExplorer, WorryTimeScheduler,
  StressMonitor, SocialConnection, DigitalDetox, MindfulEating,
  HydrationTracker, EnergyBooster, MotivationBooster, EmotionLog.
- `beliefs/BeliefMapper.tsx`, `consciousness/SilenceMode.tsx`,
  `personalization/ToolRecommendations.jsx`, QuestPanel, ReturnLoop,
  MicroWinPrompt, ReminderScheduler, WelcomeBackBanner.

`pages/`:

- WellnessGoals, PracticeLibrary, DailyPracticePage, CourseCatalog,
  AlignmentPath, GrowthPage, CheckIn, Presence, CelebrationFlow.
- StrategyMapsPage, ResilienceMetricsPage, CollaborativeLabPage,
  GrowthAnalyticsPage, AtlasDashboard, CognitiveArchitecturePage,
  DailyWisdomOraclePage, MetaLearningPage, PhilosophicalInquiryPage,
  SystemsThinkingPage, WisdomSynthesisPage.
- `tools/BreathTool.jsx`, `tools/BreathingTool.jsx`,
  `pathways/{CalmPlan,GoalOnboarding,ValuesToActions}.jsx`.

These require classification of saved personal content versus harmless UI
preferences before edits. A setting associated with a sensitive practice can
still reveal private activity even when it contains no free text. Existing
silent write catches, array limits, date-based identifiers, and optimistic
state changes need per-surface retention and failure handling.

### Shared persistence helpers and indirect consumers

- `hooks/useProgressPersist.js`: unowned keys, optimistic success on failed
  writes, expiry-triggered deletion, and cross-tab handling that ignores key
  removal. Consumers inherit these issues.
- `content/saves/savesStore.ts`, `content/progress/progressStore.ts`:
  shared favorites, wins (including notes), and streaks; separate writes can
  partially succeed. Silent storage catches are not confirmation.
- `lib/storage/safeStorage.ts`, `lib/preferences/safePreferences.ts`:
  generic storage helpers do not establish ownership. Cosmetic preferences
  must remain separate from private history.
- `lib/{atlas,attention,autodidact,bias,creative,decision,epistemic,
  existential,inquiry,journey,logic,mastery,metacognition,mindscape,moral,
  narrative,paradox,patterns,semantic,stance,synthesis,systems,temporal,
  thought,values,weave}/`: browser-backed learning/self-reflection stores
  require the same audit; changing just page-level callers is insufficient.
- `lumi-memory/state/memoryStore.ts`, `hooks/useLumiBehavior.js`,
  `context/EmotionContext.jsx`: persisted derived personal state also belongs
  in the inventory. Do not infer active-session ownership from stored JSON.
- `utils/LocalSync.js`: loads a shared pending queue, retries automatically,
  and filters out items after repeated failure. Determine runtime reachability
  before making an activation claim. Never enable it as a repair fallback.

### Deliberate exclusions

Authentication and administrator-session revocation belong to the existing
session task. Administrator publishing drafts and operational histories belong
to administrator/governance work, not ordinary account-private recovery.
Theme, accessibility, language/reading display preferences and consent flags
are not automatically classified as private histories. Do not blanket-prefix
every storage key, monkey-patch global browser storage, or break authentication
by changing unrelated keys.

## Source repairs made in this pass

In `server/routes/wellness-tools.mjs`:

1. Boundary updates accept only the five editable content fields. They reject
   account IDs, record IDs, timestamps, unknown fields, and malformed values.
   The owner predicate remains on the UPDATE and DELETE statements.
2. Grief-letter delete is one owner-and-mode-scoped DELETE with RETURNING.
   It cannot delete another kind of owned reflection using the grief endpoint.
3. Grief-letter creation preserves exact content, including whitespace.
4. Challenge progress uses the existing `reflections.text` column rather than
   a nonexistent `content` property. Malformed stored progress returns an error
   without claiming an empty history or overwriting the record.
5. Created/not-found/error responses use the actual response helper signatures,
   rather than passing ignored status arguments.

These are source changes only. They do not fix the listed frontend fallbacks,
durable retry contracts, or legacy ownership.

## Actual verification

`env -i PATH="$PATH" HOME=/tmp bash scripts/security/test-password-reset-isolated.sh`
passed **17 tests** after the source repairs. The runner creates and destroys a
disposable PostgreSQL database and supplies synthetic credentials only.

New assertions cover:

- Owner boundary edit/delete and cross-account/guest denial.
- Rejection of ownership transfer, identifier mutation, and malformed content.
- Full grief-letter content reopened through a fresh Express application.
- Grief-letter deletion denies cross-account access and wrong reflection mode.
- Challenge progress round-trip through a fresh Express application.
- Malformed saved progress fails explicitly and the original remains intact.

The initial test run exposed the response-helper argument mismatch; the final
run passed after correcting the route calls. Existing journal/reflection and
password-recovery tests still pass.

This is **not** process-restart acceptance, browser acceptance, proof of
cross-tab safety, or proof of revoked-session rejection. The configured
application workflow was intentionally not restarted against existing services.
No screenshot of a live user's application was used as test evidence.

## Proposed storage change — approval required, not applied

Recommend an additive account-owned store for tools that currently have no
appropriate durable account record, instead of adding more shared-device
fallbacks or overloading reflection text with unrelated schemas.

Proposed tables:

- `private_history_items`: UUID ID, immutable account UUID, tool kind,
  schema version, JSON payload, integer revision, created/updated timestamps,
  optional deletion timestamp. Unique primary ID and index on
  `(user_id, tool_kind, updated_at, id)`. Validate payloads per tool; enforce
  size bounds without truncating accepted content.
- `private_history_operations`: account UUID, client operation UUID, request
  fingerprint, target UUID, operation kind, completion/progress result,
  timestamps. Unique `(user_id, operation_id)`. Keep the operation record and
  history mutation in the same transaction.

Scope of approval requested: implement this additive design in source and
exercise its migration and rollback using **disposable PostgreSQL only**.
Approval would not authorize applying SQL to configured databases, importing
legacy content, deployment, deletion, or provider calls.

Behavior contract:

- Only verified account identity selects an owner; ignore owner fields from
  clients. Recheck the active client session generation before and after I/O.
- Reads, updates, and deletes predicate on owner and tool kind. Use revision
  checks to reject conflicting edits from another tab rather than overwrite.
- Stable IDs survive retries. Reusing an operation ID with different content
  returns conflict. Exact retries return the prior committed result.
- Selection uses record IDs; full reopen fetches the complete owned record.
  Deletion invalidates selection. Pagination must not replace source records.
- Draft/progress save is separate from “completed” history. No success until
  the authoritative write is acknowledged. Offline/denied writes retain the
  editor with an explicit unsaved warning, never a pretend permanent save.
- Persist partial-operation progress so restarting the client/server does not
  duplicate the already-completed reflection or journal step.
- Cross-tab updates trigger owner-scoped revalidation. Logout clears mounted
  private state and rejects late reads/writes; it does not erase saved data.

### Legacy recovery rule

Leave original shared-device keys byte-for-byte intact. Do not enumerate or
display their contents, export them to a signed-in user, automatically upload
them, or assign them using the current token, email, timestamp, or device
possession. A current account is not proof of historical ownership.

Recovery is eligible only when independently verifiable historical ownership
exists. Before any such import, prepare a separate source-to-owner manifest,
exact-copy/hash verification, duplicate/conflict policy, explicit owner consent,
and a reviewed rollback. No ownership evidence was supplied or sought in live
data during this pass. Therefore recovery of unowned legacy contents remains
blocked; preservation is not a claim of successful recovery.

### Concrete rollback proposal

1. Record the pre-change source version and additive SQL checksum. On a
   disposable database, populate synthetic preexisting rows and capture their
   hashes/counts before applying the two-table migration.
2. Apply only CREATE TABLE/CREATE INDEX additions. No ALTER/DROP/backfill of
   existing application tables or browser data.
3. Qualify concurrent saves, exact replay, conflict handling, logout during
   I/O, cross-tab edits/deletes, reconnect, quota/DB failures, full reopen, and
   process restart with synthetic accounts.
4. Rehearse rollback by disabling only new private-history writes and serving
   an explicit unavailable state. Retain the new tables and all their rows.
   Never fall back to shared browser history or silently re-enable old
   unowned readers.
5. Preserve failed/pending operations for retry. Returning to the repaired
   version reuses operation IDs rather than repeating completed side effects.
6. Verify every preexisting fixture hash/count is unchanged and every new
   synthetic item remains recoverable after re-enabling the implementation.
7. Any future real-database rollout requires a separately approved backup/
   restore and deployment plan. This proposal does not authorize one.

## Remaining completion gates

- Resolve the additive-store approval before implementing its migration.
- Repair every reachable ordinary-user surface above, including secondary
  readers, exports, shared helpers, and optimistic fallback success.
- Add a verified-ownership legacy import only if evidence can establish an
  owner; otherwise explicitly retain the recovery block.
- Qualify durable retries, partial saves, stable selections, full reopen,
  owner CRUD, process restart, in-flight logout and cross-tab changes.
- Perform one isolated end-to-end browser pass after the complete change.

The assigned private-history task remains open. These remaining requirements
have not been relabeled as follow-up tasks or claimed complete.
