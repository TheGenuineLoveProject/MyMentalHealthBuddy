# MyMentalHealthBuddy monitor contract audit

Prepared 2026-10-03. Reviewed source commit: `ed35be885b6dd1d99d2a744455c67dbdd2970af1`.

**The monitor score does not establish platform completion or successful sign-in.** This review inventories the current source catalog and reproduces its response classification. It does not qualify all platform features, production services, clinical behavior, database integrity, or authenticated user journeys.

The user’s earlier dashboard reported 124 tools. The reviewed source has 127 cards. This is a source-version finding; the current live UI count has not been checked here.

## Evidence and scope

- 84 source files, 833,377 bytes, were compared byte-for-byte through their Git blob identities against the recursive tree at the reviewed commit. The inspected graph contains 453 literal route registrations; this is not a count of working features or distinct endpoints. Every top-level literal default-router mount extracted from app.mjs was inspected; unfetched mounts are no longer silently excluded.
- Catalog objects and route registrations were parsed as syntax. Application router modules were not executed.
- Ten fixtures exercised the actual monitor function in a VM with synthetic responses. No production HTTP sweep, login attempt, database write, code push, merge, or deployment was performed for this audit.
- The account diagnostic already supplied remains pending. Its result is needed to distinguish account lookup/configuration issues from other login causes.

| Source finding | Cards | Meaning |
|---|---:|---|
| Literal method/route candidate present | 67 | A corresponding registration was found; runtime behavior and authorization are unverified. |
| Login OPTIONS availability candidate | 1 | A POST registration is an OPTIONS availability candidate; this static scan does not establish the actual OPTIONS response, credentials, or session issuance. |
| No literal route match in inspected graph | 59 | Requires owner/registration review. This does not prove 59 missing or broken features. |
| Total source catalog | 127 | 117 distinct method/path probes: 126 GET cards and one OPTIONS card. |

## Confirmed findings and bounded repair order

