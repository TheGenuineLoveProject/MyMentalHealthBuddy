# Private-history frontend repair evidence

## Current status

Final transport follow-up: cookie-only history mutations obtain and send the
real session-boundary CSRF token without weakening middleware. The same shipped
transport passes both history CRUD paths over HTTP against the isolated fixture,
without bearer/guest bypass. Final API/integration count is 27 passed; TypeScript
and build pass. Provider-login browser coverage is not claimed by that test.

Post-merge backend qualification: 26 isolated API tests and the separate-process
restart test pass using revocable sessions, including server-verified OIDC CRUD
and a complete document over 100 KB. TypeScript passes against the merged source.

Parent qualification completed after this source report: 24 disposable-DB API
tests and separate-process restart/rollback passed; final 20 client tests,
TypeScript and build passed. The isolated browser verified two-account separation,
legacy noninterference, full gratitude save/edit/reopen, unfinished draft recovery,
and exact retry after a failed request. It exposed a stale-draft automatic PUT
blocking deletion. The recovery hook now requires review when its baseline is
older than the account revision; a targeted browser follow-up confirmed no stale
PUT, successful delete and selection clearing. Cross-tab and in-flight logout
remain protocol-tested rather than browser-tested. Catalog-dependent advanced
pages were outside the isolated fixture's API coverage. See the final section in
`docs/private-history-repair-inventory-2026-10-08.md` for limits. No rollout applied.

Source integration is ready for the parent's isolated combined-app qualification.
This document supersedes the earlier incomplete source findings, including the
outdated claim that twelve advanced helpers and Lumi memory were untouched.
No production release, configured account, live database, deployment, service
restart or browser acceptance is claimed here. There is no unavoidable frontend
implementation blocker. The parent owns the sole final browser pass and any
deployment/SQL activation decision.

The existing visual language was preserved. This is a persistence, ownership,
interaction and recovery repair, not a redesign.

## Implemented ownership and save boundary

- Verified account identity and session generation gate private reads/writes.
  Owner switches dispose cached documents, pending-operation views and registered
  working fields; late results cannot populate the next account.
- `privateHistoryClient` consumes all account-document pagination, retains exact
  operation UUIDs, validates acknowledged owner/ID/payload/revision/deletion
  state, and preserves conflicting or uncertain operations separately.
- `accountDocument` explicitly maps each source's named private resource to an
  account document. It does not implement or patch browser Storage. Its reads
  return clones, so library mutation cannot manufacture confirmed data.
  Source revision provenance and captured read baselines reject stale saves;
  revision metadata is removed from completed source payloads, not silently
  advanced to another tab's revision.
- Helpers await account acknowledgements. UI event boundaries report rejected
  actions. Timer completion flags, achievement unlocks and saved-state indicators
  touched by this continuation advance after acknowledgement, not before it.
  Guest practice is described as this-visit state, not saved history.
- Whole-resource and field drafts retain complete text immediately on editing.
  Normal tool mount restores owner-bound working fields and selections.
  Field setters remain referentially stable and support functional updates.
  Record/route key changes reset draft identity instead of writing one route's
  fields into another route's resource.
- Editor bytes use an owner/kind/tab-writer namespace. Duplicated tabs obtain
  independent writers; reload retains the original writer. Competing versions
  are preserved, not last-writer-wins overwritten. Account history exposes full
  owned working versions, including unreadable original bytes, and an explicit
  selection action. Selecting a draft does not claim account confirmation.
- Retained entry-attempt ledgers and durable form identities correlate uncertain
  saves and global exact retries. Repeated submissions upsert/deduplicate the
  same logical ID. New input entered during an earlier acknowledgement is not
  cleared by the affected ordinary forms or journal/reflection save handlers.
- The twelve advanced tools have a full confirmed-entry browser in their usual
  tool, with explicit full-field reopening and acknowledged deletion. Atlas
  restores its tradition/question/response; inquiry restores its phase and
  logical ID; meta-cognition restores the correct mode, responses and logical ID.
  Deleting a different entry does not clear the current selection.
- Advanced active-entry edits become durable working fields before the awaited
  source save. They remain visible and recoverable on failure. Working fields
  are expressly distinguished from completed entries.
- Account history exports all fetched confirmed documents and separately named
  pending operations/working versions. It does not label a limited recent view
  or the named saved-reflections export as an exhaustive account export.
