import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getChapter, type SyllabusChapter } from "@/data/syllabus";
import type { InsightData, InsightFocus, InsightPlanDay, InsightStrength } from "@/lib/insights-types";
import type { AttemptResult, GroupStat } from "@/lib/scoring";
import type { Bilingual, SubjectId } from "@/lib/types";
import { db } from "./db";
import { getGlossary } from "./glossary";
import { callLlm, extractJson, LlmError } from "./llm";
import { LimitError } from "./usage";

// ----- facts: everything numeric comes from here, never from the model -----

interface ChapterFacts {
  chapterId: string;
  chapter: SyllabusChapter;
  stat: GroupStat;
  weakestTopicId: string | null;
  /** Concepts of the questions the student got wrong or skipped in this chapter. */
  missedConcepts: string[];
  mistakeTags: Record<string, number>;
  history: { attempted: number; correct: number } | null;
}

const MISTAKE_LABEL: Record<string, Bilingual> = {
  conceptual: { en: "conceptual", hi: "संकल्पनात्मक" },
  calculation: { en: "calculation", hi: "गणना" },
  misread: { en: "misread", hi: "प्रश्न गलत पढ़ा" },
  time: { en: "time pressure", hi: "समय का दबाव" },
  skipped: { en: "not attempted", hi: "प्रयास नहीं किया" },
};

const pct = (x: number) => Math.round(x * 100);

export async function gatherFacts(attemptId: string, userId: string, result: AttemptResult): Promise<{ facts: ChapterFacts[]; subject: SubjectId | null }> {
  const rows = await db.attempt.findMany({
    where: { id: { not: attemptId }, userId, status: "submitted", result: { not: Prisma.DbNull } },
    orderBy: { submittedAt: "desc" },
    take: 10,
    select: { result: true },
  }).catch(() => []);

  const history = new Map<string, { attempted: number; correct: number }>();
  for (const r of rows) {
    const past = r.result as unknown as AttemptResult | null;
    for (const g of past?.byChapter ?? []) {
      const h = history.get(g.id) ?? { attempted: 0, correct: 0 };
      h.attempted += g.attempted;
      h.correct += g.correct;
      history.set(g.id, h);
    }
  }

  const answerRows = await db.answer.findMany({ where: { attemptId }, select: { questionId: true, mistakeType: true } });
  const questionRows = await db.question.findMany({ where: { id: { in: result.questions.map((q) => q.questionId) } }, select: { id: true, chapterId: true, concepts: true } });
  const questionBy = new Map(questionRows.map((q) => [q.id, q]));
  // Skipped questions may have no Answer row, so walk the scored questions and attach any tag found.
  const tagBy = new Map(answerRows.map((a) => [a.questionId, a.mistakeType]));
  const answers = result.questions.flatMap((r) => {
    const q = questionBy.get(r.questionId);
    return q ? [{ questionId: r.questionId, mistakeType: tagBy.get(r.questionId) ?? null, question: q }] : [];
  });
  const outcomeBy = new Map(result.questions.map((q) => [q.questionId, q.outcome]));

  const facts: ChapterFacts[] = [];
  for (const stat of result.byChapter) {
    const chapter = getChapter(stat.id);
    if (!chapter) continue;
    const topics = result.byTopic.filter((t) => t.id.startsWith(`${stat.id}-`) && t.attempted > 0);
    const weakest = [...topics].sort((a, b) => (a.accuracyOnAttempted ?? 1) - (b.accuracyOnAttempted ?? 1))[0];
    const mine = answers.filter((a) => a.question.chapterId === stat.id);
    const missed = mine.filter((a) => ["incorrect", "skipped", "partial"].includes(outcomeBy.get(a.questionId) ?? ""));
    const tags: Record<string, number> = {};
    for (const a of mine) if (a.mistakeType) tags[a.mistakeType] = (tags[a.mistakeType] ?? 0) + 1;
    facts.push({
      chapterId: stat.id,
      chapter,
      stat,
      weakestTopicId: weakest && (weakest.accuracyOnAttempted ?? 1) < 1 ? weakest.id : null,
      missedConcepts: [...new Set(missed.flatMap((a) => a.question.concepts))].slice(0, 6),
      mistakeTags: tags,
      history: history.get(stat.id) ?? null,
    });
  }
  const subject = (facts[0]?.chapter.subject ?? null) as SubjectId | null;
  return { facts, subject };
}

// ----- rules: a complete, specific, bilingual answer with no model involved -----

