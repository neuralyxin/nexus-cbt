# Nexus CBT Enhancement Plan

## 1 Outcome

The next phase should turn Nexus CBT from a strong assessment prototype into a trustworthy student product. The recommended order is to establish a clean engineering baseline, replace demo claims with real data, validate academic content, and then harden operations. New engagement features should follow those foundations.

## 2 Priority Model

- P0 blocks a responsible student launch.
- P1 completes the intended core learning loop.
- P2 improves scale, institutions, and long term differentiation.

## 3 P0 Production Foundation

### P0 1 Deterministic build and quality gates

Status: the typecheck command, focused unit scripts, disposable PostgreSQL integration harness, fresh migration run, and build are wired into `.github/workflows/ci.yml`. Browser journeys, accessibility automation, restore checks, and wider API coverage remain open.

Work:

- ~~Fix answer clearing so an explicit null removes the stored response, then add regression coverage for every response kind.~~ Done: `Prisma.DbNull` plus disposable PostgreSQL integration coverage for options, numbers, and written answers.
- ~~Define attempt concurrency semantics and use the existing version as an actual compare value or replace it with per answer conflict metadata.~~ Done: version compare and answer writes share one transaction; clients resolve returned conflict snapshots.
- ~~Change the typecheck workflow to generate Next route types before `tsc --noEmit`.~~ Done: `npm run typecheck` calls `next typegen` first.
- ~~Ensure all platform packages are installed in CI and do not rely on a runtime download.~~ Done: CI uses `npm ci` and runs without a runtime dependency download.
- Add a test database workflow that applies every migration from empty and validates rollback or restore procedures. CI applies all migrations from empty; restore procedure validation remains open.
- Add broader API integration tests for generation setup, results, uploads, moderation, and concurrent idempotency. Existing database coverage handles identity ownership, synchronization, submit, clears, scoring, dashboard isolation, and durable rate limits.
- Add Playwright journeys for guest test, account upgrade, offline resume, timed expiry, written evaluation, recheck, and admin review.
- Add accessibility checks for the builder, attempt, results, authentication, and admin screens.

Done when:

- One CI command runs formatting or linting, generated types, TypeScript, unit tests, integration tests, build, and critical browser journeys from a clean checkout.
- CI has no network download during the test command beyond dependency installation.
- A saved answer can be cleared, synchronized, reloaded, and submitted without receiving marks; a stale device cannot silently overwrite a newer response under the chosen policy.

### P0 2 Replace the demo dashboard

Status: the submitted-history aggregates, recommendations, active-attempt continuation, and truthful upcoming-test empty state are implemented. Cross-device profile persistence and a real scheduling model remain open.

Work:

- Add a server persisted study profile or explicitly keep preferences device local with clear product language.
- Derive subject accuracy, chapters practised, chapter weakness, speed, actions, streak, and achievements from submitted attempts.
- Use `/api/attempts/active` instead of only local storage so account users can continue on another device.
- Replace fake upcoming tests with an empty state until a real scheduling model exists.
- Remove the catch all placeholder links or route every dashboard action to a working feature.

Done when:

- A new user sees truthful empty states.
- Every displayed number can be traced to stored user activity.
- No mock module is imported by a production route.

### P0 3 Academic content release process

Work:

- Have qualified reviewers validate the syllabus seed against the current official UPMSP and NTA sources.
- Confirm exam marking, question types, counts, section rules, and timing for the release year.
- Add source document, effective dates, reviewer, and approval state to syllabus and exam pattern revisions.
- Filter PYQs by selected exam metadata and applicable pattern.
- Decide whether unverified generated questions can be served. The safer default is a reviewed warm bank for launch.
- Build content quality metrics: generation acceptance, verifier disagreement, student flag rate, and reviewer rejection rate.

Done when:

- Every active rule set has a named source, effective version, reviewer, and approval timestamp.
- A NEET request cannot receive a JEE or UP Board PYQ unless explicitly configured as generic practice.

### P0 4 Authentication and authorization hardening

Work:

- Implement verified email and password reset, or define an operator assisted recovery policy with identity checks.
- ~~Replace in memory login and admin throttles with database-backed limits.~~ Done: SHA-256 keyed PostgreSQL counters with atomic increments; expiry cleanup remains operational work.
- Replace the shared admin token with named admin accounts, roles, two factor authentication, session revocation, and audit logs.
- Add account deletion, data export, guest retention cleanup, and abandoned test cleanup.
- Add CSRF and origin tests around every mutation even where SameSite and JSON requirements already reduce exposure.

Done when:

- Limits hold across two application instances.
- Every admin mutation records actor, action, target, before or after summary, and time.
- Users have documented recovery and deletion paths.

### P0 5 Media privacy and storage

Work:

- Move photos from PostgreSQL byte columns to private object storage.
- Store content hash, object key, MIME, size, owner, question, creation time, and deletion time in the database.
- Use short lived signed upload and read operations.
- Define retention and delete photos after the recheck window unless the user explicitly retains them.
- Validate file signatures, strip metadata, and consider malware scanning.

Done when:

- Database backups contain no raw answer images.
- Ownership, expiry, deletion, and retry tests pass.

### P0 6 Observability and cost correctness

Work:

- Add structured logging with request, user pseudonym, attempt, test, and provider correlation identifiers.
- Add error monitoring, latency histograms, database metrics, generation rejection categories, sync outcomes, grading confidence, and moderation backlog.
- Reserve estimated model cost atomically before calls, then reconcile actual usage so concurrent calls cannot overshoot caps materially.
- Add provider circuit breaking and explicit timeout budgets.
- Create operational alerts and a runbook.

Done when:

- An operator can answer why a test was short, whether a submission is safe, and which provider call failed without reading student answer content.
- Concurrent load tests demonstrate cap enforcement.

