import type { GlossaryTerm } from "@/data/glossary";
import { OUT_OF_SYLLABUS, SYLLABUS_VERSION, type SyllabusChapter } from "@/data/syllabus";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import type { ExamTarget } from "@/lib/types";
import type { Difficulty, QuestionType } from "@/lib/question-schema";

const DIFFICULTY_DEFINITIONS: Record<Difficulty, string> = {
  easy: "One concept, direct recall or a single-step application. A well-prepared student answers in under a minute.",
  medium: "Two or three steps, or one concept with a small twist. Typical mid-paper question.",
  hard: "Combines concepts or needs a non-obvious insight. Top-of-paper difficulty; still fully solvable from NCERT-level theory.",
};

const TYPE_RULES: Record<QuestionType, string> = {
  mcq_single: 'Exactly four options A-D, exactly one correct. "answer" is one id, e.g. "B".',
  mcq_multi: 'Exactly four options A-D, two or three correct. "answer" is the ids joined by commas in alphabetical order, e.g. "A,C".',
  numerical: 'No options. "answer" is a single plain number as a string (no units, no words). State the required unit or precision in the question.',
  assertion_reason: 'Assertion (A) and Reason (R) stated in the question. Options A-D must be the standard four: both true and R explains A; both true but R does not explain A; A true and R false; A false and R true. "answer" is one id.',
  written: 'Board-style question needing a full solution. No options. "answer" is the short final result. "marking_scheme" lists 3-6 steps whose marks sum to between 2 and 5.',
};

export function generationSystemPrompt(): string {
  return `You write exam questions for Indian Class 11-12 science students (UP Board, JEE Main/Advanced, NEET). Reply with ONE JSON object and nothing else.

Output shape (keep this key order: the working in "solution" comes BEFORE "answer"): {"questions":[{ "class":11|12, "subject":"physics|chemistry|maths|biology", "chapter_id":string, "topic_ids":[string], "ncert_ref":{"class":11|12,"chapter":number,"section":string}, "type":string, "difficulty":"easy|medium|hard", "exam_tags":[string], "question":{"en":string,"hi":string}, "options":[{"id":"A","en":string,"hi":string}], "solution":{"en":string,"hi":string}, "answer":string, "option_rationale":{"A":{"en":string,"hi":string}}, "marking_scheme":[{"step":{"en":string,"hi":string},"marks":number}], "concepts":[string] }]}

Rules:
1. Stay strictly inside the chapter and topics given in SPEC. Never use anything on the out-of-syllabus list.
2. Each question must have exactly one defensible correct answer (exactly the stated set for multi-correct). Do not write questions that depend on ambiguous wording.
2a. Do the arithmetic carefully BEFORE writing the options. The exact correct value must appear among the options, and "answer" must be the option that equals your worked result. Decide the numbers first, compute, then write distractors from common mistakes. If your working ever disagrees with an option, fix the question, never leave a correction or "wait/recompute" in the solution.
3. Write English and Hindi together so they say exactly the same thing. Use NCERT Hindi-medium terminology; use the glossary Hindi terms exactly when the term appears.
4. Formulas, symbols, numbers and SI units are identical in both languages. Use Latin digits 0-9 in Hindi text. Do not translate variable names or units.
5. Write mathematics in LaTeX between single dollar signs, e.g. $F = qE$. Write chemical formulas and equations with mhchem, e.g. $\\ce{H2SO4}$. Escape every backslash for JSON (\\\\frac).
6. "solution" is a short step-by-step working. "option_rationale" explains, for EVERY option, why it is right or wrong (MCQ and assertion-reason only).
7. Do not claim any question is from a past exam. Do not include the fields id, source, pyq or status.
8. Make questions distinct from each other, and avoid trivial rewordings of famous textbook examples.`;
}

