# Deploying Nexus CBT for free

Free tiers used: **Neon** (Postgres) and **Vercel Hobby** (app). Both need an account in your name, so these steps are yours to run.

## 1. Database (Neon, ~2 minutes)
1. Create a project at neon.tech. Copy two connection strings from the dashboard:
   - **Pooled** (host contains `-pooler`) → `DATABASE_URL`
   - **Direct** → `DIRECT_URL`
2. Apply the schema once from your machine:
   ```bash
   DATABASE_URL="<direct string>" DIRECT_URL="<direct string>" npx prisma migrate deploy
   ```
   Keep `DATABASE_URL` pooled for app traffic and `DIRECT_URL` direct for migrations in Vercel. The checked-in CI workflow creates a fresh PostgreSQL database and applies every migration before running database integration checks.

## 2. App (Vercel)
1. Import the repository at vercel.com. Framework is detected as Next.js.
2. Add environment variables (Production), from `.env.example`:
   `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET` (`openssl rand -base64 32`), `LLM_PROVIDER=groq`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_VERIFY_MODEL`, `LLM_VISION_MODEL` (must accept images; `qwen/qwen3.8-27b` on Groq), `ADMIN_TOKEN`, the four `LLM_PRICE_*` / `LLM_VERIFY_PRICE_*` values, `DAILY_COST_CAP_USD_PER_USER`, `DAILY_COST_CAP_USD_GLOBAL`, `GENERATE_RATE_PER_HOUR`.
3. Deploy.

## Admin panel
Open `/admin` and sign in with `ADMIN_TOKEN` (at least 20 characters; the panel is switched off if it is unset). Five failed attempts from one address lock it out for ten minutes. It covers the review queue (AI-generated and flagged questions), the past-year-question importer, recheck requests for written answers, the glossary, and usage and cost.

**Past-year questions** are typed from official papers by an admin (CSV or JSON, template provided) with the official key and source document. Rows start as *unverified*; approve them in the review queue. A model never creates one. It may translate missing Hindi or write an explanation of the official answer, both labelled "AI" and checked (numbers must survive translation; an independent solve must agree with the official key, otherwise the import warns).

## Before real students use it
- **Set `LLM_PROVIDER=groq` and a real `LLM_API_KEY`** (console.groq.com/keys). With `mock` the questions are placeholders. **Groq free tier = 8,000 tokens per minute per model.** That is roughly 3-5 new questions per minute, so a test whose questions are not already in the bank will take a while and, on a 60-second serverless function, may come back with fewer questions than asked (the student can start with those). Answers: warm the bank before launch, move to a paid Groq tier, or both. Models available to a free key at the time of writing: gpt-oss-120b (writes questions), gpt-oss-20b (checks them), qwen3.8-27b.
- **Keep the cost caps low** until you have seen real usage. They are enforced server-side before every LLM call.
- **Function time limit.** Test generation streams for up to ~60 s (`maxDuration = 60`). Vercel Hobby allows this on current plans; if a plan caps lower, long tests (50+ questions) may be cut off, and the student sees the partial test with a "start with what's ready" option.
- **Accounts.** Students can use the app as a guest (signed cookie) or create an email + password account at `/signin`. Creating an account keeps everything the guest already did; signing in on a second device merges that device's guest data into the account. Passwords are stored as scrypt hashes; changing one signs out every other device. **There is no password reset**: it needs an email provider (e.g. Resend's free tier) and a domain, which is your decision. Until then a forgotten password means a new account. `SESSION_SECRET` signs the cookies; rotating it signs everyone out. Guests who clear cookies lose access to their data.
- **Photos** are stored in Postgres (≈200 KB each after downsizing). Neon's free tier is 0.5 GB; move to object storage if volume grows.

## Local development
```bash
docker compose up -d                       # Postgres on :5433
cp .env.example .env.local                 # then use the local values already in .env.local
npx prisma migrate dev
npm run dev
```

## Verification before deployment

Run `npm run typecheck`, `npm test`, `npm run test:db`, and `npm run build`. `test:db` requires Node 22.15 or newer, is restricted to `localhost`/`127.0.0.1`, and migrates the disposable database before testing ownership, concurrent synchronization, response clearing, submission, scoring, dashboard isolation, and durable rate limits. The production build uses Webpack so CSS processing does not need Turbopack's helper process; GitHub Actions runs these checks on pushes and pull requests. Do not point `NEXUS_TEST_DATABASE_URL` at production.

## What still needs a human
- **Handwriting.** Photo transcription was tested on clean synthetic handwriting only. Try real phone photos of student work (including Devanagari) before relying on it. Students always review the transcription before grading.
- **Written marks are AI estimates** and are labelled so, with a confidence level and a recheck request. A teacher resolves rechecks in the admin panel.
- **Syllabus.** `src/data/syllabus.ts` is the built-in draft and offline fallback. The database seeds it as revision 1, and the admin panel can save, activate, and roll back validated revisions. The content is still based on NCERT rather than a completed official UPMSP cross-check, so a qualified reviewer must approve the active revision before launch.
- **Exam rules.** `src/data/exam-patterns.ts` contains draft values. A qualified reviewer must confirm official source, version, effective dates, question counts, timing, and marking before real students use them.
- **Hosted deployment.** Creating Neon/Vercel projects, entering account secrets, applying migrations to Neon, and deploying the Vercel app require access to your accounts. The repository checks do not perform those external actions.
- **Remaining launch engineering.** The shared database login throttles are implemented. Atomic LLM cost reservation, object storage and retention, named/audited admin accounts, account recovery/export/deletion, monitoring and restore checks, browser/accessibility/load testing, and representative handwriting benchmarks remain open.