- Background reminder scheduling now reads only the verified owner's document.
  It claims recurrence through a revision-checked write before notification and
  rechecks session activity. It no longer reads/writes the shared reminder key
  or accepts unowned reminder-channel data.

## Source coverage

The following source families now use account-only persistence and/or durable
owner-bound editing. Existing authenticated server resource clients were
preserved; failed requests no longer manufacture private browser-storage success.

- Journal, reflections, gratitude, guided journaling, daily rituals, insight
  cards, wisdom practices, knowledge synthesis, silence and saved-reflection
  readers/exports; ordinary CBT diary, sleep, reframing, resilience stories,
  self-compassion, weekly reflection and gratitude widgets.
- Beliefs, bias awareness, attention ecology, creative problem solving,
  existential inquiry, epistemic calibration, mental models, skill/deep-work
  mastery, moral reasoning, narrative identity, mindscape, values, temporal
  reflection, philosophical stance, thought experiments, insight patterns and
  meta-cognition dashboard.
- **All twelve advanced helper/component pairs:** philosophical atlas,
  autodidact forge, decision architecture, dialectical inquiry, journey composer,
  logic lattice, meta-cognition studio, paradox cartographer, semantic mapping,
  synthesis collider, systems resonance and knowledge weave.
- Ordinary private tracking, preferences and practice state: goals/progress,
  streaks, wellness scores, achievements/badges, bingo/challenges, values and
  boundaries, stress, connection, hydration, digital detox, motivation/energy,
  eating, emotions/quiz, visualization, body scan, meditation, walking, muscle
  relaxation, nap, mindfulness bell, laughter, anger, rituals, coping, quests,
  modules, liked quotes and reminder settings.
- Alignment, wellness goals, practice/course libraries, daily practice,
  CheckIn/Presence/first-checkin state, CelebrationFlow, onboarding, affirmation
  likes, goal onboarding, calm plan, values-to-actions, breath tools, challenge
  progress/cards and the meaning-map/grief-letter/weekly-reflection tools.
- Advanced pages: atlas dashboard, strategy maps, resilience metrics,
  collaborative lab, cognitive architecture, daily wisdom oracle, meta learning,
  philosophical inquiry, systems thinking, wisdom synthesis and growth analytics.
- Private email digest, safety, AI personality, notification settings and general
  notification working preference. Failed settings API calls report an
  unconfirmed update, not “saved locally.”
- **Parent-owned Lumi integration is present and preserved:** asynchronous
  account memory persistence, AccountMemoryBridge owner binding/reset and
  useLumiBehavior account stats/confirmed milestones. This worker did not
  overwrite that provider integration or memory store. LumiV6's separate
  last-emotion recognition fields no longer read legacy shared session emotions;
  its animation/audio/theme suppression preferences remain cosmetic.

## Remaining browser-storage inventory classification

The current textual `localStorage|sessionStorage` search has **87 paths**,
including comments, owner-scoped infrastructure and approved exclusions. This
is not a count of 87 unrepaired histories. The older approximately 152/157-path
inventory is covered by the migrated families above and these explicit residual
classifications. Paths below are relative to `client/src`.

