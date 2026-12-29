# Social Media 369 commands and automation

Updated 6 October 2026 UTC. Planning timezone: America/Los_Angeles.

Use this workflow to develop distinct content for MyMentalHealthBuddy (`mmhb`), Positive Talk Space (`pts`) and TheGenuineLoveProject (`glp`), prepare actual media, publish through authorized account-specific routes, and learn from actual results. Three review passes, six quality checks and nine output groups organize the work. They do not guarantee traffic.

## Current operating status

| Component | Verified status | Next action |
|---|---|---|
| Private Studio | Published, owner-private; three brands and sixteen drafting adapters | Open Create or Post drafts |
| Daily task | Enabled at 08:00 America/Los_Angeles; first run not yet confirmed | Reuse the existing task, avoid duplicates |
| Social publisher | Available scheduler brand has no connected social networks | Connect actual accounts and verify brand mappings |
| Account analytics | No authenticated account export collected | Supply actual exports or connect authorized analytics |
| Images | Finished PTS conversation post, GLP conversation post, and MMHB reflection post | Inspect cropping in each native composer |
| Video and carousel exports | Scripts and wording exist; full export sets remain pending | Produce and inspect required files before publication |
| Local readiness | Real commands inspect mappings, files, future times and review hashes | Run doctor for the intended publication ID |
| Local batch | Produces dated prompts, reports and due metric requests | Execute prompts in an authorized agent and ingest actual observations |

Studio: https://social-media-369-studio.ny6p2xp2dj.chatgpt.site
Account connections: https://app.metricool.com/brands/connections?blogId=6986180
The scheduler's existing brand ID has not been assigned to any of the three brands without evidence.

## Brand briefs

These positions are working assumptions. Confirm audience and product claims before a campaign.

| Brand | Reader situation | Lesson | Primary action |
|---|---|---|---|
| MyMentalHealthBuddy | A busy mind makes the next step hard to choose | Name one feeling and one manageable next step | Save the check-in |
| Positive Talk Space | A vague wish is difficult to respond to | Turn the wish into one specific, kind request | Save the example |
| TheGenuineLoveProject | Asking for time together feels awkward | Make a request and leave room for an honest answer | Save the sentence |

Use one primary goal per creative. Traffic versions need a matching verified resource. Account handles, assets, concept IDs, publication IDs and actual observations remain separate by brand.

## Start from the terminal

Download and extract the kit into a durable working folder, then run:

```bash
python3 -m zipfile -e Social-Media-369-Workflow-Kit.zip .
cd social-media-369-kit
python3 social_369.py --workspace social-work init
python3 social_369.py --workspace social-work prompt full --brand mmhb --topic "Name one feeling and one manageable next step" --goal usefulness
python3 social_369.py --workspace social-work prompt full --brand pts --topic "Turn a vague wish into one kind request" --goal usefulness
python3 social_369.py --workspace social-work prompt full --brand glp --topic "Ask for time together with mutual care" --goal usefulness
python3 social_369.py --workspace social-work queue --package examples/mmhb-checkin-001.json
python3 social_369.py --workspace social-work queue --package examples/love-confidence-pts.json
python3 social_369.py --workspace social-work queue --package examples/love-confidence-glp.json
python3 social_369.py --workspace social-work list
python3 social_automation.py --workspace social-work
```

Copy the printed production prompt into ChatGPT or an agent with suitable tools. The Python batch prepares inputs and actual-data reports; it does not execute an AI model, retrieve account metrics or post externally.

`social-work` stores operational records. Keep it in a durable directory available to the runner. Browser-local metrics require export before a background task can analyze them.

## Account mapping and local readiness

Fill real identifiers from the actual account selector before using this example. This records the operator's mapping and does not connect the account:

```bash
python3 social_readiness.py --workspace social-work configure-account \
  --brand glp --platform tiktok \
  --account-id 'ACTUAL_ACCOUNT_ID' --handle '@ACTUAL_HANDLE' \
  --timezone America/Los_Angeles \
  --source-label 'Actual account selector inspected by operator'
```

Attach the finished export, then record a future proposed time. These commands only update local state:

```bash
python3 social_369.py --workspace social-work attach \
  --id glp-rc-001-tiktok-a --file assets/glp-conversation.png
python3 social_369.py --workspace social-work plan \
  --id glp-rc-001-tiktok-a --at '2026-10-08T18:00:00-07:00'
```

Replace the example time when necessary. Before queuing a new creative, put its final inspected `alt_text` or ordered `alt_texts` in the package. Video packages need final `caption_transcript`. Use a new concept/variant version when copy changes after queueing. Carousel file count and order must match the slides. The included TikTok photo examples have final alternative text for the supplied single images; their other formats still need the appropriate exports.

After actually inspecting the copy and accessibility, record that review:

```bash
python3 social_readiness.py --workspace social-work review \
  --id glp-rc-001-tiktok-a --by 'Content reviewer' \
  --copy-reviewed --accessibility-reviewed
python3 social_readiness.py --workspace social-work doctor \
  --id glp-rc-001-tiktok-a
```

Doctor returns specific blockers or `ready_to_handoff`. It remains read-only, reports connector access as unverified and performs zero external actions. Reviews bind exact creative content and actual media bytes. Editing either invalidates the review. The publisher must still verify the live account, supported format, permission and scoped publication instruction.

