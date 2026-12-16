# Nexus CBT High Level Design

## 1 Architecture Summary

Nexus CBT is a modular monolith built with the Next.js App Router. The browser hosts an interactive bilingual PWA and an offline attempt store. Next.js Route Handlers provide the application API and orchestration layer. PostgreSQL is the authoritative store through Prisma. External language models generate and verify questions, transcribe handwriting, estimate written marks, and refine revision guidance.

This shape is appropriate for the current product size. The first scaling boundary should be asynchronous AI and media work, not a broad microservice split. The remaining architecture work is content governance, atomic cost reservations, media privacy, monitoring, and fuller automated quality gates.

## 2 System Context

```mermaid
flowchart LR
    Student[Student browser or installed PWA]
    Reviewer[Content reviewer or operator]
    App[Nexus CBT Next.js application]
    DB[(PostgreSQL)]
    LLM[LLM provider]

    Student -->|HTTPS pages APIs NDJSON uploads| App
    Reviewer -->|HTTPS admin session and actions| App
    App -->|Prisma queries and transactions| DB
    App -->|Generation verification vision grading insights| LLM
```

### External actors and systems

| Actor or system | Responsibility |
|---|---|
| Student | Builds and takes tests, reviews results, classifies mistakes, requests rechecks |
| Reviewer | Controls question quality, imports PYQs, resolves rechecks, maintains syllabus and glossary |
| Next.js application | UI delivery, identity, validation, orchestration, scoring, moderation, and cost controls |
| PostgreSQL | Durable identity, bank, tests, attempts, evaluations, insights, versions, and usage data |
| LLM provider | Bounded content generation, independent solving, vision transcription, grading, and coaching text |

## 3 Logical Containers

```mermaid
flowchart TB
    subgraph Browser
        UI[React client UI]
        SW[Service worker shell cache]
        IDB[(IndexedDB attempts and photos)]
        LS[(Local storage preferences and active attempt)]
    end

    subgraph NextApplication[Next.js modular monolith]
        Pages[Server page shells and client boundaries]
        API[Route Handlers]
        Domain[Domain services]
        Guard[Identity admin validation and limits]
        LLMAdapter[LLM provider adapter]
    end

    DB[(PostgreSQL via Prisma)]
    Models[Groq Anthropic or mock provider]

    UI <--> API
    UI <--> IDB
    UI <--> LS
    SW --> UI
    Pages --> UI
    API --> Guard
    API --> Domain
    Domain --> DB
    Domain --> LLMAdapter
    LLMAdapter --> Models
```

## 4 Major Components

| Component | Current responsibility | Primary location |
|---|---|---|
| Dashboard | Profile onboarding, submitted-attempt aggregates, active attempt continuation, and entry to tests | `src/components/dashboard`, `src/app/api/dashboard/route.ts` |
| Test builder | Validated single subject test configuration and streamed generation UI | `src/components/builder` |
| Attempt runner | Question interaction, timer, palette, autosave, and submit | `src/components/test`, `src/lib/offline` |
| Results | Score summary, review, mistake tags, reports, written evaluation, insights | `src/components/results` |
| Student identity | Guest cookie, account upgrade, login, merge, and password change | `src/lib/server/identity.ts`, `auth.ts` |
| Question pipeline | Bank matching, generation, validation, verification, persistence, and streaming | `src/lib/server/generate.ts` |
| Scoring | Pure objective scoring and written mark overlay | `src/lib/scoring.ts` |
| Written evaluation | Photo transcription, transcript confirmation, stepwise grading, and recheck | `src/lib/server/evaluation.ts` |
| Insights | Evidence gathering, deterministic plan, bounded AI refinement, and cache | `src/lib/server/insights.ts` |
| Content administration | Question moderation, PYQ import, syllabus, glossary, rechecks, usage | `src/components/admin`, `src/app/api/admin` |
| Content reference data | Syllabus seed, exam patterns, glossary, bilingual strings | `src/data`, `src/lib/i18n` |

## 5 Deployment Topology

The documented deployment is a Vercel hosted Next.js application with Neon PostgreSQL. The application requires pooled and direct database connection strings, a cookie signing secret, provider and model configuration, model prices and caps, a generation limit, and an optional admin token.