| Classification | Current paths / named keys |
| --- | --- |
| Owner-bound storage/delegated account persistence | `context/PrivateHistoryContext`, `hooks/useAccountDraft`, `hooks/useEntryIdentity`, `hooks/useLumiBehavior`, `lib/ownerDraft`, `lib/retainedEntry`, `lib/firstCheckinFlag`, `lumi-memory/state/memoryStore`, `components/lumi/LumiCompanion`, `pages/PrivateHistoryPage`, `pages/{CheckIn,CelebrationFlow,Presence}`, `pages/tools/BreathingTool`. New pending/editor/entry-attempt keys contain verified owner identity; old private practice keys are not read or assigned to an account. |
| Auth and cosmetic visit suppression | `api/fetchWithAuth`, `context/AuthContext`, `lib/{aiChat,api,browserSession,queryClient}`, `pages/{GrowthPage,Login,Start}`, `components/{MicroWinPrompt,ReturnLoop,WelcomeBackBanner}`. Auth tokens/session identity remain auth-layer concerns. Returning-user private counts were converted; remaining session dismissal keys are presentation-only. |
| Appearance/audio/accessibility/animation | `components/{AccessibilityToolbar,ContentLevelToggle,ModeToggle,VoiceSettings}`, `components/layout/Header`, `components/ui/{CalmModeToggle,theme-provider}`, `components/lumi/LumiV6`, `content/readingLevels`, `context/ReadingLevelContext`, `hooks/{useLumiAudio,useLumiTheme}`, `lib/{lumiAudio,mode}`, `pages/{LumiV6Preview,Settings,WellnessDashboard}`. Mode, reading level, voice enablement, theme, background style and entrance/pop suppression do not contain personal histories. LumiV6 private emotion fields are separately owner-bound. |
| Consent/age/site configuration | `components/{AgeConfirmationModal,AgeConsentGate,ConsentBanner}`, `lib/analyticsConsent`, `content/flags/featureFlags`. These are consent/configuration flags, not practice histories. |
| Marketing feedback/leads, consented telemetry or dismissals | `components/{FeedbackPrompt,FeedbackWidget,LotusGuide,NewsletterSignup,SoftLaunchBanner}`, `lib/buddyTelemetry`, `pages/Pricing`, `sections/{EmailCapture,ValueProposition}`. Lead/feedback and anonymous telemetry storage is classified separately, not silently imported into private history. No claim of a marketing/telemetry privacy audit is made. |
| Administrator operations/auth — separate authorized scope | `components/admin/{AIHealthPipeline,ConsciousnessRegistryPanel,DailyOpsChecklist,DailyToolsPanel,OperationsPanel,OrchestratorTestPanel,PlatformEvolutionPanel,SOPMonitorPanel}`, `components/{AdminGuard,system/AdminErrorBoundary}`, `hooks/useVerifiedAdminSession`, `lib/adminDashboardStats`, `pages/{Admin,AdminLogin}`, `pages/admin/{_adminTools/DailyOpsRunbook,AdminTools,AnalyticsDashboard,CommandCenter,ContentStudioAdmin,FeatureFlags,NarrativeDrafts,SocialStudioAdmin,SystemAlerts}`. Not rewritten by this ordinary-account history worker. |
| Diagnostic/presentation state | `components/ErrorBoundary`; its diagnostic UI state is not private practice history. |
| Generic low-level storage helper | `lib/storage/safeStorage`. Its private preference callers are explicitly routed through account persistence by `safePreferences`; generic cosmetic callers are not blanket replaced. |
| Comments/styles only | `components/avatar/BuddyAvatar`, `lumi-cbt/engine/CBTSessionEngine`, `styles/{celebration,checkin}`. Storage mentions are not reachable private storage operations. |
| **Dormant private legacy queue — preserved, not cosmetic** | `utils/LocalSync.js`. There are no client imports/callers. Its existing unowned queue bytes are intentionally untouched; the module was not modified or activated. If it becomes reachable later, it needs a separately authorized owner/recovery contract. |

Shared legacy personal keys (including old advanced-tool profiles, ordinary
tracking histories, private preference mirrors, scheduled reminders and Lumi
emotion/memory/stats keys) remain unowned. They are neither read for attribution,
imported, rewritten nor deleted. The explicitly owner-bound v1 editor namespace
introduced by this repair can be recovered without touching those older keys.
No consented legacy attribution/reconciliation workflow was implemented.

## Verification and qualification boundary

Final commands are run without any configured DB, external provider or browser
account. Synthetic request/storage doubles only:

- `node --test client/tests/*.test.mjs`: **20 passed, 0 failed** — 16 original protocol tests plus four new
  owner-editor/account-helper integration tests. Includes owner isolation,
  original legacy-byte preservation, exact restart retry, long content, revision
  conflicts, pagination/tombstones, storage denial/corruption, receipt validation,
  logout during in-flight requests, independent tabs/cloned tabs/reload, explicit
  competing-version choice, non-mutating account reads and logical-ID
  reconciliation after a global acknowledgement.
- `npm run typecheck`: successful.
- `npm run build`: successful (final build completed in 24.80 seconds).

The parent separately reports 24 isolated backend tests and the true OS-process
restart/read-only rollback fixture passing. Those are parent evidence, not tests
performed by this worker. No browser tests or screenshots have been run by this
worker. The final combined isolated browser pass and any production activation
remain qualification gates; source and protocol checks cannot establish their
outcome.
