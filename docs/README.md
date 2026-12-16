# Nexus CBT Engineering Documentation

Nexus CBT is intended to be a bilingual, low bandwidth computer based testing and revision platform for Indian Class 11 and 12 science students preparing for UP Board, JEE Main, JEE Advanced, and NEET. Its distinguishing product loop is to build a syllabus aligned test from a reviewed question bank or guarded AI generation, preserve the attempt through weak connectivity, score and explain the result, evaluate written work, and turn mistakes into a focused revision plan.

The application already implements the core assessment loop. It is not yet a production complete learning platform: the syllabus and exam rules still require official human verification, and operational controls such as durable rate limiting, password recovery, object storage, observability, and end to end testing remain incomplete.

## Documents

- [Product specification](PRODUCT_SPEC.md) defines the users, product boundaries, requirements, acceptance criteria, and current implementation status.
- [High level design](HLD.md) describes the system context, architecture, deployment model, trust boundaries, and target evolution.
- [Low level design](LLD.md) maps the source modules, data model, API contracts, state machines, algorithms, and failure behavior.
- [Enhancement plan](ENHANCEMENT_PLAN.md) prioritizes the work required to move from the current prototype into a dependable student product.
- [Deployment guide](DEPLOY.md) contains the existing local and hosted deployment instructions.

## Current State At A Glance

| Area | State | Notes |
|---|---|---|
| Test builder | Implemented | Single subject tests, chapter and topic selection, pattern, type, source, difficulty, count, timer, and language controls |
| Question supply | Implemented with launch risk | Verified bank first, then AI generation and independent verification; newly generated questions are served before teacher approval |
| Attempt runner | Implemented | NTA style navigation, timers, objective and written responses, offline local persistence, retrying sync, and automatic submit |
| Attempt synchronization | Version checked and database covered | Clearing writes SQL null; stale versions are rejected and students choose which device's pending changes to keep; CI runs ownership and transaction checks on PostgreSQL |
| Objective scoring | Implemented | Pattern driven marking, partial credit, bonus questions, immutable result snapshots, and breakdowns |
| Written evaluation | Implemented with human oversight | Typed or photographed responses, transcription confirmation, stepwise AI estimated marks, confidence, and recheck queue |
| Results and revision insights | Implemented | Full review, mistake tags, rule based fallback, cached AI guidance, seven day plan, and focused test links |
| Student identity | Implemented with gaps | Guest first, email and password upgrade, guest data merge, session versioning, shared database login throttles; no password reset or email verification |
| Admin operations | Implemented | Question review, PYQ import, rechecks, glossary, syllabus revisions, and usage reporting |
| Dashboard | Real submitted history and active attempt | Streaks, subject practice, weaknesses, recommendations, recent results, and progress use submitted attempts; active work is server-backed with an offline local fallback; scheduled tests are empty until scheduling exists |
| Bilingual and PWA | Implemented foundation | English, Hindi, both modes, install manifest, shell caching, and attempt specific offline persistence |
| Quality gates | CI baseline implemented | Generated Next types, focused scripts, clean PostgreSQL migrations and API integration checks, and production build run in CI; browser journeys, accessibility, load and failure-injection tests remain |

## Recommended Starting Point

Treat the next release as a production foundation release. Verify synchronization against a running database and in a browser, officially validate the syllabus and exam rules, and add operational safety around authentication, LLM usage, uploads, and monitoring. The ordered work is in [Enhancement plan](ENHANCEMENT_PLAN.md).