/** Terms mentioned by the chapter or chosen topics, topped up to a handful; keeps the prompt (and token bill) small. */
function relevantGlossary(all: GlossaryTerm[], chapter: SyllabusChapter, topicNames: string[]): Array<{ en: string; hi: string }> {
  const scope = `${chapter.name.en} ${topicNames.join(" ")}`.toLowerCase();
  const hits = all.filter((g) => g.en.split(" ").some((w) => w.length > 3 && scope.includes(w)));
  const extra = all.filter((g) => !hits.includes(g)).slice(0, Math.max(0, 8 - hits.length));
  return [...hits, ...extra].slice(0, 14).map((g) => ({ en: g.en, hi: g.hi }));
}

export function generationUserPrompt(args: { glossary: GlossaryTerm[]; chapter: SyllabusChapter; topicIds: string[]; pattern: ExamTarget; type: QuestionType; difficulty: Difficulty; count: number; seed: number }): string {
  const { chapter, topicIds, pattern, type, difficulty, count, seed, glossary } = args;
  const topics = (topicIds.length ? chapter.topics.filter((t) => topicIds.includes(t.id)) : chapter.topics.filter((t) => !t.retired)).map((t) => ({ id: t.id, name: t.name }));
  const exclusions = pattern === "UP_BOARD" ? [] : (OUT_OF_SYLLABUS[chapter.subject] ?? []);
  const spec = {
    syllabusVersion: SYLLABUS_VERSION,
    count,
    subject: chapter.subject,
    classLevel: chapter.classLevel,
    chapter: { id: chapter.id, num: chapter.num, name: chapter.name },
    topics,
    pattern: { id: pattern, label: EXAM_PATTERNS[pattern].label.en },
    examTags: [EXAM_PATTERNS[pattern].tag],
    type,
    typeRule: TYPE_RULES[type],
    difficulty,
    difficultyDefinition: DIFFICULTY_DEFINITIONS[difficulty],
    outOfSyllabus: exclusions,
    glossary: relevantGlossary(glossary, chapter, topics.map((t) => t.name.en)),
    seed,
  };
  return `Write exactly ${count} question(s) following SPEC.\nSPEC:\n${JSON.stringify(spec)}`;
}

export function verifySystemPrompt(): string {
  return `You are an independent examiner checking a question WITHOUT seeing its answer key. Solve it yourself from first principles. Reply with ONE JSON object and nothing else.

Write "working" FIRST: your concise step-by-step calculation or reasoning (at most 120 words). Only then give "answer".

By type:
- mcq_single / assertion_reason: {"working":"...","answer":"B","defensible":["B"],"ambiguous":false}
- mcq_multi: {"working":"...","answer":"A,C","defensible":["A","C"],"ambiguous":false}
- numerical: {"working":"...","answer":"12.5","expression":"<arithmetic only: + - * / ^ ( ) sqrt() ln() pi, numbers with e-notation>","ambiguous":false}. "expression" must compute your answer from the question's given values.
- written: you are also given "modelSolution". Reply {"working":"...","answer":"<your final result>","solutionCorrect":true|false,"ambiguous":false}. solutionCorrect is false if any step or the final result is wrong.

Rules:
- "answer" may be an option id ONLY if that option equals the result you computed. If NONE of the options matches your result, set "answer" to "NONE". Never pick the nearest option.
- "defensible" lists EVERY option you could reasonably defend as correct (empty if none).
- Set "ambiguous" to true if the question is unclear, has missing data, or more than one answer is defensible.`;
}

export function verifyUserPrompt(q: { type: QuestionType; question: { en: string }; options?: Array<{ id: string; en: string }>; solution?: { en: string } }): string {
  const payload = {
    type: q.type,
    question: { en: q.question.en },
    ...(q.options ? { options: q.options.map((o) => ({ id: o.id, en: o.en })) } : {}),
    ...(q.type === "written" && q.solution ? { modelSolution: q.solution.en } : {}),
  };
  return `QUESTION:\n${JSON.stringify(payload)}`;
}
