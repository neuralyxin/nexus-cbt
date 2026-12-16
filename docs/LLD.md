# Nexus CBT Low Level Design

## 1 Implementation Baseline

The codebase uses TypeScript 5.9, Next.js 16 App Router, React 19, Prisma 6, PostgreSQL, Zod 4, Tailwind CSS 4, Radix UI primitives, next intl translation helpers, and KaTeX. Pages are server components by default and hand control to client components for browser state and interaction. APIs are Next.js Route Handlers using Web `Request` and `Response` objects.

The design below documents the implementation as of 16 December 2026. Proposed changes are explicitly labelled.

### Dashboard data

`useDashboard` fetches real aggregates for both streams so stream switching does not require another request. Submitted results provide chapter accuracy, timing, streaks, and recent score summaries; graded written evaluations overlay the immutable objective snapshot at read time; mistake labels are aggregated over the last 30 days. Recommendations come from the lowest-accuracy practiced chapters. The dashboard API also returns the latest owned in-progress attempt for cross-device continuation. A same-device local storage hint is used only when the API is unavailable. Upcoming tests are empty until a scheduling model exists, and profile/focus preferences remain device-local.

## 2 Source Module Map

```text
src/app                 Page shells and API Route Handlers
src/components/admin    Admin login and six operational tabs
src/components/auth     Student sign in and account management
src/components/builder  Test configuration and generation progress
src/components/dashboard Dashboard composition and cards
src/components/results  Score, review, written evaluation, and insights
src/components/test     Attempt UI, palette, written input, submit dialog
src/components/ui       Shared presentation primitives
src/data                Syllabus seed, exam patterns, glossary seed
src/lib/offline         IndexedDB attempt and photo synchronization
src/lib/server          Database, identity, generation, evaluation, insights
src/lib/i18n            English and Hindi UI messages
prisma                  Schema and migrations
scripts                 Focused executable tests
public                  PWA manifest, service worker, and icons
```

## 3 Domain Types And Validation

### TestConfig

`src/lib/test-config.ts` is shared by the builder and generation endpoint.

| Field | Constraint |
|---|---|
| `stream` | `PCM` or `PCB` |
| `classes` | One or both of 11 and 12 |
| `subject` | Physics, chemistry, maths, or biology |
| `selection` | 1 to 30 chapters, optional topic identifiers |
| `pattern` | UP Board, JEE Main, JEE Advanced, or NEET |
| `types` | One or more supported question types |
| `source` | AI, PYQ, or mix |
| `difficulty` | Easy, medium, hard, or adaptive |
| `count` | 1 to 90 |
| `timer` | Disabled, or 60 to 14400 seconds |
| `language` | English, Hindi, or both |

Zod validates shape. `validateConfig` additionally checks stream and subject compatibility, pattern question types, chapter ownership, class scope, topic existence, and the prohibition on written PYQs.

### Question records

`GeneratedQuestionSchema` validates bilingual content, NCERT reference, type, options, key, solution, marking scheme, concepts, and exam tags. It applies type specific rules:

- Written questions have no options and require a positive stepwise marking scheme.
- Numerical questions have no options and require a finite numeric key.
- MCQ family questions require exactly A through D and rationales for every option.
- Single answer types require one key; multiple answer types require at least two distinct keys.

`PublicQuestion` removes the key, solution, rationales, concepts, full PYQ metadata, and marking scheme. It exposes only a computed written maximum.

### Answer records

The canonical response union is:

```text
options: { kind: options, ids: A to D array }
number:  { kind: number, value: string }
written: { kind: written, text: string, photoIds: string array }
```

Palette state is derived from response presence, visited state, and marked state rather than stored independently on the client.

## 4 Relational Data Model

