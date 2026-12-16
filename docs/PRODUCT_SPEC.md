# Nexus CBT Product Specification

## 1 Purpose

Nexus CBT helps Class 11 and 12 science students practise for UP Board, JEE Main, JEE Advanced, and NEET in English, Hindi, or both languages. It is designed for students who may have intermittent mobile connectivity and need more than a score: they need trustworthy questions, exam style practice, explanation of mistakes, evaluation of written answers, and an actionable next study step.

The product should become a closed learning loop:

1. Choose an exam target and a syllabus scope.
2. Assemble a test from reviewed inventory and safely generated shortfall.
3. Complete the test without losing work when connectivity drops.
4. Receive stable scores, explanations, written answer feedback, and mistake classification.
5. Receive a specific revision plan and launch a focused follow up test.

## 2 Product Status Language

| Status | Meaning |
|---|---|
| Implemented | The repository contains the end to end behavior |
| Partial | A usable slice exists but important requirements or integrations are missing |
| Demo | The UI is populated by mock data or a placeholder route |
| Proposed | This specification recommends the behavior; it is not implemented |

## 3 Primary Users

### 3.1 Student

A Class 11 or 12 PCM or PCB student who wants chapter, topic, or exam pattern practice. The student may begin anonymously, later create an account, use a phone, switch between English and Hindi, and lose connectivity during an attempt.

### 3.2 Teacher or content reviewer

A trusted reviewer who approves generated questions, handles student reports, resolves written answer rechecks, maintains terminology, and publishes syllabus corrections.

### 3.3 Operator

The person responsible for model configuration, cost limits, question bank health, database capacity, incident response, and deployment.

## 4 Product Principles

- Accuracy is more important than generating the requested question count.
- A model must not claim that generated content is an official past year question.
- Students must not receive answer keys before submission.
- The server owns scoring, time limits, identity, provenance, and content status.
- Weak connectivity must delay synchronization, not destroy student work.
- AI written marks are estimates and must expose confidence and a human recheck path.
- English and Hindi content should carry equivalent meaning and preserve numerical values.
- Advice must cite the student's actual performance and lead to a concrete action.

## 5 Functional Requirements

### FR 1 Student setup and preferences

Status: Partial.

- The student selects PCM or PCB, Class 11 or 12, and one or more exam targets.
- The interface supports English, Hindi, and side by side bilingual modes.
- Language and profile preferences survive reloads.
- Proposed: an authenticated profile synchronizes across devices while an offline copy remains available.

Current limitation: the profile is stored only in browser local storage. It is not part of the server side account model.

### FR 2 Test construction

Status: Implemented for single subject tests.

- The student chooses class, subject, chapter or topic scope, exam pattern, question type, source, difficulty, count, and timer.
- Invalid stream, subject, pattern, type, or syllabus combinations are rejected on both client and server.
- The server accepts at most 90 questions and a timer from 1 to 240 minutes.
- The builder displays available past year inventory before enabling PYQ only mode.
- Proposed: full exam mocks can span multiple subjects and pattern defined sections.

Current limitation: every generated test has one subject even though the product markets full JEE and NEET preparation.

### FR 3 Question supply and provenance

Status: Implemented with content governance risk.

- The server uses unseen, verified question bank items first.
- AI generation fills only the remaining slots, in small batches.
- Generated output passes schema, scope, bilingual number, duplicate, arithmetic, and independent solver checks.
- Generated content is always labelled `ai_generated`; only an admin import can create `pyq` content.
- PYQs retain exam, year, session, question number, source document, official key, dropped, bonus, translation source, and explanation source metadata.
- Dropped questions are never served; bonus questions receive full marks only when attempted.
- If the requested count cannot be verified, the student may start a shorter test.
- Required enhancement: decide whether newly generated `unverified` questions may be served immediately or must enter a teacher approved warm bank first.
- PYQ inventory is filtered by the selected exam pattern and dropped-question metadata.