## Exact publication prompt

```text
/SOCIAL PUBLISH
publication_id=glp-rc-001-tiktok-a
brand=glp
account=[actual verified handle and account ID]
assets=[actual finished files or supported media URLs]
copy=[exact reviewed copy or durable package reference]
publish_at=[future ISO timestamp with timezone offset]
timezone=[verified scheduler timezone]
Schedule only this item to this destination at this time.
Verify account match, final copy, actual media, accessibility and current platform support.
Check existing scheduler entries before submission. Persist posting intent and a stable reconciliation key using publication ID, account, content hash and time.
Record the returned external ID and actual status. On an uncertain outcome, reconcile the scheduler or live destination before any retry.
Return confirmed scheduling details. If blocked, identify the precise blocker and produce the native-publishing packet.
```

```text
/SOCIAL VERIFY
publication_id=glp-rc-001-tiktok-a
Read the scheduled item or live post. Verify account, copy, media, time and destination links. Record the live URL and actual publication time when confirmed. Preserve unknown status if read-back is unavailable. Scheduling success alone does not establish live publication.
```

No public social posts were published during this upgrade. The daily private Studio task does not authorize social publishing, account connection, comments or direct messages.

## Record actual publication and evidence

Replace the URL and time with the actual live post and actual time. The script records supplied evidence and does not verify the URL:

```bash
python3 social_369.py --workspace social-work mark-posted \
  --id glp-rc-001-tiktok-a \
  --url 'https://ACTUAL_PLATFORM/ACTUAL_POST' \
  --published-at 'ACTUAL_OFFSET_TIMESTAMP'
python3 social_369.py --workspace social-work capture \
  --id glp-rc-001-tiktok-a --checkpoint 7d --source 'TikTok Studio'
python3 social_369.py --workspace social-work report --checkpoint 7d
python3 social_369.py --workspace social-work prompt analyze \
  --brand glp --input social-work/reports/analytics-7d.md
```

The capture command needs a previously logged live post. It requests actual observations interactively. Blank means unavailable. `record --file FILE` ingests the supplied post JSON template, and `campaign --file FILE` records campaign observations separately.

| Goal | Primary evidence | Next experiment |
|---|---|---|
| Relevant reach | Native exposure and relevant search/audience observations | Topic and opening |
| Attention | Native watch duration, retention or completion where available | Opening and pacing |
| Usefulness | Saves or shares divided by a named available exposure denominator | Example and presentation |
| Conversation | Relevant comments alongside volume | Situation and question |
| Repeat interest | Post-attributed follows/subscribers where available | Consistency of the content promise |
| Website traffic | Outbound clicks and tagged campaign sessions | Invitation and destination |
| Conversion | Sessions completing a defined action divided by campaign sessions | Offer and usability |

Keep raw counts beside rates. Preserve native metric labels, definitions, source, capture time, publication age, scope and organic/paid/mixed mode. Keep native watch percentages as returned. Missing or zero-denominator rates remain unavailable. Compare each checkpoint separately, using its latest matching lifetime snapshot. Never sum lifetime snapshots.

The collection tolerances are 24h ±3h, 7d ±12h and 30d ±24h. They are collection rules rather than statistical confidence intervals. Late or blank observations stay visible and do not falsely fulfill a checkpoint. Retrieve an eligible existing export when possible. Never backdate a new observation.

For campaign traffic:

```bash
python3 social_369.py utm \
  --url 'https://ACTUAL_SITE/ACTUAL_RESOURCE' --source tiktok \
  --campaign glp_time_together --content profile_resource
```

A shared profile link supports campaign attribution and cannot reliably identify which individual post caused every visit. Use sessions completing a defined action for a session conversion rate, since one session can produce multiple events.

## Fourteen day pilot

| Days | Action | Evidence |
|---|---|---|
| 1–2 | Verify account mappings, select a primary goal per brand, prepare six lessons and inspect assets | Readiness and baseline definitions |
| 3–7 | Publish the first three lessons per brand on selected ready destinations, alternating opening A/B | Confirmed posts and age-stamped observations |
| 8–12 | Publish three more lessons, balancing opening order and recording topic/time differences | Additional comparable observations |
| 13–14 | Review mature snapshots and relevant responses, with traffic kept separate | Directional, mixed or inconclusive findings |

Late-pilot posts need their seven-day follow-up after day 14. Keep format, lesson structure and invitation reasonably consistent when comparing openings. Organic comparisons remain observational. Select one next variable per brand. Do not infer a platform penalty or a causal winner from one post.

## Existing recurring task

Task ID: `Automation_d05bf3c5445c8191a398cde1424879f4`. Enabled, daily 08:00 America/Los_Angeles. Reuse this task.

It reads the existing Studio source and saves distinct drafts to `dist/daily-drafts.json`, retaining up to seven dates. On Mondays it analyzes actual observations in `automation-inputs/metrics.json` when supplied. Browser-local records are unavailable to this background run until exported into the durable source. No actual account observations have been supplied yet.

Additional posting-verification or analytics tasks require successful connector preflight. Leave their creation blocked until access works. Preserve paused tasks and avoid duplicates. A task configuration is not proof that it has run.