| Model | Purpose | Important constraints |
|---|---|---|
| `User` | Guest or account identity | Unique optional email; session version |
| `Question` | Reusable bank item | Unique normalized content hash; indexed scope fields |
| `Test` | Immutable configuration and pattern | Owned by user |
| `TestQuestion` | Ordered test membership | Unique test and position |
| `Attempt` | Mutable attempt lifecycle | Status, timer, version, result snapshot |
| `Answer` | Per question response | Unique attempt and question |
| `Upload` | Written answer image | Indexed by attempt and question |
| `UsageLog` | LLM and request accounting | Indexed by user and time |
| `Flag` | Student content report | Unique user, question, and reason |
| `Insight` | Cached plan for one attempt | Unique attempt |
| `Evaluation` | Written transcript and grade | Unique attempt and question; grade count and recheck state |
| `GlossaryTerm` | Bilingual prompt terminology | Unique subject and English term |
| `SyllabusVersion` | Versioned syllabus document | Unique version; one intended active revision |

### Lifecycle relationships

- Deleting a user cascades through tests, attempts, usage, flags, and insights.
- Deleting a test cascades through membership and attempts.
- Deleting an attempt cascades through answers, uploads, evaluations, and its insight; flags retain a nullable attempt reference.
- A question cannot be removed while referenced by a test. The admin endpoint checks the test membership count and returns `409 in_use`, preserving historical results.

## 5 State Machines

### Attempt state

```mermaid
stateDiagram-v2
    [*] --> in_progress: Test generation creates attempt
    in_progress --> in_progress: Begin once and synchronize answers
    in_progress --> submitted: Student submit
    in_progress --> submitted: Deadline plus grace expires
    submitted --> submitted: Repeated submit or result reads
```

`startedAt` is separate from creation so generation time never consumes test time. `remainingSec` exists in the schema but the active clock implementation derives the deadline from `startedAt` and test duration.

### Client synchronization state

```mermaid
stateDiagram-v2
    [*] --> saved
    saved --> saving: Dirty answer or index after debounce
    saving --> saved: Server confirms
    saving --> offline: Network failure
    saving --> error: Retriable or terminal response
    offline --> saving: Browser online event
    error --> saving: Backoff retry or new change
```

### Evaluation state

```mermaid
stateDiagram-v2
    [*] --> transcribed: Prepare transcript
    transcribed --> graded: Student confirms text and requests grade
    graded --> graded: Edit and grade again up to limit
    graded --> requested: Request human recheck
    requested --> resolved: Admin sets final marks and note
    requested --> graded: Student runs a fresh allowed grade
```

## 6 Question Generation Algorithm

1. Validate the request with Zod and domain checks.
2. Enforce a generation request rate limit and record a zero token request event.
3. Create `Test` and `Attempt`, then emit the NDJSON start event.
4. Plan slots round robin across selected chapters and types. Adaptive difficulty currently repeats a fixed 30 percent easy, 50 percent medium, 20 percent hard mix.
5. Query up to 600 recent verified bank candidates, exclude questions previously assigned to the user and dropped PYQs, then randomly shuffle.
6. Fill exact chapter, type, difficulty, and optional topic matches.
7. For non PYQ shortfall, group equal slots and generate batches of two for at most three rounds.
8. Reject malformed schema, wrong type, solution self correction, English and Hindi number mismatches, and stems with Jaccard similarity of at least 0.8 to recent chapter inventory.
9. Send each surviving question to a verifier without exposing the stored key as an instruction to agree.
10. For numerical questions, compare tolerance and recompute a safe arithmetic expression when available. For MCQs, normalize and compare keys and defensible answers. For written questions, require a positive solution correctness verdict.
11. Store accepted items as `ai_generated` and `unverified`, link them to the test, and stream public projections.
12. Return a shorter test if verification or provider limits prevent completion.

Concurrency is limited to four verification calls. Model generation batches are sequential so streaming and cost behavior remain predictable.

## 7 Attempt Persistence Algorithm

`useAttempt` uses local first recovery:

1. Load the attempt from IndexedDB and render immediately if available.
2. Fetch the server snapshot.
3. Merge server answers only when the corresponding local question is not dirty.
4. Compute server to device clock skew.
5. Begin the clock once if `startedAt` is null.
6. Persist every local mutation and mark its question dirty.
7. After 700 ms, send only dirty answers and the current index.
8. Capture each sent record's local update timestamp. If it changes while the request is in flight, keep it dirty.
9. Retry after 2 seconds with exponential backoff up to 30 seconds.
10. Flush on reconnect, page hide, and page close using `keepalive` where possible.
11. On submit, first confirm all dirty data, then lock the attempt. If offline, retain `submitRequested` and retry on reconnect.