| Priority | Finding and evidence | Repair boundary and acceptance evidence |
|---|---|---|
| 1 | Actual account sign-in remains unresolved. A 401 alone cannot distinguish lookup failure, password mismatch, and the login limiter. The limiter can return `message: Invalid credentials` with `Retry-After`; account/password rejection uses `error: Invalid credentials`. | Inspect the pending read-only account diagnostic result and the exact browser response. Do not reset credentials, weaken MFA/TLS, or infer a password defect from status alone. Successful sign-in, session continuity, and logout must be verified separately. |
| 2 | The runner counts 401, 403, and 405 as healthy; it accepts all successful statuses without validating response content. A synthetic 200 HTML fallback is green. [client/src/pages/admin/AdminTools.jsx:103](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L103) and [client/src/pages/admin/AdminTools.jsx:113](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L113). | First bounded monitor repair: classify auth/permission/method limitations as unverified and correct their guidance. Keep login availability separate from sign-in. Then define response contracts per endpoint, including legitimate XML/text responses, before adding body validation. Qualify status/type fixtures and the frontend build. |
| 3 | Probe coverage is not feature coverage. Eight duplicate groups account for ten extra cards. Integration Health probes generic `/api/health`, while integration routes mount at `/api/integrations` behind account/admin gates. [server/app.mjs:564](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/app.mjs#L564). The MFA card probes GET `/api/mfa`, while account MFA verification uses POST `/api/auth/mfa/verify`. | For each card, specify the owner, method, auth principal, read-only availability check, and separately qualified user capability. Do not add privileged headers globally or send synthetic mutating operations to production. |
| 4 | Cache entries share an unversioned key and a global one-hour timestamp. The save effect rewrites that timestamp after mounting or updating results. [client/src/pages/admin/AdminTools.jsx:24](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L24) and [client/src/pages/admin/AdminTools.jsx:73](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L73). By inference, visits or single-card checks can prolong other cached results. | Use catalog/probe versioning and per-result UTC check times; expire individual results without renewing untouched entries. Verify remount, single-card update, version change, and expiry fixtures. This is not established as the cause of the login failure. |
| 5 | Full checks batch six probes; issue rechecks use an unbounded `Promise.all`. There is no per-tool request generation guard. [client/src/pages/admin/AdminTools.jsx:143](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L143) and [client/src/pages/admin/AdminTools.jsx:182](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/client/src/pages/admin/AdminTools.jsx#L182). | Use one bounded scheduler across full, individual, auto, and issue checks; prevent stale responses from overwriting newer results. Verify concurrency and cancellation. Rate limiting or race impact is a risk inferred from code, not a reproduced production cause. |
| 6 | 59 probes have no literal match in this inspected registration graph. Some paths may be stale contracts or intentionally deferred capabilities. | Review one feature owner at a time against imports, registration, expected method, auth, data shape, and safety requirements. Correct a stale card or qualify the actual feature before mounting it. Do not blindly mount missing routers or suppress 404 results. |

The full-score panel only appears after all catalog entries have results and no check is running. This review does not claim that differing displayed/export denominators by themselves create a partial-run inconsistency. The issue recheck button lives inside that panel; the proven finding is its unbounded request implementation.

## Actual runner baseline reproduction

These are observations of the unchanged reviewed runner with stubbed fetch responses. They reproduce classification defects; they are not tests of real service health. The fixture asserted that requests did not contain an Authorization header. The source supplies cookies via `credentials: include`.

| Synthetic response | Actual status | Actual label | Body reads |
|---|---|---|---:|
| HTTP 200 | healthy | `ok` | 0 |
| HTTP 401 | healthy | `auth-gated` | 0 |
| HTTP 403 | healthy | `admin-only` | 0 |
| HTTP 405 | healthy | `post-only` | 0 |
| HTTP 404 | error | `404` | 0 |
| HTTP 429 | warning | `rate-limited` | 0 |
| HTTP 500 | error | `server-error` | 0 |
| HTTP 200 HTML fallback | healthy | `ok` | 0 |
| Reviewed login availability | warning | `route-available; sign-in not tested` | 0 |
| Missing login Allow contract | error | `login-route-contract-failed` | 0 |

The 405 fixture exercised GET followed by HEAD; both returned 405 and the result was healthy. The login availability fixture required successful OPTIONS and `Allow: POST`, producing a warning that explicitly says sign-in was not tested.

## Category coverage in reviewed source

| Category | Cards | Literal method match | Login availability | No literal match |
|---|---:|---:|---:|---:|
| AI & Core Wellness Tools | 10 | 8 | 0 | 2 |
| Intelligence & Growth Tools | 14 | 4 | 0 | 10 |
| Healing & Recovery Tools | 11 | 4 | 0 | 7 |
| Mastery & Purpose Tools | 13 | 3 | 0 | 10 |
| Advanced Intelligence Tools | 11 | 2 | 0 | 9 |
| Relational & Social Tools | 8 | 1 | 0 | 7 |
| Content & Publishing Tools | 12 | 8 | 0 | 4 |
| User & Engagement Tools | 13 | 10 | 0 | 3 |
| Admin & System Tools | 15 | 12 | 0 | 3 |
| Infrastructure & Auth Tools | 20 | 15 | 1 | 4 |

## Repeated probe groups

These cards share a request. A shared response can support availability observations, but it does not independently qualify each named capability.

| Method and path | Card IDs |
|---|---|
| `GET /api/mood` | `mood-tracker`, `moods-alt` |
| `GET /api/healing-modalities` | `healing-modalities`, `healing-core` |
| `GET /api/meaning` | `meaning`, `meaning-core` |
| `GET /api/social/posts` | `social-posts`, `social-posts-alt` |
| `GET /api/feed/feed.xml` | `rss-alt`, `feed`, `rss-feed` |
| `GET /api/metrics` | `metrics`, `metrics-summary` |
| `GET /api/health` | `health-api`, `integrations`, `api-core` |
| `GET /api/uploads` | `object-storage`, `uploads` |

## Complete 127-card route inventory

**Legend:** “Present” means a literal method/route candidate was found; “Availability” denotes the login OPTIONS contract; “Unresolved” means no literal match was found. None of these establishes functional health. Candidate owners below show matching methods (POST for login OPTIONS), and source lines refer to the exact reviewed commit.

### AI & Core Wellness Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `ai-chat` — AI Chat Therapy | `GET /api/ai/history` | Present | [server/routes/ai.mjs:104](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/ai.mjs#L104) |
| `therapy` — wellness support engine | `GET /api/therapy/crisis-resources` | Unresolved | Owner/registration review required |
| `mood-tracker` — Mood Tracker | `GET /api/mood` | Present | [server/routes/mood.mjs:26](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/mood.mjs#L26) |
| `journal` — Journal System | `GET /api/journal` | Present | [server/routes/journal.mjs:95](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/journal.mjs#L95) |
| `gratitude` — Gratitude Prompts | `GET /api/gratitude` | Present | [server/routes/gratitude.mjs:9](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/gratitude.mjs#L9) |
| `reflection` — Reflection Tools | `GET /api/reflection` | Present | [server/routes/reflection.mjs:154](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/reflection.mjs#L154) |
| `wellness-tools` — Wellness Toolkit | `GET /api/wellness-tools` | Present | [server/routes/wellness-tools.mjs:460](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/wellness-tools.mjs#L460) |
| `mirror` — Mirror Reflection | `GET /api/mirror/frameworks` | Present | [server/routes/mirror.mjs:235](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/mirror.mjs#L235) |
| `prompts` — Prompt Engine | `GET /api/prompts/daily` | Unresolved | Owner/registration review required |
| `states` — Emotional States | `GET /api/states` | Present | [server/routes/states.mjs:19](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/states.mjs#L19) |

### Intelligence & Growth Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `wisdom` — Wisdom Engine | `GET /api/wisdom` | Present | [server/routes/wisdom.mjs:205](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/wisdom.mjs#L205) |
| `wisdom-engine` — Wisdom Engine (Advanced) | `GET /api/wisdom-engine/daily` | Present | [server/routes/wisdom-engine.mjs:210](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/wisdom-engine.mjs#L210) |
| `philosophy` — Philosophy Lab | `GET /api/philosophy/daily` | Unresolved | Owner/registration review required |
| `metacognition` — Metacognition | `GET /api/metacognition/daily` | Unresolved | Owner/registration review required |
| `creativity` — Creativity Engine | `GET /api/creativity/daily` | Unresolved | Owner/registration review required |
| `resilience` — Resilience Builder | `GET /api/resilience/daily` | Unresolved | Owner/registration review required |
| `foresight` — Foresight Lab | `GET /api/foresight` | Unresolved | Owner/registration review required |
| `knowledge` — Knowledge Synthesis | `GET /api/knowledge/all` | Unresolved | Owner/registration review required |
| `cognitive-lab` — Cognitive Lab | `GET /api/cognitive-lab/daily` | Unresolved | Owner/registration review required |
| `cognitive-mastery` — Cognitive Mastery | `GET /api/cognitive-mastery` | Present | [server/routes/cognitive-mastery.mjs:460](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/cognitive-mastery.mjs#L460) |
| `deep-learning` — Deep Learning | `GET /api/deep-learning` | Unresolved | Owner/registration review required |
| `dialectics` — Dialectics Engine | `GET /api/dialectics/daily` | Unresolved | Owner/registration review required |
| `practices` — Practices Library | `GET /api/practices/daily` | Unresolved | Owner/registration review required |
| `insights` — Insights Engine | `GET /api/insights` | Present | [server/routes/insights.mjs:252](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/insights.mjs#L252) |

### Healing & Recovery Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `trauma-healing` — Trauma Healing | `GET /api/trauma-healing/grounding` | Unresolved | Owner/registration review required |
| `emotional-resilience` — Emotional Resilience | `GET /api/emotional-resilience` | Unresolved | Owner/registration review required |
| `emotional-mastery` — Emotional Mastery | `GET /api/emotional-mastery/daily-eq` | Unresolved | Owner/registration review required |
| `healing-modalities` — Healing Modalities | `GET /api/healing-modalities` | Present | [server/routes/healing-modalities.mjs:258](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/healing-modalities.mjs#L258) |
| `holistic-healing` — Holistic Healing | `GET /api/holistic-healing` | Unresolved | Owner/registration review required |
| `healing-tools` — Healing Tools | `GET /api/healing-intelligence` | Present | [server/routes/healing-intelligence.mjs:267](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/healing-intelligence.mjs#L267) |
| `healing-core` — Healing Core | `GET /api/healing-modalities` | Present | [server/routes/healing-modalities.mjs:258](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/healing-modalities.mjs#L258) |
| `healing-intelligence` — Healing Intelligence | `GET /api/healing-intelligence/categories` | Present | [server/routes/healing-intelligence.mjs:236](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/healing-intelligence.mjs#L236) |
| `post-trauma` — Post-Trauma Growth | `GET /api/post-trauma/daily` | Unresolved | Owner/registration review required |
| `mind-body` — Mind-Body Integration | `GET /api/mind-body/breathwork` | Unresolved | Owner/registration review required |
| `psychological-safety` — Psychological Safety | `GET /api/psychological-safety/daily` | Unresolved | Owner/registration review required |

### Mastery & Purpose Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `self-mastery-intelligence` — Self-Mastery Intelligence | `GET /api/self-mastery-intelligence` | Unresolved | Owner/registration review required |
| `self-mastery` — Self-Mastery Core | `GET /api/self-mastery` | Unresolved | Owner/registration review required |
| `peak-performance` — Peak Performance | `GET /api/peak-performance` | Unresolved | Owner/registration review required |
| `personal-growth` — Personal Growth | `GET /api/personal-growth` | Unresolved | Owner/registration review required |
| `life-purpose` — Life Purpose | `GET /api/life-purpose` | Unresolved | Owner/registration review required |
| `life-design` — Life Design | `GET /api/life-design` | Unresolved | Owner/registration review required |
| `purpose-compass` — Purpose Compass | `GET /api/purpose-compass` | Unresolved | Owner/registration review required |
| `mastery-excellence` — Mastery Excellence | `GET /api/mastery-excellence` | Unresolved | Owner/registration review required |
| `meaning` — Meaning & Future | `GET /api/meaning` | Present | [server/routes/meaning.mjs:59](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/meaning.mjs#L59) |
| `meaning-core` — Meaning Core | `GET /api/meaning` | Present | [server/routes/meaning.mjs:59](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/meaning.mjs#L59) |
| `transformation` — Transformation Engine | `GET /api/transformation/stages` | Unresolved | Owner/registration review required |
| `values` — Values Explorer | `GET /api/values` | Present | [server/routes/values.mjs:128](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/values.mjs#L128) |
| `praxis` — Praxis Lab | `GET /api/praxis` | Unresolved | Owner/registration review required |

### Advanced Intelligence Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `consciousness` — Consciousness Expansion | `GET /api/consciousness/brave-action` | Unresolved | Owner/registration review required |
| `human-potential` — Human Potential | `GET /api/human-potential` | Unresolved | Owner/registration review required |
| `spiritual-intelligence` — Spiritual Intelligence | `GET /api/spiritual-intelligence` | Unresolved | Owner/registration review required |
| `wisdom-traditions` — Wisdom Traditions | `GET /api/wisdom-traditions` | Present | [server/routes/wisdom-traditions.mjs:234](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/wisdom-traditions.mjs#L234) |
| `wisdom-synthesis` — Wisdom Synthesis | `GET /api/wisdom-synthesis` | Present | [server/routes/wisdom-synthesis.mjs:196](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/wisdom-synthesis.mjs#L196) |
| `contemplative` — Contemplative Tools | `GET /api/contemplative` | Unresolved | Owner/registration review required |
| `ethical-reasoning` — Ethical Reasoning | `GET /api/ethical-reasoning` | Unresolved | Owner/registration review required |
| `existential` — Existential Inquiry | `GET /api/existential` | Unresolved | Owner/registration review required |
| `neuro-integration` — Neuro-Integration | `GET /api/neuro-integration` | Unresolved | Owner/registration review required |
| `socio-ecology` — Socio-Ecology | `GET /api/socio-ecology` | Unresolved | Owner/registration review required |
| `cognitive-enhancement` — Cognitive Enhancement | `GET /api/cognitive-enhancement` | Unresolved | Owner/registration review required |

### Relational & Social Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `relationship-dynamics` — Relationship Dynamics | `GET /api/relationship-dynamics` | Unresolved | Owner/registration review required |
| `social-intelligence` — Social Intelligence | `GET /api/social-intelligence` | Unresolved | Owner/registration review required |
| `relational` — Relational Tools | `GET /api/relational` | Unresolved | Owner/registration review required |
| `collective-intelligence` — Collective Intelligence | `GET /api/collective-intelligence` | Unresolved | Owner/registration review required |
| `systems-compassion` — Systems Compassion | `GET /api/systems-compassion` | Unresolved | Owner/registration review required |
| `embodiment` — Embodiment Tools | `GET /api/embodiment` | Unresolved | Owner/registration review required |
| `narrative` — Narrative Tools | `GET /api/narrative` | Unresolved | Owner/registration review required |
| `community` — Community Engine | `GET /api/community` | Present | [server/routes/community.mjs:306](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/community.mjs#L306) |

### Content & Publishing Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `content-studio` — Content Studio | `GET /api/content-studio` | Unresolved | Owner/registration review required |
| `content-intelligence` — Content Intelligence | `GET /api/content-intelligence` | Unresolved | Owner/registration review required |
| `content-api` — Content API | `GET /api/content` | Present | [server/routes/content.mjs:268](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/content.mjs#L268) |
| `content-generator` — Content Generator | `GET /api/content-generator` | Unresolved | Owner/registration review required |
| `universal-content` — Universal Content | `GET /api/universal-content` | Unresolved | Owner/registration review required |
| `blog-api` — Blog Engine | `GET /api/blog` | Present | [server/routes/blog.mjs:32](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/blog.mjs#L32) |
| `newsletter-api` — Newsletter Engine | `GET /api/newsletter` | Present | [server/routes/newsletter.mjs:189](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/newsletter.mjs#L189) |
| `social-posts` — Social Posts API | `GET /api/social/posts` | Present | [server/routes/social.mjs:14](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/social.mjs#L14) |
| `social-posting` — Social Posting | `GET /api/social-posting` | Present | [server/routes/social-posting.mjs:332](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/social-posting.mjs#L332) |
| `narrative-drafts` — Narrative Drafts | `GET /api/narrative-drafts` | Present | [server/routes/narrative-drafts.mjs:28](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/narrative-drafts.mjs#L28) |
| `perplexity` — Perplexity AI (Factual) | `GET /api/perplexity` | Present | [server/routes/perplexity.mjs:160](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/perplexity.mjs#L160) |
| `rss-alt` — Content Feed API | `GET /api/feed/feed.xml` | Present | [server/routes/feed.mjs:27](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/feed.mjs#L27) |

### User & Engagement Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `account` — Account System | `GET /api/account` | Present | [server/routes/account.mjs:1238](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/account.mjs#L1238) |
| `onboarding` — Onboarding Flow | `GET /api/onboarding` | Present | [server/routes/onboarding.mjs:238](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/onboarding.mjs#L238) |
| `gamification` — Gamification Engine | `GET /api/gamification` | Present | [server/routes/gamification.mjs:486](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/gamification.mjs#L486) |
| `progress` — Progress Tracker | `GET /api/progress` | Present | [server/routes/progress.mjs:213](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/progress.mjs#L213) |
| `badges` — Badges System | `GET /api/badges` | Present | [server/routes/badges.mjs:24](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/badges.mjs#L24) |
| `favorites` — Favorites Engine | `GET /api/favorites` | Present | [server/routes/favorites.mjs:9](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/favorites.mjs#L9) |
| `dashboard-api` — User Dashboard | `GET /api/dashboard` | Present | [server/routes/dashboard.mjs:22](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/dashboard.mjs#L22) |
| `pro-features` — Pro Features | `GET /api/pro-features` | Unresolved | Owner/registration review required |
| `leads` — Leads Engine | `GET /api/leads` | Present | [server/routes/leads.mjs:138](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/leads.mjs#L138) |
| `feedback` — Feedback System | `GET /api/feedback` | Present | [server/routes/feedback.mjs:54](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/feedback.mjs#L54) |
| `account-actions` — Account Actions | `GET /api/account-actions` | Unresolved | Owner/registration review required |
| `ai-dashboard` — AI Dashboard | `GET /api/ai-dashboard` | Unresolved | Owner/registration review required |
| `moods-alt` — Moods API (Alt) | `GET /api/mood` | Present | [server/routes/mood.mjs:26](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/mood.mjs#L26) |

### Admin & System Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `admin-core` — Admin Core | `GET /api/admin` | Present | [server/routes/admin.mjs:1049](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/admin.mjs#L1049) |
| `admin-security` — Security Engine | `GET /api/admin/security` | Present | [server/routes/admin-security.mjs:99](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/admin-security.mjs#L99) |
| `admin-audit` — Audit Logs | `GET /api/admin/audit-logs` | Present | [server/routes/audit-logs.mjs:16](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/audit-logs.mjs#L16) |
| `admin-billing` — Admin Billing | `GET /api/admin/billing` | Present | [server/routes/adminBilling.mjs:130](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/adminBilling.mjs#L130) |
| `admin-publishing` — Admin Publishing | `GET /api/admin/publishing` | Present | [server/routes/admin-publishing.mjs:378](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/admin-publishing.mjs#L378) |
| `admin-social` — Admin Social Studio | `GET /api/admin/social` | Unresolved | Owner/registration review required |
| `admin-enterprise` — Enterprise Social | `GET /api/admin/social/enterprise` | Present | [server/routes/social-enterprise.mjs:650](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/social-enterprise.mjs#L650) |
| `analytics` — Analytics Engine | `GET /api/analytics` | Present | [server/routes/analytics-events.mjs:134](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/analytics-events.mjs#L134) |
| `metrics` — Metrics System | `GET /api/metrics` | Present | [server/routes/metrics.mjs:236](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/metrics.mjs#L236) |
| `soft-launch` — Soft Launch Metrics | `GET /api/admin/soft-launch-metrics` | Unresolved | Owner/registration review required |
| `health-api` — Health Monitor | `GET /api/health` | Present | [server/app.mjs:283](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/app.mjs#L283); [server/routes/health.mjs:33](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/health.mjs#L33) |
| `deployment` — Deployment Readiness | `GET /api/deployment-readiness` | Unresolved | Owner/registration review required |
| `integrations` — Integration Health | `GET /api/health` | Present | [server/app.mjs:283](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/app.mjs#L283); [server/routes/health.mjs:33](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/health.mjs#L33) |
| `object-storage` — Object Storage | `GET /api/uploads` | Present | [server/routes/object-storage.mjs:150](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/object-storage.mjs#L150) |
| `api-core` — Core API | `GET /api/health` | Present | [server/app.mjs:283](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/app.mjs#L283); [server/routes/health.mjs:33](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/health.mjs#L33) |

### Infrastructure & Auth Tools

| Card ID / label | Probe | Static finding | Candidate route owner |
|---|---|---|---|
| `billing` — Billing API | `GET /api/billing` | Present | [server/routes/billing.mjs:77](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/billing.mjs#L77) |
| `webhook` — Webhook Handler | `GET /api/webhooks/health` | Present | [server/routes/webhook.mjs:58](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/webhook.mjs#L58) |
| `email` — Email Service | `GET /api/email` | Present | [server/routes/email.mjs:102](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/email.mjs#L102) |
| `contact` — Contact System | `GET /api/contact` | Present | [server/routes/contact.mjs:52](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/contact.mjs#L52) |
| `auth-github` — GitHub Auth | `GET /api/auth/github` | Unresolved | Owner/registration review required |
| `products` — Products API | `GET /api/products` | Present | [server/routes/products.mjs:20](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/products.mjs#L20) |
| `invites` — Invite System | `GET /api/invites` | Present | [server/routes/invites.mjs:9](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/invites.mjs#L9) |
| `feed` — Feed Generator | `GET /api/feed/feed.xml` | Present | [server/routes/feed.mjs:27](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/feed.mjs#L27) |
| `figma-api` — Figma Integration | `GET /api/figma` | Unresolved | Owner/registration review required |
| `login` — Login Route Availability | `OPTIONS /api/auth/login` | Availability | [server/routes/auth.mjs:212](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/auth.mjs#L212) |
| `user-mgmt` — User Management | `GET /api/user` | Present | [server/routes/user.mjs:498](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/user.mjs#L498) |
| `user-settings` — User Settings | `GET /api/user-settings` | Present | [server/routes/user-settings.mjs:29](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/user-settings.mjs#L29) |
| `uploads` — File Uploads | `GET /api/uploads` | Present | [server/routes/object-storage.mjs:150](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/object-storage.mjs#L150) |
| `metrics-summary` — Metrics Summary | `GET /api/metrics` | Present | [server/routes/metrics.mjs:236](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/metrics.mjs#L236) |
| `social-posts-alt` — Social Posts Feed | `GET /api/social/posts` | Present | [server/routes/social.mjs:14](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/social.mjs#L14) |
| `analytics-events` — Analytics Events | `GET /api/analytics-events` | Unresolved | Owner/registration review required |
| `mfa-auth` — MFA Security | `GET /api/mfa` | Unresolved | Owner/registration review required |
| `canva-oauth` — Canva OAuth | `GET /api/canva-oauth` | Present | [server/routes/canva-oauth.mjs:239](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/canva-oauth.mjs#L239) |
| `rss-feed` — RSS Feed | `GET /api/feed/feed.xml` | Present | [server/routes/feed.mjs:27](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/feed.mjs#L27) |
| `auth-core` — Auth System | `GET /api/auth/user` | Present | [server/routes/auth.mjs:547](https://github.com/TheGenuineLoveProject/MyMentalHealthBuddy/blob/ed35be885b6dd1d99d2a744455c67dbdd2970af1/server/routes/auth.mjs#L547) |

## Limits and completion gates

Route matching follows literal default-router mounts, inspected imported registration helpers, array paths, and simple single-segment parameters. Wildcards, regex routes, Express path patterns, middleware interception, runtime conditionals, and arbitrary dynamic registration are not exhaustively evaluated. The remaining dynamic app GET registration was manually reviewed as a bare-health guard; it does not resolve the unmatched API catalog probes. Static registration can exist while middleware, configuration, or dependencies prevent the expected response. Candidate owners may be shadowed by earlier handlers: direct GET /api/health at app.mjs:283 appears before the mounted health route at health.mjs:33. Listing both candidates is not proof that both execute.

The complete platform remains unqualified. Completion requires a defined feature inventory and evidence for real user/admin journeys, authorization boundaries, clinical safety behavior, persistence, integrations, billing, production startup, rollback, and live deployment identity. The monitor cards cannot substitute for those checks. Separate historical scanner requests, mount-relative logger paths, and deferred admin routes require their own causal review; this report does not treat them as proven compromise or merge them into the login cause.

**Current blocking gate:** return the `RESULT` from `MMHB-Login-Account-Check.mjs` already supplied. The diagnostic checks the selected workspace database read-only; it does not establish production database identity, verify a password, test the limiter, or sign the account in. After that result, select the smallest repair supported by the evidence, qualify it, and verify the actual authenticated flow.

**ETA:** no reliable full-platform completion date can be assigned from the available evidence. This source audit is complete within its stated scope. No new production repair or deployment was performed by this audit.

## Reproducibility fingerprints

| Audit input | SHA-256 |
|---|---|
| `source-contract-inventory.json` | `9bbde9c3ccb91c1ab5de5ba220b1bdf2a2fec173d4e2d8896906e3cb24edff6a` |
| `monitor-response-reproduction.json` | `f8a6abed855c85d6c982abf9a07313768a54d8d38a1bbbe58656bf0e3ee0034a` |
| `verified-source-manifest.json` | `d3fa740c05cdc86b697eb9fcb3e66977c703849c7855968c24f596b82a713299` |
| `client/src/pages/admin/AdminTools.jsx` | `2dd70fd140c676e284a477042e7220dffaa876e9dcb334ebcfd3545dc34d3d34` |
| `client/src/pages/admin/_adminToolsShared.js` | `8f0bfce458055e85a6f176656b2c8f4b5fcf4a47dbc90ef72ba387501bef4a38` |
| `server/app.mjs` | `b45e08aeac03fff78f4bb932b035ada905dad1566298e8b3537957ca553620d7` |