For a permanent local Linux runner, an example cron installation is below. Replace paths and interpreter, verify the host's clock, and prepare the directory first. This example uses 15:00 UTC and shifts relative to Pacific daylight saving. Use a scheduler with IANA timezone support for stable 08:00 Pacific:

```cron
0 15 * * * /usr/bin/python3 /absolute/path/social-media-369-kit/social_automation.py --workspace /absolute/path/social-work >> /absolute/path/social-work/runner.log 2>&1
```

Cron has not been installed by this work. Same-day batch retries reuse the dated manifest. Overlapping batches fail with a lock warning. Inspect a crashed owner before removing a stale lock. Use the ordinary report command to refresh results after importing more observations.

## Current post assessment

The original visible draft used “Love requires confidence” and hashtags. The revised post should answer one recognizable question and deliver usable wording in its actual image and caption. The absolute original phrase can suggest that readers need confidence before they deserve love. The revision keeps nervous readers welcome and shows one action.

Recommended title: **Confidence in love: how to ask for what you need**.

Image wording:

```text
Want more time together but feel awkward asking?
“Could we have ten minutes together without our phones tonight?”
Save this sentence for your next conversation.
```

Caption:

```text
Want more time together, but feel awkward asking?

In a relationship where it is safe to speak, try one clear, kind request:
“I miss spending time with you. Could we have ten minutes together without our phones tonight?”

Make it your own:
“I’d like ____. Would ____ work for you?”

Listen to their answer and discuss what works for both of you.
You can ask for care even when you feel nervous.

Save this sentence for your next conversation.

#RelationshipCommunication #HealthyRelationships #ConfidenceInLove #SelfTrust
```

Search phrases and tags are candidates, not verified demand or ranking guarantees. Use platform search research, including Creator Search Insights where available, before claiming demand. Preview the actual crop, lettering and interface overlap on a phone. Keep ordinary words in the title/caption. Prioritize topic tags rather than broad or tool-name tags unless a specific activity requires them.

## A to Z quality audit

| Check | Concrete requirement |
|---|---|
| A Audience | Identify the person and recognizable situation |
| B Brand | Match the lesson to the intended brand |
| C Clarity | Explain the promise in ordinary words |
| D Delivery | Put the useful answer in the actual post |
| E Evidence | Substantiate factual claims and label examples |
| F Format | Produce the files needed by that exact format |
| G Goal | Select one primary outcome |
| H Hook | Compare specific openings |
| I Invitation | Use one meaningful audience action |
| J Journey | Match the next destination to the promise |
| K Keywords | Use relevant natural search wording |
| L Layout | Check phone readability and cropping |
| M Media | Inspect the final exports and their order |
| N Native metrics | Preserve each platform's definitions |
| O Operations | Record intent, external IDs and outcomes |
| P Publishing | Verify destination identity and permissions |
| Q Quality | Bind the review to current copy and media |
| R Resource | Verify a live matching traffic destination |
| S Sources | Check current official platform guidance |
| T Timing | Record actual timestamps and account timezone |
| U UTM | Track campaign placements consistently |
| V Versions | Keep immutable creative IDs and hashes |
| W Workflow | Separate drafts, scheduling and live publication |
| X Experiments | Change one planned variable |
| Y Yield | Assess actual useful responses and conversions |
| Z Zero fabrication | Keep unavailable facts and metrics unknown |

## All twenty-three custom chat stages

The `/SOCIAL` labels are instructions defined by this workflow, not executable APIs or built-in commands. Each expanded stage below uses the same shared rules. Replace bracketed inputs with actual values.

## Shared workflow rules

