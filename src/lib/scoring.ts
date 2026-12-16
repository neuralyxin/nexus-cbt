// Pure scoring. No imports and no hardcoded marking: the caller passes the pattern's rules (from
// src/data/exam-patterns.ts), so a yearly rule change never touches this file. The result records
// the rules it used, so an old result keeps its score after the rules change.

export type QuestionKind = "mcq_single" | "mcq_multi" | "numerical" | "assertion_reason" | "written";

export interface MarkingRule {
  correct: number;
  negative: number;
  partialPerOption?: number;
}

export type Outcome = "correct" | "incorrect" | "partial" | "skipped" | "pending";

export type StoredResponse =
  | { kind: "options"; ids: string[] }
  | { kind: "number"; value: string }
  | { kind: "written"; text: string; photoIds: string[] }
  | null;

export interface ScoreQuestion {
  id: string;
  type: QuestionKind;
  subject: string;
  chapterId: string;
  topicIds: string[];
  /** Canonical key: "B", "A,C", or a number as text. */
  answer: string;
  /** Exam body awarded this to everyone who attempted it, whatever they chose. */
  bonus?: boolean;
}

export interface ScoreAnswer {
  response: StoredResponse;
  marked: boolean;
  timeSpentSec: number;
}

export interface ScoreInput {
  pattern: string;
  marking: Partial<Record<QuestionKind, MarkingRule>>;
  secondsPerQuestion: Partial<Record<QuestionKind, number>>;
  questions: ScoreQuestion[];
  answers: Record<string, ScoreAnswer | undefined>;
}

export interface QuestionResult {
  questionId: string;
  position: number;
  outcome: Outcome;
  marks: number;
  maxMarks: number;
  timeSpentSec: number;
  targetSec: number;
  /** Wrong answer given far faster than the target time: a likely guess. */
  fastWrong: boolean;
  marked: boolean;
  /** True when the marks came from the AI evaluator rather than an answer key. */
  estimated?: boolean;
}

export interface GroupStat {
  id: string;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  partial: number;
  skipped: number;
  marks: number;
  maxMarks: number;
  /** correct / attempted, or null with nothing attempted. Partial answers count as attempted, not correct. */
  accuracyOnAttempted: number | null;
  timeSpentSec: number;
  targetSec: number;
}

export interface AttemptResult {
  version: 1;
  scoredAt: number;
  pattern: string;
  markingUsed: ScoreInput["marking"];
  totals: {
    marks: number;
    maxMarks: number;
    correct: number;
    incorrect: number;
    partial: number;
    skipped: number;
    /** Written questions waiting for AI evaluation; excluded from marks and maxMarks. */
    pending: number;
    attempted: number;
    accuracyOnAttempted: number | null;
    accuracyOverall: number | null;
    timeSpentSec: number;
    targetSec: number;
    /** Part of `marks` / `maxMarks` that is an AI estimate (evaluated written answers). */
    estimatedMarks?: number;
    estimatedMax?: number;
  };
  questions: QuestionResult[];
  bySubject: GroupStat[];
  byChapter: GroupStat[];
  byTopic: GroupStat[];
  guessing: { fastWrong: number; questionIds: string[]; thresholdPct: number };
}

/** A wrong answer under this share of the target time is flagged as a probable guess. */
export const FAST_WRONG_SHARE = 0.3;
const NUMERIC_TOLERANCE = 0.01;

const keySet = (answer: string) => new Set(answer.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean));

function closeEnough(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(1e-9, NUMERIC_TOLERANCE * Math.max(Math.abs(a), Math.abs(b)));
}

function isAnswered(r: StoredResponse): boolean {
  if (!r) return false;
  if (r.kind === "options") return r.ids.length > 0;
  if (r.kind === "number") return r.value.trim() !== "";
  return r.text.trim() !== "" || r.photoIds.length > 0;
}