```mermaid
flowchart LR
    Device[Student device]
    Edge[Vercel routing and TLS]
    Fn[Next.js serverless functions]
    Neon[(Neon PostgreSQL)]
    Provider[External LLM API]

    Device --> Edge --> Fn
    Fn --> Neon
    Fn --> Provider
```

Current long operations declare a 60 second maximum duration. Generation streams NDJSON during that window. This topology can return a partial test when model throughput or verification cannot complete the requested count.

## 6 Core Data Flows

### 6.1 Test generation

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Generate API
    participant D as PostgreSQL
    participant M as LLM provider

    B->>A: POST validated TestConfig
    A->>D: Create Test and Attempt
    A-->>B: start event with identifiers
    A->>D: Find unseen verified bank matches
    D-->>A: Candidate questions
    A-->>B: question and progress events
    loop Remaining slots in small batches
        A->>M: Generate bilingual questions
        A->>A: Schema scope number and duplicate checks
        A->>M: Independently solve without key
        A->>A: Compare solver result and safe arithmetic
        A->>D: Store accepted question as unverified
        A->>D: Link question to test position
        A-->>B: question and progress events
    end
    A-->>B: complete or verified partial notice
```

Key invariant: the model cannot set provenance, status, user, test, or question identifier. The server supplies those fields.

### 6.2 Offline attempt and synchronization

```mermaid
sequenceDiagram
    participant B as Browser UI
    participant I as IndexedDB
    participant A as Attempt API
    participant D as PostgreSQL

    B->>I: Load local snapshot first
    B->>A: GET attempt snapshot
    A->>D: Load owned attempt and public questions
    A-->>B: Server answers time and state
    B->>B: Merge server state with unsynced local changes winning
    B->>I: Persist each local change
    B->>A: PUT changed answers after debounce
    A->>D: Transactional upserts and attempt version increment
    A-->>B: Saved version
    B->>I: Clear confirmed dirty markers
    B->>A: POST submit after all changes are confirmed
```

The device copy provides availability; PostgreSQL provides authority. The server closes an overdue attempt even if a hidden tab failed to submit it.

### 6.3 Submission, review, and written grading

```mermaid
flowchart LR
    Submit[Lock attempt] --> Snapshot[Create immutable objective result snapshot]
    Snapshot --> Review[Expose answer keys and solutions]
    Review --> Tags[Mistake tags and reports]
    Review --> Transcript[Transcribe typed and photo answer]
    Transcript --> Confirm[Student confirms transcript]
    Confirm --> Grade[Stepwise AI estimated grade]
    Grade --> Overlay[Overlay written marks at read time]
    Overlay --> Invalidate[Invalidate cached insights]
    Invalidate --> Plan[Rules or AI revision plan]
    Grade --> Recheck[Optional human recheck queue]