```text
Use the Social Media 369 workflow: three passes (reader and evidence; production and accessibility; distribution and measurement), six checks (specific audience, fulfilled promise, factual accuracy, phone readability, practical value, consistency), and nine output groups (brief, research, hooks, copy, media, adaptations, queue, metrics, next experiment). Treat these as an organizational checklist.

The labels /SOCIAL ... are custom instructions defined in this chat, not built-in ChatGPT commands. Work on the requested stage and continue useful independent work when an input is missing. State assumptions and actual blockers. Do not invent account access, human expert reviews, research, search volumes, content performance, files, credentials, publication, or scheduling.

Default brands: pts = Positive Talk Space; mmhb = MyMentalHealthBuddy; glp = TheGenuineLoveProject. Keep brand IDs, account handles, concept IDs, publication IDs, and metrics separate. Default planning timezone: America/Los_Angeles. At publication, verify the actual account and scheduler timezone. Core channels: TikTok, Instagram, Facebook, YouTube, X, blog. Additional adapters: LinkedIn, Pinterest, Threads, Bluesky, Snapchat, Reddit, Mastodon, WhatsApp Channels, Telegram channels, and authorized Discord communities. Use verified account capabilities; platform coverage is extensible, not a claim that every social service supports identical functions.

Content is supportive public education. Preserve the author's intended meaning, choose one reader problem, give a useful example, and choose one main invitation per version. Distinguish value statements, everyday suggestions, spiritual/metaphorical reflections, and scientific claims. Verify substantive health claims using appropriate primary evidence; do not promise healing, diagnose viewers, or imply nervousness makes a person unworthy of love. Use ordinary language. Avoid manufacturing a personal story, testimonial, qualification, or successful outcome.

Default deliverable is a draft. An explicit /SOCIAL PUBLISH or /SOCIAL SCHEDULE instruction naming the accounts, publication IDs, assets, and time authorizes that specified publication or scheduling action. Do the concrete preparation and checks first; do not require another routine permission question after that authorization. Do not send unsolicited messages or publish to unselected accounts. If publication inputs or account access are missing, identify the exact missing item and finish the usable draft work.

Verify current platform guidance through primary sources before asserting feature limits or eligibility. Design dimensions and word lengths are working recommendations unless verified as requirements. Use actual media-generation/editing tools when creating assets; preserve identity when editing a supplied personal photograph. Text prompts alone are not finished image or video files. Keep missing asset paths blank. Match alternative text to the final inspected image.

Capture raw metric labels, native definitions, source, observation time, publication age, traffic mode, and lifetime versus period scope. Leave unavailable metrics blank. Use like-for-like comparisons within a platform and format. Keep website campaign data separate from post results. A shared bio link cannot reliably establish exact post attribution. Offer testable hypotheses and distinguish directional learning from causal proof.

Three-brand positioning is a working assumption: mmhb supports everyday reflection; pts offers public education; glp teaches relationship communication and mutual care. Develop distinct lessons, never invent product features or resource URLs. Public publishing uses verified connected accounts only. Background jobs default to drafts. A browser-local metric log is unavailable to background jobs until exported into an accessible durable source. Use immutable IDs and hashes, record posting intent before submission, and reconcile unknown outcomes before retries.

For TikTok, use a supported audited scheduler or native posting for this three-brand workflow. Its Direct Post guidelines exclude a private upload utility limited to accounts the developer/team manages. Preserve required creator controls and consent. A local account mapping is operator-supplied bookkeeping, not verified authentication. Use the platform matrix to choose each actual publishing route.
```


## Init prompt

```text
/SOCIAL INIT
Initialize the Social Media 369 workflow using the rules below. Return a brief configuration for all three brands, separate core and optional channels, current account/connection status if accessible, and one measurable primary goal per planned post. List the stage labels and what they do. Set missing handles, resource URLs, asset paths, and live analytics to unknown. Do not create a posting schedule or publish during initialization.
```


## Brief prompt

```text
/SOCIAL BRIEF
Create a complete content brief for the supplied topic and brand. Specify the intended meaning, audience, one recognizable situation, the reader's useful takeaway, one primary goal and metric, format candidates, main invitation, evidence needs, exclusions, resource destination status, and an editable concept ID. Preserve the intended meaning when improving wording. Distinguish the screenshot's visible text from unseen artwork or audio. Return the brief as prose and JSON.
```


## Connections prompt

```text
/SOCIAL CONNECTIONS
Read actual connected account settings without changing accounts.
For each brand/platform return: verified handle and account ID; connector; permission scope; supported media; scheduling capability; analytics fields and definitions; account timezone; connection status; checked_at.
Use unknown when unavailable. Distinguish unsupported connector operations from missing account permissions.
Do not assume an existing scheduler brand belongs to one of these brands. Supply a connection checklist for blocked destinations and finish independent draft work.
```


## Research prompt

```text
/SOCIAL RESEARCH
Research the chosen reader question. Verify substantive claims with primary sources and current platform guidance with official documentation. Use native search insights or connected analytics when available; otherwise label proposed search phrases as unverified candidates. Provide a concise claim/evidence table with source dates and links, reader search intents, related questions, one gap worth investigating, and uncertainties. Do not invent demand, engagement statistics, competitor performance, or platform recommendations.
```


## Ideas prompt

```text
/SOCIAL IDEAS
Using the brief and verified research, propose 12 distinct content ideas. For each give a specific reader situation, practical takeaway, opening, likely format, intended primary goal, and test hypothesis. Prioritize the three ideas that best fit the actual audience and resource. Explain the criteria without assigning fabricated virality scores. Plan separate lessons for separate skills.
```


## Write prompt

```text
/SOCIAL WRITE
Create the finished educational copy for the selected idea. Provide three distinct openings (recognition, utility, encouragement), choose one starting version, and explain the editorial hypothesis. Write a title, image wording, caption, completed practical example, adaptable sentence, and one main invitation. Separate factual claims from values or suggestions. Include relevant hashtags only where useful. Count characters where a supplied field limit applies. Do not broaden the promise beyond what the lesson delivers.
```


## Visual prompt

```text
/SOCIAL VISUAL
Develop the visual assets for the supplied approved wording. Provide exact image-generation or editable-design prompts, text placement, readable hierarchy, typography, color pairs, requested working canvases, and crop checks. Use a calm, human tone and avoid implying imagery itself treats a condition. For a supplied photograph preserve the person's identity; inspect the source before editing. Produce actual assets if image/design tools are available and the requested output includes creation, and list only paths or URLs returned by those tools. Otherwise return the exact prompts and mark assets pending. Write alternative text after inspecting each final image. For exact lettering, use an editable design layer and verify the exported words.
```


## Video prompt