The API filters answer identifiers against questions actually present in the test. A synchronization transaction increments the attempt version and upserts accepted answers.

Synchronization correctness:

- Explicit response clears map to `Prisma.DbNull`; the database integration check writes and clears option, numerical, and written responses before confirming the final score.
- Each sync compares the client's version and writes answers in the same transaction. A stale writer receives the current snapshot and must resolve the conflict in the UI. Submit uses the same compare value, so a concurrent update cannot be silently submitted over.
- `scripts/test-attempt-db.mjs` covers ownership, same-version concurrent writes, explicit clears, stale submit, duplicate submission, scoring, dashboard isolation, and durable throttling against a disposable local database.

## 8 Scoring Algorithm

- Scoring receives questions, responses, per type marking rules, and per type target times.
- Empty responses are skipped.
- Single choice and assertion reason require exactly one matching option.
- Multiple choice rejects any wrong option, grants full credit for the full key, and grants configured per option partial credit only when no wrong option was chosen.
- Numerical values use relative and absolute tolerance through the safe math helpers.
- Attempted bonus questions receive full credit.
- Written responses remain pending until an evaluation is overlaid.
- Every question records marks, maximum, time, target, marked state, and a fast wrong flag when wrong within 35 percent of target time.
- Aggregates are built by subject, chapter, and topic using attempted only accuracy.
- The stored result contains the marking rules used and is written once.

Written evaluations do not mutate the stored objective snapshot. `applyEvaluations` clones and overlays only questions still pending, making repeated application a no op.

## 9 Written Evaluation Algorithm

### Transcript preparation

- Verify ownership, submitted attempt, written type, and response presence.
- Load at most three images.
- Send one image per vision request and request literal transcription plus diagram and highlighting observations.
- Combine typed and image text and cap the saved transcript at 8000 characters.
- Save `transcribed` state under the unique attempt and question key.

### Grading

- Require the previously prepared transcript and a nonempty marking scheme.
- Limit each answer to three grades.
- Short transcripts receive deterministic zero mark feedback without a model call.
- Request exactly one model entry per marking step, plus presentation and confidence.
- Reconcile by server owned step index; round to 0.5 and clamp between zero and the step maximum.
- Cap confidence for photo based or very short transcripts.
- Detect instructions addressed to the examiner, lower confidence, and append a disclosure.
- Save marks, steps, missing indices, presentation, feedback, model, and incremented grade count.
- Delete cached attempt insight so the next read reflects the new marks.

## 10 Insight Algorithm

The insight service gathers chapter facts from the current attempt, past results, missed concepts, mistake labels, syllabus data, and speed. It first produces a complete rules based result:

- Strengths require at least 60 percent attempted accuracy.
- Focus areas exclude strengths and prioritize low accuracy, then skips.
- Evidence includes correct and attempted counts, skips, speed, earlier chapter performance, and dominant mistake labels.
- Each focus area receives a concrete NCERT reference and a 10 or 15 question action.
- A seven day plan alternates revision and focused tests and ends with a retest.

The optional AI layer may replace `whatToRevise` and plan wording. Zod shape checks, allowed chapter identifiers, exact seven days, and a generic phrase denylist guard the result. Any limit or provider failure returns the rules version. A unique `Insight` record caches the winner.

## 11 API Contracts

Identity scoped student APIs resolve or create a guest identity. JSON identity responses are `no-store` and may set the new guest cookie. The syllabus and bank availability endpoints are public and do not create an identity.

### Student identity

| Method and path | Purpose | Notable responses |
|---|---|---|
| `GET /api/auth/me` | Return account metadata or guest state | Never returns password data |
| `POST /api/auth/signup` | Claim current guest as an account | 400 validation, 409 email taken |
| `POST /api/auth/login` | Authenticate and merge current pure guest | 401 credentials, 429 locked |
| `POST /api/auth/logout` | Clear this device cookie | Always creates a future fresh guest |
| `POST /api/auth/password` | Change password and revoke other devices | 401 guest, 403 wrong current password |