```

## 7 Data Architecture

The relational model centers on four aggregates:

- Identity aggregate: `User`, `UsageLog`.
- Content aggregate: `Question`, `GlossaryTerm`, `SyllabusVersion`.
- Assessment aggregate: `Test`, `TestQuestion`, `Attempt`, `Answer`, `Upload`.
- Feedback aggregate: `Flag`, `Evaluation`, `Insight`.

JSON columns store versionable domain snapshots such as test configuration, bilingual question content, results, marking schemes, observations, and insight documents. Strong relational fields enforce ownership and lifecycle. Result JSON deliberately snapshots the marking rules so historical scores remain stable.

PostgreSQL is authoritative for server visible state. IndexedDB contains a recoverable working copy of active attempts and pending photos. Local storage contains nonauthoritative UI preferences and a same-device dashboard continue fallback for network outages. Dashboard aggregates derive from submitted attempt snapshots and graded evaluation overlays; scheduled tests remain empty until a scheduling model exists.

## 8 Security And Trust Boundaries

### Student boundary

- A signed HttpOnly cookie identifies a guest or account.
- Account cookies include a session version, allowing password change to revoke other devices.
- Queries for tests, attempts, uploads, flags, evaluations, and insights are scoped by `userId`.
- Mid test APIs return `PublicQuestion`, which excludes keys, solutions, rationales, and marking schemes.

### Admin boundary

- The admin panel is absent when no token is configured.
- A valid shared token creates an eight hour HttpOnly SameSite Strict session.
- Current administration is a single shared role with no named actor or audit history.

### Model boundary

- Model replies are untrusted data and are schema parsed.
- Server code assigns provenance, status, identity, cost, identifiers, scope, and mark limits.
- Independent verification, numerical recomputation, allowlisted identifiers, and generic advice rejection constrain model output.
- Student written content is explicitly delimited and prompt injection phrases reduce confidence and produce a warning.

### Sensitive data

- Password hashes, API keys, admin token, answer keys during attempts, student answer photos, transcripts, and recheck notes require restricted access.
- Photos currently reside as bytes in PostgreSQL. This is simple but creates database growth, backup, and privacy pressure.

## 9 Reliability And Consistency

| Concern | Current design |
|---|---|
| Duplicate begin | Conditional update makes start idempotent |
| Duplicate answer sync | Idempotent upsert guarded by a version compare in the same transaction; stale clients receive a conflict snapshot |
| In flight edits | Client retains records changed after a request began |
| Duplicate result creation | Conditional write preserves the first score snapshot |
| Duplicate insight creation | In process promise sharing plus database unique constraint |
| Duplicate photo upload | Client chosen identifier and create conflict handling |
| Timer authority | Server start time and deadline with two minute grace |
| Model outage | Partial question set, saved answers, deterministic insight fallback |
| Cost pressure | Database-backed per-user/global daily checks plus usage records; check and call are not an atomic reservation, so concurrent calls may exceed caps |

Login and admin failure limits are stored in hashed-key PostgreSQL counters and work across app instances. Remaining consistency limitations include check-then-call LLM cost caps, and database-backed expiry cleanup for old rate limit rows is not yet scheduled. Transaction and ownership coverage runs in CI against a clean PostgreSQL service; browser, load, and failure-injection coverage remains open.

## 10 Scalability Strategy

### Current stage

Keep the modular monolith. Improve indexes and aggregate queries, prewarm a verified bank, and avoid unnecessary model calls.

### First extraction boundary

Move generation, handwriting transcription, grading, and insight refinement to a durable job queue when synchronous 60 second functions become unreliable. The web application should create jobs, stream or poll status, and continue serving banked tests without the worker.

### Media boundary

Move answer images to private object storage with short lived signed access. Keep only storage keys, MIME metadata, sizes, hashes, and retention state in PostgreSQL.

### Analytics boundary

Start with derived SQL aggregates and scheduled materialization. Introduce a separate analytics store only when production query volume justifies it.

## 11 Target Architecture Changes

```mermaid
flowchart LR
    Web[Next.js web and API]
    DB[(PostgreSQL)]
    Queue[(Durable job queue)]
    Worker[AI and media worker]
    Store[(Private object storage)]
    LLM[LLM providers]
    Obs[Logs metrics and traces]

    Web --> DB
    Web --> Queue
    Web --> Store
    Queue --> Worker
    Worker --> DB
    Worker --> Store
    Worker --> LLM
    Web --> Obs
    Worker --> Obs
```

This is a staged target, not a prerequisite for replacing the demo dashboard. The immediate release can remain a single deployment if it adds durable limits, monitoring, and tested recovery.

## 12 Architecture Decisions To Preserve

- Keep scoring as a pure module with marking rules passed as data.
- Keep a public question projection separate from the stored question.
- Keep PYQ provenance server controlled and admin sourced.
- Keep immutable objective result snapshots and overlay written evaluations.
- Keep deterministic insight generation as a no model fallback.
- Keep stable syllabus identifiers and retire rather than delete referenced items.
- Keep offline attempt persistence separate from generic service worker caching.

## 13 Known Architecture Risks

- Dashboard aggregates depend on reading all submitted result snapshots and may need materialization as history grows.
- Newly generated content is independently checked but can reach a student before human approval.
- PYQ selection is constrained to the selected exam metadata, but annual rule sets still lack reviewer and effective-date provenance.
- The builder cannot model full multi subject exam sections.
- Shared admin credentials provide no individual accountability.
- LLM cost checks can overshoot under concurrent calls until atomic reservations are implemented.
- Process local login and admin controls, plus non atomic generation and cost checks, weaken under serverless concurrency.
- Relational binary photo storage will not scale economically.
- Guest users and abandoned generated tests have no documented cleanup policy.
- The repository lacks integration, end to end, load, and failure injection coverage.