```text
/SOCIAL VIDEO
Develop the video version: a concise spoken script, opening frame, shot list, displayed wording, voice guidance, music/right requirements for the actual purpose, cover text, and an editable caption transcript. Use actual recorded timing before producing final SRT captions. Produce the video if an appropriate video tool and inputs are available; otherwise return a storyboard and mark the video file pending. Do not label a script or still image as a completed video. Keep the example sentence visible long enough to read.
```


## Adapt prompt

```text
/SOCIAL ADAPT
Adapt the completed lesson to TikTok, Instagram, Facebook, YouTube, X, and the blog, plus LinkedIn, Pinterest, Threads, Bluesky, Snapchat, Reddit, Mastodon, WhatsApp Channels, Telegram channels, and authorized Discord communities when selected. Give each platform a suitable format, exact title/caption/script where applicable, one main invitation, relevant tags, final-asset requirements, alternative text, destination status, metric choice, and publishing notes. Keep content aligned but adapt wording and structure. Respect actual community rules and avoid mass duplicate community posts. Verify current app limits; do not assume one universal format, CTA feature, or analytics definition.
```


## Qa prompt

```text
/SOCIAL QA
Perform a rigorous quality review of the exact publication package and any finished assets. Check intended meaning, factual support, promise/payoff alignment, originality, spelling, phone readability, text contrast, crop/interface overlap, alternative text, captions, one main invitation, correct brand/account, actual media availability, destination validity, and relevant rights/disclosure requirements for this asset and purpose. Fix problems within scope. Return ready items and specific blocked items separately, with actual evidence. Do not mark unseen or uncreated assets as inspected. A missing account connection blocks external publication, not drafting. Record final alternative text or video transcript against the inspected exports. Use the local doctor to identify missing mappings, future time, review hashes, changed copy or changed media. A local ready_to_handoff result does not verify connector access or authorize publication.
```


## Calendar prompt

```text
/SOCIAL CALENDAR
Build a 14-day pilot from the ready concepts. Start with a sustainable cadence, such as three original lessons per week, adapting the selected lessons to selected platforms. Use the requested start date and America/Los_Angeles unless actual account settings differ. Use account-specific activity or scheduler timing data if available; otherwise label times provisional. Return exact proposed publication timestamps with offsets, concept/publication IDs, platform, format, goal, primary metric, opening variant, media requirements, resource destination, and 24-hour/seven-day/thirty-day review dates. Put proposed times in a local queue without claiming posts are externally scheduled.
```


## Automate prompt

```text
/SOCIAL AUTOMATE
Inspect existing recurring tasks privately and reuse the linked three-brand Studio task where it already covers the work. Preserve its enabled/paused state and America/Los_Angeles timing unless the user requests a change. Do not create duplicate daily or weekly draft tasks. The existing task Automation_d05bf3c5445c8191a398cde1424879f4 prepares one private draft per brand daily at 08:00, with Monday analysis only from actual durable inputs. For new posting verification or analytics jobs, first perform a successful harmless read on every required connector and verify account/brand mappings. If access is missing, report the exact blocker and do not register a job on the assumption that access will work later. Persist sources, output locations, immutable publication IDs, content hashes and external IDs. Define each task as one bounded iteration. Return actual task IDs, saved schedule, timezone and status, distinguishing a proposed job from a created job. Public social posting needs a separately scoped publication instruction or standing policy consistent with the platform's requirements. Never automatically send replies or messages.
```


## Publish prompt

```text
/SOCIAL PUBLISH
Publish or schedule only the publication IDs, accounts, assets, and times explicitly named by this instruction. Resolve the actual brand and account first. Use the connected publishing app where supported; for Metricool, obtain brand settings and use current tool requirements, media support, time zone, and valid payload structure. Do not infer that a local file path is a public media URL. Check existing scheduled IDs before creating a duplicate. Verify every destination, required asset, Pinterest board, YouTube audience setting, and relevant current publication requirements. The explicit command is authorization for the named action; do not add a routine second approval. If a tool or account is unavailable, report the precise blocker and provide a prepared native-publishing packet. Return per-item actual scheduled/posted/failed status, IDs, times, and planner or live URLs. Claim only the outcomes the tool confirms.
```


## Verify prompt

```text
/SOCIAL VERIFY
Verify the specified scheduled or live publications using available read capabilities. Check the actual destination account, scheduled time or live URL, wording, assets, crop, captions, and destination link. Distinguish scheduled, processing, published, failed, and unverified. Log actual publication timestamps and live URLs only when confirmed or explicitly supplied by the user. Do not treat scheduling success as publication success. If no read capability is available, provide the exact native checks and preserve unverified status.
```


## Community prompt

```text
/SOCIAL COMMUNITY
Draft brief, useful responses to the supplied comments and summarize recurring questions in aggregate. Keep handles and private personal details out of the analysis output unless necessary for an explicitly authorized reply. Offer practical reflection rather than diagnosis or public counseling. Avoid inviting sensitive personal disclosures. Do not send or post the replies unless the user explicitly authorizes that action. Suggest the next lesson from actual repeated questions, not invented audience demand.
```


## Metrics prompt

