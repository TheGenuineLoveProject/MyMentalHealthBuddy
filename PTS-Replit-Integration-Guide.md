# Continue the existing PTS Replit application

Positive Talk Space Studio is the existing **DoubleCleverBackend** Replit application, confirmed by the user. Its content focus is evidence-based mental-health education across the requested A–Z topics; relationship communication is one example, not the whole platform. This kit is a tested local workflow and integration specification, not a replacement application or a Replit installer. Keep MyMentalHealthBuddy and TheGenuineLoveProject as separate brand workspaces and separate applications.

## Confirmed application

The user confirmed [DoubleCleverBackend](https://replit.com/@MyMentalHealth/DoubleCleverBackend), ID `4b6d7ae3-f1f7-42fd-8ca6-534d1e7f1971`, is PTS Studio. Do not target the older PositiveTalkSpace or PositiveTalkPlatform apps. The current source has not yet been inspected. Do not modify a different project to make an ID check pass.

GitHub discovery currently exposes TheGenuineLoveProject, not a matching PTS repository. No Replit Agent, Replit update, production migration or social publication was invoked for this update. The Replit connector can find apps, but its available inspection/update operations invoke Replit Agent; this workflow preserves your Shell-first preference.

## Exact next Shell command for PTS

1. Open the confirmed existing PTS project in Replit.
2. Download and extract this kit outside existing application files. Upload only `pts_preflight.cjs` into the project root as a new file. If that filename already exists, do not overwrite it; use `pts_preflight_369.cjs` and adjust the command.
3. Open Shell in the project root containing `package.json`.
4. In DoubleCleverBackend, run:

```bash
node pts_preflight.cjs --expected-repl-id 4b6d7ae3-f1f7-42fd-8ca6-534d1e7f1971
```

The tool checks `REPL_ID`, then prints selected file names, sizes, hashes, dependency names, script names and Git HEAD when available. It does not print script bodies, environment values, source code or Git remote URLs. It skips symlinks, known data/secret directories and oversized files. It does not run tests, change app files, query a database, install dependencies or access the network. It is not a complete secret scanner: review filenames before sharing the output.

If the guard fails, stop. Do not set `REPL_ID` yourself or substitute another app ID. Check that Shell belongs to DoubleCleverBackend and report the error.

Paste the JSON output here. Metadata identifies the next files to inspect; it is not enough to implement a safe patch by itself. Then provide the selected non-secret source files or connect the actual PTS repository. Never include `.env`, credentials, private journals, customer records or database exports.

## Safe local workflow trial

Run beside the downloaded ZIP, in a fresh directory. This prepares local drafts; it does not install them in PTS or post them.

```bash
(
set -eu
mkdir pts-social-review-20261006
python3 -m zipfile -e Social-Media-369-Workflow-Kit.zip pts-social-review-20261006
cd pts-social-review-20261006/social-media-369-kit
python3 -B -m unittest discover -v
node --test test_pts_preflight.cjs
python3 -B social_369.py --workspace social-work init
python3 -B social_369.py --workspace social-work queue --package examples/love-confidence-pts.json
python3 -B social_369.py --workspace social-work queue --package examples/mmhb-checkin-001.json
python3 -B social_369.py --workspace social-work queue --package examples/love-confidence-glp.json
python3 -B social_automation.py --workspace social-work
python3 -B social_369.py --workspace social-work report --checkpoint 7d
)
```

Expected: 34 Python checks and 10 Node checks pass; three packages produce 51 local drafts across 17 destinations. The empty-data report contains no invented performance. The batch prepares prompts rather than executing an AI model. A pre-existing directory causes the command to stop, preserving its contents. Use this CSV-based workspace with one operator/process at a time; it is not transactional production storage.

## Master engineering prompt

Use this with ChatGPT/Codex after supplying current PTS source. `/SOCIAL` labels are custom instructions, not built-in terminal or API commands.

```text
/SOCIAL INTEGRATE
TARGET: Positive Talk Space Studio = DoubleCleverBackend.
EXPECTED_REPL_ID: 4b6d7ae3-f1f7-42fd-8ca6-534d1e7f1971.
CONTENT SCOPE: evidence-based mental-health education across A–Z topics.
Do not create a replacement app or modify MMHB/GLP applications.
Preserve their independent brand accounts, assets, approvals and analytics.
Use current source, not earlier installer assumptions. Follow AGENTS.md.
First record commit, package manager, existing tests and baseline failures.
Inspect source before deciding file paths, commands or database migrations.

Retain all nine existing channels and extend to all 17 requested destinations:
TikTok, Instagram, Facebook, YouTube, X, Blog/Website, LinkedIn, Pinterest,
Threads, Bluesky, Snapchat, Reddit, Mastodon, WhatsApp Channels,
Telegram channels, authorized Discord communities, Newsletter/Email.

Implement ONE bounded, reversible slice with tests, starting with persistence
and owner/brand isolation. Do not claim an interface or mock is an integration.
Then add immutable content/asset versions, approval bound to actual bytes,
durable publication intents and an outbox, provider capability checks,
remote reconciliation, native analytics definitions and comparable reports.
Use an eligible publishing provider or native export for each destination.

Security: server-derived ownership; deny wrong-owner/wrong-brand IDs;
server-side tokens; redact logs; no private journals in marketing analytics;
no invented claims, performance, citations, audiences or connections.
Approval covers final copy, ordered media, accessibility, disclosures and
account. Any bound change invalidates it. An unknown remote write outcome
must reconcile or stop for operator review, never blindly repost.
Exactly-once internal intent is not guaranteed exactly-once remote posting.

Shell and existing tests first. No Replit Agent, paid API calls, live posts,
new subscriptions or production migrations during verification.
Reuse existing schedules where appropriate; never create duplicates.
Test offline with clearly labeled fixtures. Don't run unreviewed package
scripts that might deploy, send messages or contact production systems.

Return: evidence-backed findings; smallest patch; exact commands;
baseline and after-test results; preservation/migration checks; rollback;
blocked capabilities; browser/account verification still required.
Never claim production-ready or complete from test counts alone.
```

## Evidence requirements for the mental health library

Organize a growing library of topics rather than claiming that all knowledge is complete. Initial collections can cover emotions, stress, relationships, trauma education, substance use and recovery, cognition, behavior change, self-help and access to professional support. Spiritual, philosophical, metaphorical and personal-reflection material may be included, but must be labeled distinctly rather than automatically treated as clinically established evidence.

Each factual content claim should retain the exact claim, population/context, source URL or DOI/PMID, publication date, study or guideline type, relevant finding, limitations, evidence-review date and human reviewer. Verify that the source supports the wording; an indexed paper or citation alone is not proof. Record unsupported, disputed and uncertain claims explicitly. Keep guidelines and systematic reviews distinct from single studies, preprints, anecdotes and reflections.

Require qualified review for diagnosis, treatment, medication, crisis or clinical-effectiveness claims. Never promise healing, substitute content for individual care, infer diagnoses from engagement or reuse private journals for marketing. Promotions and affiliate claims need clear disclosures and substantiation. The content engine must preserve these review states through all17 channel adaptations; greater engagement must not override evidence or safety gates.

An evidence-aware lesson contains: one learning objective, a plain-language explanation, an everyday example, an optional metaphor with its limits, a practical reflection, citations and limitations. Choose one main invitation. Track usefulness and traffic separately; actual audience data is needed before claiming effectiveness.

## Acceptance sequence

| Step | Required implementation | Evidence to pass |
|---|---|---|
| Baseline | Current source and preserved user changes | Exact commit, script inspection, baseline test results |
| Persistence | Existing nine-channel drafts and new variants | Fresh server read after reload equals saved content/revision; failed saves remain visibly failed |
| Isolation | Server-side owner and brand membership | Foreign-owner IDs, forged brand IDs and wrong-brand assets/accounts fail on every relevant endpoint |
| Revisions | Optimistic concurrency | Concurrent edits yield one accepted write and one explicit conflict |
| Approval | Final copy, account, disclosures, alt text and asset-byte hashes | Changing any bound field or media bytes makes approval stale |
| Durable jobs | Intent and outbox recorded transactionally | Double click and worker restart do not create duplicate internal intent |
| Recovery | Expiring worker leases and uncertain-outcome state | Timeout after remote acceptance reconciles; no blind create retry |
| First connector | One authorized account and format | Confirmed account mapping, external receipt, then independent live readback |
| Analytics | Raw native metrics with source/time/age/scope | Missing is not zero; cumulative snapshots not summed; incompatible definitions not compared |
| Expansion | Remaining providers behind declared capabilities | Per-account format/auth/publishing/analytics tests; explicit manual fallback |

Also test expired tokens, rate limits, DST, unsupported media, malformed input, prompt injection, fake citations, missing affiliate disclosures and synthetic observations entering real reports. Health/effectiveness claims need evidence review; content is public education, not individualized diagnosis or treatment.

## Completion and estimates

The supplied history reports a nine-channel editor, calendar, Trend Workbench and versioned database-copy features. Their current Replit state remains unverified. No defensible completion percentage or full remaining-hours estimate is available until current source and failing checks are inspected.

Budget a provisional 2–4 focused engineering hours for source inventory and baseline reproduction after access is available; this is a planning allowance, not a measured estimate. Re-estimate the first integration slice after that baseline. External account authorization and app review are separate dependencies and are not solved by stronger prompts.

## Post improvement to test

**Title:** Confidence in love: how to ask for what you need

**PTS caption:**

Want more time together, but feel awkward asking?

In a relationship where it feels safe to speak, try one clear, kind request:

“I miss spending time with you. Could we have ten minutes together without our phones tonight?”

Make it your own: “I’d like ____. Would ____ work for you?”

Listen to their answer and discuss what works for both of you. A request leaves room for an honest answer.

Save this sentence for your next conversation.

#RelationshipCommunication #HealthyRelationships #ConfidenceInLove #SelfTrust

This is a testable editorial improvement, not a performance guarantee. It focuses on one situation, provides usable words, leaves room for both people and has one main invitation. The supplied text is available for assessment; no full original screenshot or actual analytics were supplied in this turn. The title is 48 characters including spaces, verified locally.

Use the new PTS image as a new creative version, not an unnoticed replacement for an already reviewed asset. Its alt-text draft: “Positive Talk Space graphic on a cream background with two cups and two face-down phones. Text asks ‘Want more time together?’ and suggests: ‘I miss spending time with you. Could we have ten minutes together without our phones tonight?’ It adds ‘Leave room for an honest answer’ and ‘For conversations where speaking feels safe.’”

For MMHB, use the included private check-in example: one feeling and one manageable next step. For GLP, use the mutual-connection example. Do not merely swap brand logos on identical posts or claim unverified app features.

## Fourteen day pilot

Days 1–2: confirm accounts, audience, destination links, final media and one primary metric. Days 3–6: publish only specifically approved items using verified routes; collect real 24-hour snapshots. Days 7–10: review comments in aggregate and seven-day results as they mature. Days 11–14: test one revised opening while keeping format, lesson and invitation comparable. Posts published late in the pilot need later seven-day follow-up.

Compare within the same brand, platform, format, goal, definition, post age and paid/organic context. Report raw saves and views beside any save-to-view ratio; it is not necessarily the percentage of unique people who saved. Website sessions and conversions are separate. No actual results means “insufficient data,” not failure or a winning strategy.

## Verified implementation references

- [Replit Shell](https://docs.replit.com/features/workspace-tools/shell): manage files and run scripts; use Run for the application workflow.
- [TikTok content-sharing guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines): audit, creator control, express consent and intended-use restrictions apply. A private utility limited to developer/team accounts is not an acceptable Direct Post use case. Qualify an eligible provider route or use native handoff.
- [Mailchimp send checklist](https://mailchimp.com/developer/marketing/api/campaigns/list-send-checklist/): provider readiness is a separate check before sending; the local tracker cannot establish it.
- [Editable PTS teaching slides](https://canva.link/7lw8l53677b1d4m): five-slide communication lesson; inspect native layout before export.

The requested app_block and presentations-router capabilities were not exposed in this session. Canva provides the editable teaching deck. No replacement Site was created in this update.