### Syllabus, inventory, and test creation

| Method and path | Purpose | Contract |
|---|---|---|
| `GET /api/syllabus` | Active syllabus with built in fallback | `{ version, chapters }` |
| `GET /api/bank/availability` | Count verified usable PYQs | Optional subject query |
| `POST /api/tests/generate` | Create and stream a test | NDJSON `start`, `progress`, `question`, `notice`, `error`, `complete` events |

### Attempt lifecycle

| Method and path | Purpose | Contract |
|---|---|---|
| `GET /api/attempts/active` | Latest open attempt | `{ attempt: null or summary }` |
| `GET /api/attempts/recent` | Five latest stored results | Dashboard summary only |
| `GET /api/attempts/:id` | Resume snapshot without keys | 404 not owned |
| `POST /api/attempts/:id/begin` | Idempotently set start time | Server time returned |
| `PUT /api/attempts/:id/sync` | Version-checked transactional answer upserts | 409 submitted, expired, or stale version with current snapshot |
| `POST /api/attempts/:id/submit` | Lock and attempt immediate scoring | Repeated call is safe |
| `GET /api/attempts/:id/results` | Score and full post submission review | 409 while in progress |
| `PUT /api/attempts/:id/mistakes` | Set or clear mistake type | Validated fixed vocabulary |
| `GET /api/mistakes/summary` | Thirty day mistake totals | Dashboard aggregate |
| `POST /api/questions/:id/flag` | Report question problem | Reason and optional note |
| `GET /api/attempts/:id/insights` | Cached rules or AI plan | Submitted attempts only |

### Upload and written evaluation

| Method and path | Purpose | Limits |
|---|---|---|
| `POST /api/attempts/:id/uploads` | Store a page under client selected identifier | JPEG, PNG, or WebP; 1.5 MB; three per question |
| `GET /api/attempts/:id/uploads?u=` | Read an owned upload | Owner only |
| `DELETE /api/attempts/:id/uploads?u=` | Delete an owned upload | Owner only |
| `POST /api/attempts/:id/written/:questionId/transcribe` | Prepare transcript | Submitted written answer only |
| `POST /api/attempts/:id/written/:questionId/grade` | Grade confirmed transcript | 20000 request limit, 8000 service limit, three grades |
| `POST /api/attempts/:id/written/:questionId/recheck` | Request human review | Optional note up to 500 characters |

### Administration

| Method and path | Purpose |
|---|---|
| `GET /api/admin/session` | Report enabled and authenticated state |
| `POST /api/admin/login` and `/logout` | Shared token session lifecycle |
| `GET /api/admin/queue` | Paginated unverified and flagged content |
| `POST /api/admin/questions/:id` | Verify, flag, dismiss reports, or delete |
| `POST /api/admin/pyq/import` | Dry run or import 1 to 200 rows; at most 8 with AI help |
| `GET /api/admin/rechecks` | Requested written rechecks |
| `POST /api/admin/rechecks/:id` | Resolve marks and note |
| `GET POST /api/admin/glossary` | List or add terms |
| `PUT DELETE /api/admin/glossary/:id` | Edit or remove term |
| `GET POST /api/admin/syllabus` | List state or save inactive revision |
| `GET /api/admin/syllabus/:id` | Load one revision |
| `POST /api/admin/syllabus/:id/activate` | Publish or roll back to revision |
| `GET /api/admin/usage` | Costs, bank counts, backlogs, and seven day activity |

## 12 Identity And Session Details

### Student cookie

- Name: `nexus_uid`.
- Guest payload: user identifier.
- Account payload: user identifier and session version.
- Signature: HMAC SHA 256 with `SESSION_SECRET`.
- Attributes: HttpOnly, SameSite Lax, one year, Secure in production.

### Password handling

- scrypt N 32768, r 8, p 1, 64 byte output, random 16 byte salt.
- Passwords are normalized with NFKC before derivation.
- Length is 8 to 128; a small denylist and repeated character rule reject obvious passwords.
- Unknown accounts burn equivalent scrypt time to reduce enumeration timing.