/** Marks for one answered question. Negative marking is a deduction, so wrong answers return a negative number. */
function gradeObjective(q: ScoreQuestion, r: Exclude<StoredResponse, null>, rule: MarkingRule): { outcome: Outcome; marks: number } {
  // "|| 0" avoids a negative zero when the pattern has no negative marking.
  const wrong = { outcome: "incorrect" as const, marks: -rule.negative || 0 };

  if (q.type === "numerical") {
    if (r.kind !== "number") return wrong;
    const given = Number(r.value);
    const key = Number(q.answer);
    return Number.isFinite(given) && Number.isFinite(key) && closeEnough(given, key) ? { outcome: "correct", marks: rule.correct } : wrong;
  }

  if (r.kind !== "options") return wrong;
  const key = keySet(q.answer);
  const picked = new Set(r.ids.map((i) => i.toUpperCase()));

  if (q.type !== "mcq_multi") {
    return picked.size === 1 && key.has([...picked][0] as string) ? { outcome: "correct", marks: rule.correct } : wrong;
  }

  const wrongPicked = [...picked].filter((i) => !key.has(i)).length;
  const rightPicked = [...picked].filter((i) => key.has(i)).length;
  if (wrongPicked > 0) return wrong;
  if (rightPicked === key.size) return { outcome: "correct", marks: rule.correct };
  // Only some of the right options and none wrong: partial credit if the pattern defines it.
  if (rule.partialPerOption && rightPicked > 0) return { outcome: "partial", marks: rule.partialPerOption * rightPicked };
  return wrong;
}

function emptyGroup(id: string): GroupStat {
  return { id, total: 0, attempted: 0, correct: 0, incorrect: 0, partial: 0, skipped: 0, marks: 0, maxMarks: 0, accuracyOnAttempted: null, timeSpentSec: 0, targetSec: 0 };
}

function addTo(g: GroupStat, r: QuestionResult): void {
  if (r.outcome === "pending") return; // not scored yet, so it must not dilute accuracy or time-per-question
  g.total++;
  g.marks += r.marks;
  g.maxMarks += r.maxMarks;
  g.timeSpentSec += r.timeSpentSec;
  g.targetSec += r.targetSec;
  if (r.outcome === "skipped") g.skipped++;
  else {
    g.attempted++;
    if (r.outcome === "correct") g.correct++;
    else if (r.outcome === "partial") g.partial++;
    else g.incorrect++;
  }
}

function finish(groups: Map<string, GroupStat>): GroupStat[] {
  return [...groups.values()].map((g) => ({
    ...g,
    marks: Math.round(g.marks * 100) / 100,
    accuracyOnAttempted: g.attempted > 0 ? g.correct / g.attempted : null,
  }));
}

export function scoreAttempt(input: ScoreInput): AttemptResult {
  const results: QuestionResult[] = [];
  const subject = new Map<string, GroupStat>();
  const chapter = new Map<string, GroupStat>();
  const topic = new Map<string, GroupStat>();

  input.questions.forEach((q, position) => {
    const a = input.answers[q.id];
    const rule = input.marking[q.type];
    const target = input.secondsPerQuestion[q.type] ?? 90;
    const answered = isAnswered(a?.response ?? null);
    const time = a?.timeSpentSec ?? 0;

    let outcome: Outcome;
    let marks = 0;
    let maxMarks = rule?.correct ?? 0;

    if (q.type === "written") {
      // Graded step-by-step by the AI evaluator in Phase 4. Until then it carries no marks either way.
      outcome = answered ? "pending" : "skipped";
      maxMarks = 0;
    } else if (!answered) {
      outcome = "skipped";
    } else if (!rule) {
      throw new Error(`No marking rule for ${q.type} in pattern ${input.pattern}`);
    } else if (q.bonus) {
      // Bonus question: full marks for anyone who attempted it, regardless of the option chosen.
      outcome = "correct";
      marks = rule.correct;
    } else {
      ({ outcome, marks } = gradeObjective(q, a!.response as Exclude<StoredResponse, null>, rule));
    }

    const result: QuestionResult = {
      questionId: q.id,
      position,
      outcome,
      marks,
      maxMarks,
      timeSpentSec: time,
      targetSec: target,
      fastWrong: outcome === "incorrect" && time <= target * FAST_WRONG_SHARE,
      marked: a?.marked ?? false,
    };
    results.push(result);

    for (const [map, id] of [[subject, q.subject], [chapter, q.chapterId], ...q.topicIds.map((t) => [topic, t] as const)] as const) {
      if (!map.has(id)) map.set(id, emptyGroup(id));
      addTo(map.get(id) as GroupStat, result);
    }
  });

  const scored = results.filter((r) => r.outcome !== "pending");
  const attempted = scored.filter((r) => r.outcome !== "skipped");
  const correct = scored.filter((r) => r.outcome === "correct").length;
  const fast = results.filter((r) => r.fastWrong);

  return {
    version: 1,
    scoredAt: Date.now(),
    pattern: input.pattern,
    markingUsed: input.marking,
    totals: {
      marks: Math.round(scored.reduce((s, r) => s + r.marks, 0) * 100) / 100,
      maxMarks: scored.reduce((s, r) => s + r.maxMarks, 0),
      correct,
      incorrect: scored.filter((r) => r.outcome === "incorrect").length,
      partial: scored.filter((r) => r.outcome === "partial").length,
      skipped: scored.filter((r) => r.outcome === "skipped").length,
      pending: results.length - scored.length,
      attempted: attempted.length,
      accuracyOnAttempted: attempted.length > 0 ? correct / attempted.length : null,
      accuracyOverall: scored.length > 0 ? correct / scored.length : null,
      timeSpentSec: scored.reduce((s, r) => s + r.timeSpentSec, 0),
      targetSec: scored.reduce((s, r) => s + r.targetSec, 0),
    },
    questions: results,
    bySubject: finish(subject),
    byChapter: finish(chapter),
    byTopic: finish(topic),
    guessing: { fastWrong: fast.length, questionIds: fast.map((r) => r.questionId), thresholdPct: Math.round(FAST_WRONG_SHARE * 100) },
  };
}