```text
/SOCIAL METRICS
Collect actual metrics for the selected published items at the requested checkpoint: 24h, 7d, or 30d. Prefer connected analytics tools. With Metricool, discover current available metrics for the actual network and connector before requesting data; use the returned field IDs and correct date interval. Map native labels explicitly and record deprecated definitions. If accounts are unconnected, return the exact native export/manual-capture steps and missing fields rather than synthetic results. Return raw counts, denominators, native percentage metrics, publication/capture timestamps, definition version, source label, scope, and organic/paid/mixed status. Do not add cumulative snapshots together, combine brands, or force view definitions to match. Keep campaign sessions and converted sessions in a separate campaign log.
```


## Analyze prompt

```text
/SOCIAL ANALYZE
Analyze only the supplied actual data and its provenance. Compare like-for-like items within brand, platform, format, primary goal/metric, denominator, definition, checkpoint, scope, and traffic mode. Use the latest comparable cumulative snapshot per item; keep missing and zero-denominator rates undefined. Report raw counts, usable sample sizes, rates, medians where useful, audience response quality, retention for video when available, and campaign conversions separately. Explain what the observations suggest, what they do not establish, and whether each hypothesis is supported directionally, mixed, or inconclusive. Do not infer an algorithmic penalty or causal success from one post. Propose three practical next steps and one variable for the next comparison.
```


## Improve prompt

```text
/SOCIAL IMPROVE
Using the assessment and actual analytics, develop the next three original posts. Preserve useful elements when supported; revise the weak part most closely linked to the chosen goal. Change one planned variable in the next comparison when practical and record unavoidable differences. Provide the new copy, media instructions, platform adaptations, publication IDs, hypothesis, metric definition, and review plan. Do not copy a weak post unchanged or call an untested revision a winner.
```


## Report prompt

```text
/SOCIAL REPORT
Produce a clear operations and performance report for the supplied interval. List actual drafted, ready, scheduled, posted, failed, and unverified counts; results by brand/platform/format/goal; available raw metrics; post and campaign rates; strongest directional observations; inconclusive results; missing data; and three next actions. Include comparison ages and definition changes. The report is generated on this invocation; do not claim a recurring automation exists unless an automation has actually been created.
```


## Platform prompt

```text
/SOCIAL PLATFORM
Create an adapter for the supplied additional platform using current official documentation. Establish the audience fit, accepted formats, account permissions, publication/scheduling capabilities, current field limits, accessibility options, native analytics definitions, export method, and link/CTA features. Return a finished platform version and a schema-compatible draft item with actual media paths only when created. Map its metric labels explicitly to the local log; leave unsupported denominators blank. Distinguish platform requirements from editorial choices. Do not assume that an adapter adds a publishing integration. Inputs: platform=[name]; account=[known or unknown]; brand=[pts or mmhb]; completed_lesson=[attach].
```


## Full prompt

```text
/SOCIAL FULL
Execute the complete draft production workflow for the supplied topic: brief, primary-source research, three openings, selected copy, visual prompts/assets when requested and available, video storyboard/script, platform adaptations, quality review, proposed queue, metric definitions, and next experiment. Include the actual post-package JSON using the supplied example schema. Cover core platforms and all selected optional adapters. Create concrete files when tools are available and save requested deliverables. Stop only the external-publication branch until an explicit publication/scheduling instruction supplies destinations and time. Do not stop the authorized drafting work to ask optional preferences; use stated assumptions and mark actual blockers.
```


## Pause prompt

```text
/SOCIAL PAUSE
Pause only the recurring tasks explicitly named: [task IDs]. Preserve drafts, ledgers, and results. Report the confirmed scheduler status. Identify separately any already scheduled public posts; do not assume pausing a workflow cancels them.
```


## Recover prompt

```text
/SOCIAL RECOVER
publication_id=[ID]
Inspect the persisted intent, external scheduler ID, actual account, and live outcome. Reconcile before any retry. Explain whether the item is absent, scheduled, published, failed, or still unknown. Resolve authorized reversible workflow issues, preserve an audit trail, and report blockers without inventing success.
```


# Social Media 369: platform automation routes

Checked: **2026-10-06 UTC**. Covers the 16 content adapters in the three-brand workflow. This is a capability map of official routes, not a statement that these integrations are installed, approved, connected or tested against the user's accounts. The current publishing connection has no attached social networks. Each brand still needs a verified destination and suitable account authorization.

For scheduled publishing, use a supported connected scheduler or a durable worker that dispatches at the requested time. A content adapter, a draft queue and a cron entry do not themselves provide an authenticated publisher. Native scheduling is noted only where verified below. Always preserve the returned external ID and reconcile uncertain outcomes before retrying.