function evidenceFor(f: ChapterFacts): Bilingual {
  const s = f.stat;
  const acc = s.accuracyOnAttempted === null ? 0 : pct(s.accuracyOnAttempted);
  const avg = s.attempted > 0 ? Math.round(s.timeSpentSec / Math.max(1, s.total)) : 0;
  const target = s.total > 0 ? Math.round(s.targetSec / s.total) : 0;
  let en = `${s.correct} of ${s.attempted} attempted correct (${acc}%).`;
  let hi = `${s.attempted} प्रयास में से ${s.correct} सही (${acc}%)।`;
  if (s.skipped > 0) {
    en += ` ${s.skipped} left unattempted.`;
    hi += ` ${s.skipped} प्रश्न छोड़े गए।`;
  }
  if (avg > 0 && target > 0 && avg > target * 1.25) {
    en += ` You averaged ${avg}s per question against a ${target}s target.`;
    hi += ` आपका औसत समय ${avg} सेकंड रहा, लक्ष्य ${target} सेकंड है।`;
  }
  if (f.history && f.history.attempted >= 5) {
    const hp = pct(f.history.correct / f.history.attempted);
    en += ` In your earlier tests this chapter stands at ${hp}% over ${f.history.attempted} questions.`;
    hi += ` पिछले टेस्ट में इस अध्याय में ${f.history.attempted} प्रश्नों पर ${hp}% रहा।`;
  }
  const top = Object.entries(f.mistakeTags).sort((a, b) => b[1] - a[1])[0];
  const label = top ? MISTAKE_LABEL[top[0]] : undefined;
  if (top && label) {
    en += ` You tagged ${top[1]} mistake${top[1] > 1 ? "s" : ""} here as ${label.en}.`;
    hi += ` आपने यहाँ ${top[1]} गलती को "${label.hi}" चिह्नित किया।`;
  }
  return { en, hi };
}

function sectionOf(f: ChapterFacts): Bilingual {
  const topic = f.weakestTopicId ? f.chapter.topics.find((t) => t.id === f.weakestTopicId) : null;
  return topic ? topic.name : f.chapter.name;
}

export function buildRules(facts: ChapterFacts[], config: { subject?: string; count?: number }): InsightData {
  const usable = facts.filter((f) => f.stat.attempted > 0);

  const strengths: InsightStrength[] = [...usable]
    .filter((f) => (f.stat.accuracyOnAttempted ?? 0) >= 0.6)
    .sort((a, b) => (b.stat.accuracyOnAttempted ?? 0) - (a.stat.accuracyOnAttempted ?? 0) || b.stat.attempted - a.stat.attempted)
    .slice(0, 2)
    .map((f) => ({ chapterId: f.chapterId, title: f.chapter.name, evidence: evidenceFor(f) }));

  // A chapter already named as a strength is never also a focus area; that would be contradictory advice.
  const strengthIds = new Set(strengths.map((x) => x.chapterId));
  const needFocus = [...facts]
    .filter((f) => !strengthIds.has(f.chapterId) && f.stat.incorrect + f.stat.skipped + f.stat.partial > 0)
    .sort((a, b) => (a.stat.accuracyOnAttempted ?? 0) - (b.stat.accuracyOnAttempted ?? 0) || b.stat.skipped - a.stat.skipped)
    .slice(0, 3);

  const focus: InsightFocus[] = needFocus.map((f) => {
    const section = sectionOf(f);
    const count = f.stat.attempted + f.stat.skipped >= 4 ? 15 : 10;
    return {
      chapterId: f.chapterId,
      topicId: f.weakestTopicId,
      title: section,
      evidence: evidenceFor(f),
      whatToRevise: {
        en: `Re-read "${section.en}" in Class ${f.chapter.classLevel} Ch ${f.chapter.num} (${f.chapter.name.en}), then redo the questions you missed.`,
        hi: `कक्षा ${f.chapter.classLevel} अध्याय ${f.chapter.num} (${f.chapter.name.hi}) में "${section.hi}" फिर से पढ़ें, फिर छूटे हुए प्रश्न दोबारा हल करें।`,
      },
      ncertRef: { class: f.chapter.classLevel, chapter: f.chapter.num, section },
      action: { count, chapterId: f.chapterId, topicIds: f.weakestTopicId ? [f.weakestTopicId] : [] },
    };
  });

  return { version: 1, source: "rules", strengths, focus, plan: rulesPlan(focus, usable[0]?.chapterId ?? null), next: nextTest(focus, config) };
}