### Admin cookie

- Name: `nexus_admin`.
- Payload: expiry timestamp signed with a separate HMAC namespace.
- Attributes: HttpOnly, SameSite Strict, eight hours, Secure in production.

Student login and admin failure limits use SHA-256 keyed PostgreSQL counters with atomic increments and expiry windows, so separate app instances share state. Expired rows need periodic cleanup. Generation request limits derive from persisted usage events. Model cost caps still check recorded usage before a call rather than reserving projected cost atomically.

## 13 Environment Configuration

| Variable | Required behavior |
|---|---|
| `DATABASE_URL` | Runtime PostgreSQL connection |
| `DIRECT_URL` | Direct migration connection used by Prisma schema |
| `SESSION_SECRET` | At least 32 characters |
| `LLM_PROVIDER` | `groq`, `anthropic`, or `mock` |
| `LLM_API_KEY` | Required for a non mock provider |
| `LLM_BASE_URL` | Optional provider or proxy override |
| `LLM_MODEL` | Generation, grading, and insights model |
| `LLM_VERIFY_MODEL` | Independent solver model |
| `LLM_VISION_MODEL` | Handwriting model |
| `LLM_PRICE_*` | Input and output USD per million tokens by role |
| `DAILY_COST_CAP_USD_PER_USER` | Positive per user cap |
| `DAILY_COST_CAP_USD_GLOBAL` | Positive global cap |
| `GENERATE_RATE_PER_HOUR` | Positive request count |
| `ADMIN_TOKEN` | Optional; at least 20 characters when enabled |

No server secret uses a `NEXT_PUBLIC_` prefix.

## 14 PWA And Client Storage

The service worker uses network first for navigation and cache first for Next static assets and common static files. It never caches `/api` requests. The attempt hook implements its own offline protocol because generic request caching cannot safely reconcile mutable answers.

| Storage | Keys or stores | Authority |
|---|---|---|
| Local storage | Language, profile, same device active attempt, focus and countdown UI data | Non authoritative |
| IndexedDB `attempts` | Full public test snapshot, answers, dirty set, clock data, submit request | Recoverable client working copy |
| IndexedDB `photos` | Compressed blobs and upload confirmation | Pending upload queue |
| PostgreSQL | All server accepted assessment state | Authoritative |

## 15 Error And Degradation Semantics

- Invalid configuration fails before a test is created.
- A model or verification limit after creation yields an error event and a complete event containing any ready questions.
- Provider details are logged server side; students receive generic messages.
- Rules based insights replace failed AI guidance.
- Photo transcription failure falls back to typed text when available.
- Result scoring failure during submission does not undo submission; the first results read retries it.
- Syllabus database failure serves the built in seed.
- IndexedDB unavailability degrades to direct server sync.

## 16 Existing Automated Checks

`npm test` runs focused checks for scoring and written overlay, CSV parsing, glossary validation, syllabus version safety, password hashing, response clearing, PYQ eligibility, and dashboard calculations.

- 17 scoring and written overlay checks.
- 3 CSV parsing checks.
- 4 glossary checks.
- 9 syllabus version safety checks.
- 7 password hashing checks.

`npm run typecheck` runs `next typegen` before TypeScript. `.github/workflows/ci.yml` runs generated types, unit checks, a clean PostgreSQL migration plus database integration script, and a production build. Browser end to end, accessibility, service worker, handwriting benchmark, migration restore, and load tests remain release tasks.

## 17 Extension Rules

- Read the bundled Next.js 16 guide under `node_modules/next/dist/docs` before changing App Router behavior.
- Add new request shapes to shared Zod schemas rather than duplicating client and server validation.
- Do not expose the stored `Question` object to attempt clients; extend `PublicQuestion` deliberately.
- Keep scoring pure and snapshot all rules required to reproduce a score.
- Make mutating endpoints retry safe before calling them from an offline queue.
- Use stable syllabus identifiers and retire referenced content instead of deleting it.
- Treat every model field as untrusted and enforce identifiers, limits, marks, provenance, and ownership in code.
- Add an integration test for every new transaction, uniqueness based idempotency rule, and ownership boundary.