| Platform | Official publishing route | Major gate / scheduling distinction | Measurement route and limits |
|---|---|---|---|
| TikTok | Content Posting API supports video and photo Direct Post; use a supported audited scheduler or native publishing for this workflow. [S01–S03] | App and creator approval for `video.publish`; unaudited clients publish privately. Direct Post guidelines exclude a private utility limited to accounts the developer/team manages and require creator control and express upload consent. | Authorized Display API video query exposes views, likes, comments and shares for videos. Posting permission does not imply analytics permission or photo analytics. Use TikTok Studio exports for additional available fields. |
| Instagram | Instagram Platform publishing for professional business/creator accounts; Instagram Login and Facebook Login are distinct authorization routes. [S04–S06] | Suitable professional account, OAuth grants and account/app access. Verify linked Page requirements for the chosen login route, supported media and access level. Scheduler dispatch is separate from a media container's creation. | Professional account Insights where authorized; verify current metric names and format support. Do not assume every format exposes the same views, saves or retention fields. |
| Facebook | Pages API creates Page posts using the Page's authorized identity. [S07–S08] | Page access and publishing permissions; distinguish Pages from personal profiles or Groups. Official Pages overview documents publishing and scheduling; confirm the chosen post/media endpoint. | Page/Post Insights where permitted; metric availability and definitions depend on API version and media. Inspect live supported fields before mapping them into the tracker. |
| YouTube | YouTube Data API `videos.insert`; supported uploads can use `status.publishAt`. [S09–S11] | Channel OAuth, quota and suitable API-project status. Uploads from relevant unverified projects are private until audit. `publishAt` applies to a private video that has not previously been published. This route is for videos, not a general Community-post API. | YouTube Analytics API provides views, engaged views, watch duration/percentage, likes, comments, shares and subscriber changes where report combinations support them. Retain its exact definition and report context. |
| X | X API create Post endpoint with user authorization; upload media before attaching it. [S12–S13] | Developer access, current billing/access eligibility, user write authorization and media eligibility. Queue dispatch and API publication are separate actions. | Public post metrics include impressions and interaction counts; private click and organic/promoted metrics require user context for owned content. Some private metric availability is limited by post age. |
| Blog | CMS-specific route. WordPress REST API `POST /wp/v2/posts` is one supported example, with draft/publish/future statuses. [S14–S15] | Identify the actual CMS, HTTPS authentication and author's publishing capability. Future status/date supports scheduled WordPress posts; confirm that the site's scheduler executes them. | CMS publishing responses give post identity/status, not traffic. Use separately configured web analytics for actual sessions and defined conversions; do not infer visits from successful publication. |
| LinkedIn | Posts API supports member and organizational posting. [S16–S18] | Member/organization OAuth permissions, appropriate Page role for organization posts, product access and versioned requests. Approval for posting is distinct from approval for reading analytics. | Organization share statistics includes impressions, clicks and interactions. Member post statistics has its own permissions and fields. Never label member and organization analytics interchangeable. |
| Pinterest | Pinterest API v5 creates Pins and Boards. [S19–S21] | Authorized account/board and appropriate app access tier. Trial access is not blanket access to all users. Use a scheduler/worker for timing unless the chosen native route explicitly supports it. | Organic analytics supports account and Pin reports; some analytics requires a Business account. Preserve native Pin clicks separately from outbound clicks and lifetime from date-range results. |
| Threads | Threads API stages a media container and publishes it; Meta maintains an official Postman workspace. [S22–S24] | Threads user authorization, required publishing scopes and appropriate app access/review. Verify media processing before publishing. | Post/account Insights requires the appropriate insight permission. Meta's documented examples include views and interaction metrics; retain returned definitions and supported fields rather than assuming parity with Instagram. |
| Bluesky | AT Protocol creates `app.bsky.feed.post` records through the authenticated account/PDS. [S25–S26] | Resolve the intended DID/handle and authenticate the intended account. Media blobs and link facets need their own handling. Durable scheduling must dispatch the post later. | Standard post-view schema includes likes, reposts, replies, quotes and bookmarks where returned. It does not provide a standard post-view impression denominator; keep missing exposure unavailable. |
| Snapchat | Public Profile API Content Management supports authorized brand/creator content. [S27–S29] | Public Profile API is allowlist-only. Obtain appropriate OAuth authorization and verify content-management access for the target profile; public discovery access is not write access. | Profile/content stats supports native fields and day/total/lifetime scopes depending on asset type and authorization. Requested metrics unsupported by that asset type can fail. |
| Reddit | Approved Data API or an appropriate installed Devvit application; native publishing remains a fallback. [S30–S32] | Approved use case, OAuth or Devvit permissions, community rules and installation context. Commercial/business use needs Reddit permission. An app installed in one community is not authorization to broadcast into others. | Read only permitted post/comment data and native analytics actually available to the account. Score/comment counts are not reach or impressions. No private saved-content analytics is available through Devvit. |
| Mastodon | Instance API `POST /api/v1/statuses`, with media uploaded separately. [S33] | User token with `write:statuses`, target server rules/version and visibility. `scheduled_at` returns a ScheduledStatus rather than a live Status. | Status data exposes replies, boosts/reblogs and favourites. Standard Status counts do not establish an impression denominator. Preserve local server identity and native labels. |
| WhatsApp Channels | Official Channels are managed by channel owners/admins through WhatsApp's supported interface. [S34–S36] | **No official general Channels publishing API was verified in this review.** Keep this adapter as a native publishing packet unless an official authorized route is demonstrated. WhatsApp Business Platform messaging is a separate product and is not proof of Channels publishing support. | Channel admins can see update views; official help also describes reactions/poll results. Capture actual native figures manually where available; do not claim Cloud API messaging receipts are channel reach. |
| Telegram channels | Telegram Bot API can send text/media to a specified channel. [S37–S38] | Verified channel and bot authorization with suitable posting administrator rights. A bot/worker must actually run at dispatch time. Scheduled suggested-post functions are a distinct workflow, not a general assumed `sendMessage` schedule field. | Save the returned message ID. Detailed channel/message stats uses the separate Telegram statistics interface and eligible admin access (`can_view_stats`), not an assumed generic Bot API analytics endpoint. |
| Authorized Discord communities | Incoming webhook or an authorized bot posts to the specified community channel. [S39] | Authorized server/channel, webhook or bot permission, secure credential handling and explicit publication scope. Use `wait=true` for webhook server confirmation and returned message data; suppress unintended mentions. | A returned message confirms a delivery operation, not audience reach. Record actual reactions/replies only when accessible through permitted reads; mark impressions/views unavailable unless an actual native source supplies them. |