### FR 4 Attempt experience

Status: Implemented.

- The student sees only public question fields during the attempt.
- The interface supports single choice, multiple choice, numerical, typed written, and written photo responses.
- The palette exposes not visited, not answered, answered, marked, and answered plus marked states.
- Keyboard navigation and accessible labels are provided.
- The timer begins once, uses server time, and cannot be extended by changing the device clock.
- The server accepts a two minute late synchronization grace period and then locks the attempt.
- Answer changes persist in IndexedDB and retry automatically after connectivity returns.
- Submission waits for pending local changes; an offline submission request is retried on reconnect.

The sync route persists a cleared response as a database null. It compares the client's last observed attempt version with the current server version in the same transaction as answer writes. When another device has changed the test, the student chooses which device's pending changes to keep. Database integration coverage runs in CI; browser recovery tests remain required before launch.

### FR 5 Scoring and review

Status: Implemented.

- Objective scoring uses data driven marking rules for the chosen pattern.
- Multi correct questions support pattern defined partial credit.
- Numerical answers use a bounded numeric tolerance.
- The result stores the exact marking rules used so later rule changes do not rewrite history.
- The result includes totals, per subject, chapter, and topic breakdowns, time, target time, and likely fast guesses.
- Answer keys, solutions, and rationales leave the server only after submission.
- The student can label a mistake as conceptual, calculation, misread, time, or skipped.
- The student can report a wrong key, ambiguity, translation issue, syllabus issue, or another problem.

### FR 6 Written answer evaluation

Status: Implemented with mandatory disclosure and review.

- A student may type an answer and attach up to three compressed images.
- Photos are transcribed without correction. The student confirms or edits the transcript before grading.
- Grading is stepwise against the stored marking scheme and clamps awards to the allowed marks.
- Feedback includes evidence, missed steps, units, final answer, diagram, presentation, confidence, and bilingual comments.
- Each answer can be graded at most three times.
- AI marks are labelled as estimates and can be sent to an admin recheck queue.
- A resolved teacher recheck replaces the displayed authority label.

### FR 7 Insights and revision loop

Status: Implemented per submitted attempt.

- The service derives evidence from the score, missed concepts, mistake tags, speed, and earlier chapter history.
- It identifies strengths and at most three focus areas.
- A deterministic bilingual rules engine always provides a fallback.
- The AI layer may refine wording and a seven day plan but may use only server supplied chapter identifiers.
- Generic advice and unknown identifiers are rejected.
- Insights are cached per attempt and invalidated when written marks change.
- Focus areas link back to a preconfigured test builder.

### FR 8 Identity and accounts

Status: Partial.

- A first visit creates a guest user and signed HttpOnly identity cookie.
- Creating an account claims the guest record so existing work remains attached.
- Signing in from another device merges that device's pure guest records into the account.
- Passwords use scrypt with per password salts and stored work factors.
- Changing a password increments the session version and invalidates other devices.
- Proposed: verified email, password reset, session management, account deletion, and data export.

### FR 9 Administration

Status: Implemented for a single trusted operator.

- The admin surface is disabled unless a sufficiently long token is configured.
- The operator can review, approve, flag, dismiss reports for, or delete questions.
- The operator can dry run and import PYQs from CSV or JSON.
- Optional AI translation and explanation remain labelled by provenance.
- The operator can resolve written rechecks, manage glossary terms, save and activate versioned syllabus revisions, and inspect usage and cost.
- Proposed: named admin accounts, roles, audit history, two factor authentication, and immutable moderation records.

### FR 10 Dashboard and engagement

Status: Implemented from submitted attempts, with device-local preferences.

- Recent results and mistake tag counts derive from persisted attempts and answer labels.
- Streaks, subject practice, chapter weaknesses, recommendations, and achievement progress derive from submitted attempts.
- The active attempt comes from the server for cross-device continuation; same-device local storage is a fallback if the dashboard request fails.
- Upcoming tests are explicitly empty until a scheduling model exists. Profile preferences and the focus timer remain device-local.