function rulesPlan(focus: InsightFocus[], fallbackChapter: string | null): InsightPlanDay[] {
  if (focus.length === 0) return [];
  const at = (i: number) => focus[Math.min(i, focus.length - 1)] as InsightFocus;
  const revise = (f: InsightFocus): Bilingual => ({ en: `Revise ${f.title.en} (Ch ${f.ncertRef.chapter}). Write the key formulas and one worked example from memory.`, hi: `${f.title.hi} (अध्याय ${f.ncertRef.chapter}) दोहराएँ। मुख्य सूत्र और एक हल किया हुआ उदाहरण याद से लिखें।` });
  const practise = (f: InsightFocus): Bilingual => ({ en: `Take a ${f.action.count}-question focused test on ${f.title.en}, then review every miss.`, hi: `${f.title.hi} पर ${f.action.count} प्रश्नों का केंद्रित टेस्ट दें, फिर हर गलती की समीक्षा करें।` });
  const days: Array<[InsightFocus, Bilingual, number]> = [
    [at(0), revise(at(0)), 30],
    [at(0), practise(at(0)), 25],
    [at(1), revise(at(1)), 30],
    [at(1), practise(at(1)), 25],
    [at(2), revise(at(2)), 25],
    [at(2), practise(at(2)), 25],
    [at(0), { en: `Retest ${at(0).title.en} and compare with today's score.`, hi: `${at(0).title.hi} का दोबारा टेस्ट दें और आज के स्कोर से तुलना करें।` }, 20],
  ];
  return days.map(([f, task, minutes], i) => ({ day: i + 1, chapterId: f.chapterId || (fallbackChapter ?? ""), minutes, task }));
}

function nextTest(focus: InsightFocus[], config: { subject?: string; count?: number }): InsightData["next"] {
  const f = focus[0];
  if (!f) return null;
  const chapter = getChapter(f.chapterId);
  return {
    subject: chapter?.subject ?? config.subject ?? "physics",
    chapterId: f.chapterId,
    topicIds: f.action.topicIds,
    count: f.action.count,
    reason: { en: `${f.title.en} was your lowest area in this test.`, hi: `इस टेस्ट में ${f.title.hi} आपका सबसे कमज़ोर क्षेत्र रहा।` },
  };
}

// ----- AI layer: the model writes the guidance; the server owns every fact and id -----

const Bi = z.object({ en: z.string().min(12).max(420), hi: z.string().min(8).max(520) });
const AiSchema = z.object({
  focus: z.array(z.object({ chapterId: z.string(), whatToRevise: Bi })).min(1).max(3),
  plan: z.array(z.object({ day: z.number().int().min(1).max(7), chapterId: z.string(), minutes: z.number().int().min(10).max(90), task: Bi })).length(7),
});

/** Phrases that mean the model fell back to generic advice. */
const GENERIC = /\b(study harder|work harder|work hard|stay motivated|stay positive|be consistent|believe in yourself|practice more|practise more|do your best)\b/i;

function aiSystemPrompt(): string {
  return `You are a precise exam coach for Indian Class 11-12 science students. Reply with ONE JSON object and nothing else.

Shape: {"focus":[{"chapterId":string,"whatToRevise":{"en":string,"hi":string}}],"plan":[{"day":1-7,"chapterId":string,"minutes":number,"task":{"en":string,"hi":string}}]}

Rules:
1. Use ONLY the chapterIds given in INPUT. Do not invent chapters, topics or numbers.
2. "whatToRevise" must name the specific concepts to revisit, drawing on "missedConcepts" and the evidence. One or two sentences.
3. "plan" has exactly 7 entries, day 1 to 7, each tied to one given chapterId, with a concrete task (what to read, solve or write, and roughly how long). Day 7 is a retest. Spread the days across the focus chapters, weakest first.
4. Never give generic advice ("study harder", "practice more", "stay consistent"). Every sentence must be actionable for that chapter.
5. Write English and Hindi to say exactly the same thing. Use NCERT Hindi-medium terms. When you name a chapter or topic in Hindi, copy its Hindi name EXACTLY from INPUT; use the glossary Hindi terms exactly. Use Latin digits 0-9 in Hindi.
6. Suggest only these resources: the NCERT textbook text, NCERT exercise questions, writing by hand, and focused tests inside this app. No videos, websites, apps, tutors or flashcard tools. Never cite specific exercise, question or page numbers; you do not have them.`;
}