## Connection checklist

For each **brand × platform × format**, record: verified handle/ID; owner/admin role; publishing route; authorized publishing scope; authorized analytics scope; permitted formats; token expiry; worker/scheduler; last successful verified action; native metric definition date; fallback packet; blocker. Keep secrets in the connector or server secret store rather than draft packages, browser storage or downloadable files.

Use distinct status fields: `draft`, `ready`, `scheduled_external`, `published_verified`, `metrics_due`, `measured`, `reviewed`, `blocked`, `outcome_uncertain`. A scheduling response and a live-publication response are different pieces of evidence.

## Primary source register

Official Meta developer pages were partly rate-limited during direct retrieval. Their indexed documentation and Meta's own Postman collections were used where indicated; exact account permissions, API versions and metric names still require verification at connection time.

- S01 — TikTok Direct Post: https://developers.tiktok.com/docs/en/content-posting-api-get-started
- S02 — TikTok Content Sharing Guidelines: https://developers.tiktok.com/docs/en/content-sharing-guidelines
- S03 — TikTok authorized video query: https://developers.tiktok.com/docs/en/tiktok-api-v2-video-query
- S04 — Instagram publishing: https://developers.facebook.com/documentation/instagram-platform/content-publishing
- S05 — Instagram API with Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login
- S06 — Meta Instagram collection: https://www.postman.com/meta/instagram/collection/6yqw8pt/instagram-api
- S07 — Facebook Pages posts: https://developers.facebook.com/documentation/pages-api/posts
- S08 — Facebook Pages API: https://developers.facebook.com/documentation/pages-api
- S09 — YouTube insert: https://developers.google.com/youtube/v3/docs/videos/insert
- S10 — YouTube video status and schedule: https://developers.google.com/youtube/v3/docs/videos
- S11 — YouTube Analytics metrics: https://developers.google.com/youtube/analytics/metrics
- S12 — X create Post: https://docs.x.com/x-api/posts/create-post
- S13 — X metrics: https://docs.x.com/x-api/fundamentals/metrics
- S14 — WordPress posts: https://developer.wordpress.org/rest-api/reference/posts/
- S15 — WordPress authentication: https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/
- S16 — LinkedIn Posts API: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- S17 — LinkedIn organization share statistics: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/share-statistics
- S18 — LinkedIn member post statistics: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/members/post-statistics
- S19 — Pinterest create Boards and Pins: https://developers.pinterest.com/docs/work-with-organic-content-and-users/create-boards-and-pins/
- S20 — Pinterest access tiers: https://developers.pinterest.com/docs/key-concepts/access-tiers/
- S21 — Pinterest organic reporting: https://developers.pinterest.com/docs/analytics-and-reports/organic-reporting/
- S22 — Meta Threads official workspace: https://www.postman.com/meta/threads/overview
- S23 — Meta Threads publishing collection: https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api
- S24 — Meta Threads post Insights: https://www.postman.com/meta/threads/request/34203612-385abc7d-b3cc-4e5d-9937-ebbe7174e041
- S25 — Bluesky creating a post: https://docs.bsky.app/docs/tutorials/creating-a-post
- S26 — Bluesky official post-view schema: https://github.com/bluesky-social/atproto/blob/main/lexicons/app/bsky/feed/defs.json
- S27 — Snapchat Public Profile API: https://developers.snap.com/api/marketing-api/Public-Profile-API/Introduction
- S28 — Snapchat access: https://developers.snap.com/marketing-api/Public-Profile-API/GetStarted
- S29 — Snapchat metrics: https://developers.snap.com/marketing-api/Public-Profile-API/Metrics
- S30 — Reddit developer access: https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data
- S31 — Reddit Data API wiki: https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki
- S32 — Reddit Devvit API overview: https://developers.reddit.com/docs/capabilities/server/reddit-api
- S33 — Mastodon status publishing/scheduling: https://docs.joinmastodon.org/methods/statuses/
- S34 — WhatsApp Channels: https://www.whatsapp.com/channels
- S35 — WhatsApp Channels admin controls: https://faq.whatsapp.com/360977646301595
- S36 — Meta Business Platform messaging collection: https://www.postman.com/meta/
- S37 — Telegram Bot API: https://core.telegram.org/bots/api
- S38 — Telegram channel statistics: https://core.telegram.org/api/stats
- S39 — Discord webhooks: https://docs.discord.com/developers/resources/webhook