### FR 11 PWA and offline behavior

Status: Implemented foundation.

- The application is installable through a web manifest.
- Static assets and previously visited navigations have a service worker fallback.
- API responses are not cached by the service worker.
- Attempt state and photo upload queues have purpose built IndexedDB persistence.
- Proposed: expose storage health, pending upload state, cache version migration, and offline recovery diagnostics.

## 6 Nonfunctional Requirements

### Security

- Secrets and answer keys must remain server only.
- Student and admin cookies must be HttpOnly, Secure in production, and use appropriate SameSite policies.
- Every student record query must be scoped by the resolved user identifier.
- Every admin mutation must require an authenticated admin session.
- Login and admin failure throttles work across instances through PostgreSQL. Generation request throttles are database-backed. LLM spend caps still use a check before provider call and need atomic reservations to prevent concurrent overshoot.
- Uploaded images require type, size, ownership, retention, and malware policy enforcement.

### Reliability

- A confirmed local answer must not be discarded after a retry, reload, or temporary disconnect.
- Begin, answer synchronization, result creation, insight creation, and photo uploads must remain idempotent.
- Model or cost cap failure must not corrupt an attempt.
- The results page must fall back to deterministic insights if a model is unavailable.

### Performance

- Already banked tests should be assembled without model latency.
- Generation should stream progress and allow a verified partial result.
- Dashboard requests should avoid model calls and derive from indexed records or aggregates.
- Binary uploads should move out of the primary relational database before volume threatens database capacity.

### Accessibility and localization

- Core journeys must be keyboard usable and screen reader labelled.
- English and Hindi must remain readable at mobile widths.
- Mathematical notation must render without executing untrusted markup.
- User visible status must not rely on color alone.

### Observability

- Log request and correlation identifiers without logging credentials, full student answers, answer keys, or image content.
- Measure generation acceptance rate, verification rejection reasons, partial tests, sync failures, grading confidence, rechecks, cost, latency, and provider errors.
- Alert on error rate, database saturation, cost cap pressure, and moderation backlog.

## 7 Product Acceptance Criteria For A Student Launch

- No dashboard card presents fabricated student history or scheduled events as real.
- Official reviewers sign off the active syllabus, exam patterns, timings, and marking rules for the launch year.
- The selected exam filters eligible PYQs and question rules correctly.
- The build, generated Next types, TypeScript, unit tests, API integration tests, migration test, and browser journeys pass in CI.
- A real device test demonstrates attempt recovery across offline, reload, reconnect, clock skew, and duplicate submission cases.
- Clearing a previously saved response persists database null and cannot receive marks; stale client versions have defined and tested conflict behavior.
- Real English and Devanagari handwriting samples establish transcription and grading thresholds.
- Password recovery or a clearly accepted account support process exists.
- Rate limits and cost reservations work across horizontally scaled instances.
- Upload storage, retention, deletion, and privacy policies are implemented.
- Admin actions are attributable and auditable.
- Error monitoring, structured logs, backups, and restore testing are in place.

## 8 Explicit Non Goals For The Current Release

- Live classes, video hosting, tutoring marketplace, social feeds, and chat are outside the core assessment loop.
- The system does not claim official affiliation with UPMSP, NTA, JEE, or NEET exam authorities.
- AI generated questions are not past year questions.
- AI written grading is not a final board examination result.

## 9 Open Product Decisions

- Must all AI generated questions be teacher approved before first use, or is independent model verification sufficient for low stakes practice?
- Is the near term product chapter practice or faithful full exam simulation across subjects and sections?
- Which annual official syllabus and exam notices are the source of truth, and who signs each release?
- Is teacher recheck a free support feature, a school workflow, or a paid service with response time commitments?
- How long should guest records, answer photos, transcripts, and usage logs be retained?
- Which institution or individual owns question copyright and PYQ source document handling?