export interface EvaluationInput {
  questionId: string;
  marks: number;
  maxMarks: number;
}

export interface QuestionMeta {
  subject: string;
  chapterId: string;
  topicIds: string[];
}

function regroup(groups: GroupStat[], id: string, r: QuestionResult): GroupStat[] {
  const next = groups.map((g) => ({ ...g }));
  let g = next.find((x) => x.id === id);
  if (!g) {
    g = emptyGroup(id);
    next.push(g);
  }
  addTo(g, r);
  g.marks = Math.round(g.marks * 100) / 100;
  g.accuracyOnAttempted = g.attempted > 0 ? g.correct / g.attempted : null;
  return next;
}

/**
 * Adds AI-evaluated written marks to a stored result. Only questions still "pending" are touched, so
 * applying the same evaluations twice, or to a result that already includes them, changes nothing.
 * The stored snapshot itself is never mutated; the caller overlays this at read time.
 */
export function applyEvaluations(base: AttemptResult, meta: Record<string, QuestionMeta | undefined>, evals: EvaluationInput[]): AttemptResult {
  const result: AttemptResult = structuredClone(base);
  const t = result.totals;
  for (const ev of evals) {
    const q = result.questions.find((x) => x.questionId === ev.questionId);
    const m = meta[ev.questionId];
    if (!q || !m || q.outcome !== "pending") continue;

    const marks = Math.min(Math.max(ev.marks, 0), ev.maxMarks);
    q.outcome = marks >= ev.maxMarks ? "correct" : marks > 0 ? "partial" : "incorrect";
    q.marks = Math.round(marks * 100) / 100;
    q.maxMarks = ev.maxMarks;
    q.estimated = true;

    t.pending--;
    t.attempted++;
    t.marks = Math.round((t.marks + q.marks) * 100) / 100;
    t.maxMarks += q.maxMarks;
    t.timeSpentSec += q.timeSpentSec;
    t.targetSec += q.targetSec;
    t.estimatedMarks = Math.round(((t.estimatedMarks ?? 0) + q.marks) * 100) / 100;
    t.estimatedMax = (t.estimatedMax ?? 0) + q.maxMarks;
    if (q.outcome === "correct") t.correct++;
    else if (q.outcome === "partial") t.partial++;
    else t.incorrect++;

    result.bySubject = regroup(result.bySubject, m.subject, q);
    result.byChapter = regroup(result.byChapter, m.chapterId, q);
    for (const topic of m.topicIds) result.byTopic = regroup(result.byTopic, topic, q);
  }
  const scored = result.questions.filter((q) => q.outcome !== "pending");
  t.accuracyOnAttempted = t.attempted > 0 ? t.correct / t.attempted : null;
  t.accuracyOverall = scored.length > 0 ? t.correct / scored.length : null;
  return result;
}