async function aiGuidance(userId: string, rules: InsightData, facts: ChapterFacts[]): Promise<InsightData | null> {
  if (rules.focus.length === 0) return null;
  const byId = new Map(facts.map((f) => [f.chapterId, f]));
  const input = {
    focus: rules.focus.map((f) => {
      const ff = byId.get(f.chapterId) as ChapterFacts;
      return {
        chapterId: f.chapterId,
        chapter: ff.chapter.name,
        ncertChapter: `Class ${ff.chapter.classLevel} Ch ${ff.chapter.num}`,
        weakestTopic: f.title,
        evidence: f.evidence.en,
        missedConcepts: ff.missedConcepts,
        topics: ff.chapter.topics.map((t) => t.name),
      };
    }),
    glossary: (await getGlossary(byId.get(rules.focus[0]!.chapterId)!.chapter.subject)).slice(0, 14).map((g) => ({ en: g.en, hi: g.hi })),
  };

  const n = rules.focus.length;
  const base = `INPUT:\n${JSON.stringify(input)}\n\nReturn a JSON object with TWO top-level keys: "focus" with exactly ${n} ${n === 1 ? "entry" : "entries"} (one per chapter in INPUT.focus) and "plan" with exactly 7 entries.`;

  let parsed: z.infer<typeof AiSchema> | null = null;
  let feedback = "";
  // One retry, telling the model exactly what was wrong with its first reply.
  for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
    try {
      const res = await callLlm(userId, "insights", { role: "generate", system: aiSystemPrompt(), user: base + feedback, maxTokens: 3200 });
      parsed = AiSchema.parse(extractJson(res.text));
      if (parsed.focus.length !== n) throw new z.ZodError([{ code: "custom", path: ["focus"], message: `expected exactly ${n} entries` }]);
    } catch (err) {
      if (err instanceof LimitError) throw err;
      parsed = null;
      const why = err instanceof z.ZodError ? err.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; ") : err instanceof Error ? err.message : "unknown";
      console.warn(`[insights] AI guidance attempt ${attempt + 1} unusable: ${why}`);
      feedback = `\n\nYour previous reply was invalid (${why}). Reply again with valid JSON that follows the shape exactly.`;
    }
  }
  if (!parsed) return null;

  const allowed = new Set(rules.focus.map((f) => f.chapterId));
  const text = JSON.stringify(parsed);
  if (GENERIC.test(text) || parsed.plan.some((p) => !allowed.has(p.chapterId)) || parsed.focus.some((f) => !allowed.has(f.chapterId))) {
    console.warn("[insights] AI guidance rejected: generic phrase or unknown chapter id");
    return null;
  }
  const days = new Set(parsed.plan.map((p) => p.day));
  if (days.size !== 7) return null;

  const revise = new Map(parsed.focus.map((f) => [f.chapterId, f.whatToRevise]));
  return {
    ...rules,
    source: "ai",
    focus: rules.focus.map((f) => ({ ...f, whatToRevise: revise.get(f.chapterId) ?? f.whatToRevise })),
    plan: [...parsed.plan].sort((a, b) => a.day - b.day).map((p) => ({ day: p.day, chapterId: p.chapterId, minutes: p.minutes, task: p.task })),
  };
}

const inflight = new Map<string, Promise<InsightData>>();

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Builds (or returns the cached) insights for a submitted attempt. A model failure degrades to rules, never to an error.
 * Concurrent requests for the same attempt share one computation, so a double-fired request costs one model call.
 */
export function getOrCreateInsights(attemptId: string, userId: string, result: AttemptResult, config: { subject?: string; count?: number }): Promise<InsightData> {
  const running = inflight.get(attemptId);
  if (running) return running;
  const job = buildInsights(attemptId, userId, result, config).finally(() => inflight.delete(attemptId));
  inflight.set(attemptId, job);
  return job;
}

async function buildInsights(attemptId: string, userId: string, result: AttemptResult, config: { subject?: string; count?: number }): Promise<InsightData> {
  const cached = await db.insight.findUnique({ where: { attemptId } });
  if (cached) return cached.data as unknown as InsightData;

  const { facts } = await gatherFacts(attemptId, userId, result);
  const rules = buildRules(facts, config);
  let data = rules;
  let model: string | null = null;
  try {
    const ai = await aiGuidance(userId, rules, facts);
    if (ai) {
      data = ai;
      model = process.env.LLM_MODEL ?? null;
    }
  } catch (err) {
    if (!(err instanceof LimitError || err instanceof LlmError)) throw err;
    // cost cap or provider outage: serve the rules version rather than fail the results page
  }
  try {
    await db.insight.create({ data: { attemptId, userId, data: data as never, source: data.source, model } });
  } catch (err) {
    // Another process saved first (a second tab or server instance). Their copy is the one students see.
    if (!isUniqueViolation(err)) throw err;
    const winner = await db.insight.findUnique({ where: { attemptId } });
    if (winner) return winner.data as unknown as InsightData;
  }
  return data;
}