## 4 P1 Core Product Completion

### P1 1 Real personalized dashboard and study plan

- Materialize daily activity and chapter mastery from attempts.
- Define streak rules, freeze rules, and achievement criteria as versioned product rules.
- Promote attempt insights into today's plan and track completion.
- Give each recommendation evidence and a direct focused test action.

### P1 2 Faithful exam structures

- Introduce test sections and multi subject test composition.
- Model pattern versions rather than a single current record in source code.
- Support section navigation, per section limits, optional question rules, and official ordering where applicable.
- Preserve the applied pattern version in each test and result.

### P1 3 Question bank operations

- Add bank coverage reports by exam, class, subject, chapter, topic, type, and difficulty.
- Add a pre generation job that fills reviewed inventory before students request it.
- Add reviewer assignment, comments, edit history, and two person approval for high risk items.
- Add controlled question editing with result history preservation.

### P1 4 Written answer workflow

- Benchmark transcription and grading against teacher marked English and Hindi samples.
- Calibrate confidence thresholds and automatically route low confidence cases to review.
- Add recheck service level status and student notifications.
- Preserve the human resolution as a separate immutable decision instead of overwriting AI evidence.

### P1 5 Student lifecycle

- Sync profile and preferences across devices.
- Add attempt history, filters, bookmarks, and retry incorrect questions.
- Add privacy controls, consent for AI processing, and clear data retention settings.

## 5 P2 Scale And Differentiation

- School and coaching organization workspaces with teacher and student rosters.
- Assignment scheduling and real upcoming tests.
- Cohort analytics with minimum group size privacy controls.
- Provider routing by task, quality, latency, and cost.
- Experiment framework for recommendations without changing scoring truth.
- Push reminders for assigned tests and revision plans.
- Offline content packs for a curated bank, with signed version manifests.

## 6 Suggested Delivery Sequence

### Sprint 1 Engineering baseline

Status: generated types, database sync coverage, and fresh-migration CI are implemented. Browser journeys, clean-checkout restore rehearsal, and accessibility coverage remain.

- Fix generated type and CI workflow.
- Add database integration harness.
- Cover guest identity, ownership, attempt sync, expiry, submit, and result snapshot.
- Remove or visibly label demo dashboard data in nondevelopment environments.

### Sprint 2 Truthful product state

Status: real dashboard aggregates, active attempt continuation, and honest empty states are implemented. Authenticated cross-device preferences and complete placeholder navigation review remain.

- Build real active attempt, recent results, subject summaries, and empty states.
- Persist or explicitly scope profile preferences.
- Remove placeholder navigation.
- Update deployment and operator documentation.

### Sprint 3 Academic and operational gate

Status: PYQ exam filtering and shared login/admin throttles are implemented. Official content signoff, versioned exam rules, atomic cost reservations, structured observability, and alerts remain.

- Add versioned exam rules and PYQ exam filtering.
- Complete official content review metadata.
- Add durable throttling, cost reservation, structured logs, and alerts.

### Sprint 4 Accounts and media

- Implement recovery and named admin roles with audit.
- Move photos to object storage and apply retention.
- Complete privacy export and deletion flows.

### Sprint 5 Product depth

- Add multi subject sections and real dashboard plans.
- Benchmark written evaluation and introduce confidence based human review.

## 7 First Change Recommendations By Code Area

| Area | First change |
|---|---|
| `package.json` | Typecheck runs Next type generation; CI scripts run isolated Postgres integration and build checks |
| `src/lib/mock/dashboard.ts` | Remove from production data path and retain only as story or test fixtures |
| `src/lib/use-dashboard.ts` | Replace mock loader with real aggregate endpoint and truthful empty state |
| `src/components/dashboard/dashboard.tsx` | Consume server active attempt as well as the local offline hint |
| `src/app/api/attempts/[id]/sync/route.ts` | Persist explicit response clears and enforce a defined stale version policy |
| `src/data/exam-patterns.ts` | Move to versioned, reviewer approved data with effective dates |
| `src/lib/server/generate.ts` | Enforce exam specific PYQ eligibility and configurable human approval policy |
| `src/lib/server/limiter.ts` | Replace process memory with shared durable counters |
| `src/lib/server/usage.ts` | Add atomic cost reservation and reconciliation |
| `prisma/schema.prisma` | Add profile, pattern version, admin actor, audit, job, and object metadata models in staged migrations |
| `src/lib/server/evaluation.ts` | Separate AI grade revisions from immutable human resolutions |
| `public/sw.js` | Add version migration and explicit cache cleanup tests |

## 8 Risks And Dependencies

| Risk | Mitigation |
|---|---|
| Academic review delays product launch | Define a smaller launch syllabus and warm reviewed bank |
| AI latency makes test creation feel unreliable | Prefer bank inventory and move generation to background prewarming |
| Full exam fidelity expands the data model | Version patterns and sections before adding more UI branches |
| Offline behavior regresses during API changes | Make browser reconnect journeys mandatory in CI |
| Human rechecks become an unbounded queue | Define eligibility, priority, service level, and capacity before promotion |
| Privacy obligations are unclear | Decide retention and consent before collecting real handwritten work |

## 9 Measures Of Success

- At least 95 percent of requested practice tests start entirely from verified inventory.
- At least 99.5 percent of confirmed answer sync operations complete without manual recovery.
- No submitted attempt changes its objective score when rules are later edited.
- Fewer than 1 percent of served questions receive a substantiated correctness report.
- Generation cost and cap reconciliation differ by less than 1 percent.
- Low confidence written grades are reviewed rather than presented as high confidence.
- The moderation and recheck backlogs remain within their declared service levels.
- No production screen displays demo student history.
