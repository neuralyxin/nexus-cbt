import { createHash } from "node:crypto";
import type { LlmRequest, LlmResult } from "./llm";

// TEST SCAFFOLDING, used only when LLM_PROVIDER=mock. Produces schema-valid placeholder questions so the
// pipeline (bank, verify, dedupe, stream, save) can be exercised without an API key. Content is marked
// [MOCK] and is not real exam material. The mock "solver" recomputes the key from the stem, so it agrees
// with the mock generator except for stems tagged #bad, which exercises the discard-and-regenerate path.

interface Spec {
  count: number;
  subject: string;
  classLevel: 11 | 12;
  chapter: { id: string; num: number; name: { en: string; hi: string } };
  topics: Array<{ id: string; name: { en: string; hi: string } }>;
  type: string;
  difficulty: string;
  examTags: string[];
  seed: number;
}

const OPT = ["A", "B", "C", "D"] as const;
const h = (s: string) => createHash("sha1").update(s).digest().readUInt32BE(0);
const tokens = (s: string) => Math.ceil(s.length / 4);

function keyIndex(stem: string): number {
  return h(stem) % 4;
}

function make(spec: Spec, i: number) {
  const topic = spec.topics[i % Math.max(1, spec.topics.length)] ?? { id: `${spec.chapter.id}-general`, name: spec.chapter.name };
  const n = spec.seed * 100 + i;
  // Every 7th question is deliberately unverifiable so rejection and regeneration get exercised.
  const bad = n % 7 === 3 ? " #bad" : "";
  const a = 2 + (n % 9);
  const b = 3 + ((n * 3) % 8);
  const stemEn = `[MOCK ${n}] ${topic.name.en}: for the quantities ${a} and ${b}, which statement is correct?${bad}`;
  const stemHi = `[MOCK ${n}] ${topic.name.hi}: राशियों ${a} और ${b} के लिए कौन सा कथन सही है?${bad}`;
  const base = {
    class: spec.classLevel,
    subject: spec.subject,
    chapter_id: spec.chapter.id,
    topic_ids: [topic.id],
    ncert_ref: { class: spec.classLevel, chapter: spec.chapter.num, section: topic.name.en },
    type: spec.type,
    difficulty: spec.difficulty,
    exam_tags: spec.examTags,
    concepts: [topic.id.split("-").slice(2).join("-") || "core-concept"],
  };

  if (spec.type === "numerical") {
    const answer = a * b;
    return {
      ...base,
      question: { en: `[MOCK ${n}] ${topic.name.en}: find the product of ${a} and ${b}.${bad}`, hi: `[MOCK ${n}] ${topic.name.hi}: ${a} और ${b} का गुणनफल ज्ञात कीजिए।${bad}` },
      answer: String(answer),
      solution: { en: `Multiply: ${a} \\times ${b} = ${answer}.`, hi: `गुणा करने पर: ${a} \\times ${b} = ${answer}।` },
      _mock_expr: `${a}*${b}`,
    };
  }
  if (spec.type === "written") {
    return {
      ...base,
      question: { en: `[MOCK ${n}] ${topic.name.en}: derive the key result and state it clearly.`, hi: `[MOCK ${n}] ${topic.name.hi}: मुख्य परिणाम व्युत्पन्न कीजिए और स्पष्ट लिखिए।` },
      answer: "See the step-wise solution.",
      solution: { en: "Step 1: State the law. Step 2: Substitute. Step 3: Conclude.", hi: "चरण 1: नियम लिखिए। चरण 2: मान रखिए। चरण 3: निष्कर्ष लिखिए।" },
      marking_scheme: [
        { step: { en: "States the governing law", hi: "संबंधित नियम लिखा" }, marks: 1 },
        { step: { en: "Substitutes correctly", hi: "मान सही रखे" }, marks: 1 },
        { step: { en: "Final answer with unit", hi: "इकाई सहित अंतिम उत्तर" }, marks: 1 },
      ],
    };
  }

  const key = OPT[keyIndex(stemEn)] as string;
  const multiKey = spec.type === "mcq_multi" ? [key, OPT[(keyIndex(stemEn) + 1) % 4] as string].sort().join(",") : key;
  const options = OPT.map((id) => ({ id, en: `[MOCK] Option ${id} for ${n}`, hi: `[MOCK] विकल्प ${id}, प्रश्न ${n}` }));
  return {
    ...base,
    question: { en: stemEn, hi: stemHi },
    options,
    answer: multiKey,
    solution: { en: `The correct choice is ${multiKey}.`, hi: `सही विकल्प ${multiKey} है।` },
    option_rationale: Object.fromEntries(OPT.map((id) => [id, { en: multiKey.includes(id) ? "Correct." : "Does not follow from the concept.", hi: multiKey.includes(id) ? "सही।" : "संकल्पना से मेल नहीं खाता।" }])),
  };
}

function generate(user: string): string {
  const spec = JSON.parse(user.slice(user.indexOf("SPEC:") + 5).trim()) as Spec;
  const questions = Array.from({ length: spec.count }, (_, i) => {
    const { _mock_expr, ...q } = make(spec, i) as ReturnType<typeof make> & { _mock_expr?: string };
    void _mock_expr;
    return q;
  });
  return JSON.stringify({ questions });
}

function solve(user: string): string {
  const q = JSON.parse(user.slice(user.indexOf("QUESTION:") + 9).trim()) as { type: string; question: { en: string }; options?: unknown[] };
  const stem = q.question.en;
  const unreliable = stem.includes("#bad");
  if (q.type === "numerical") {
    const m = /(\d+) and (\d+)/.exec(stem);
    const prod = m ? Number(m[1]) * Number(m[2]) : 0;
    return JSON.stringify({ answer: String(unreliable ? prod + 1 : prod), expression: m ? `${m[1]}*${m[2]}` : "", ambiguous: false });
  }
  if (q.type === "written") return JSON.stringify({ answer: "ok", solutionCorrect: !unreliable, ambiguous: false });
  const idx = keyIndex(stem);
  const first = OPT[(idx + (unreliable ? 1 : 0)) % 4] as string;
  const set = q.type === "mcq_multi" ? [OPT[idx] as string, OPT[(idx + 1) % 4] as string].sort() : [first];
  return JSON.stringify({ answer: set.join(","), defensible: set, ambiguous: false });
}

function transcribe(req: LlmRequest): string {
  const n = req.images?.length ?? 0;
  return JSON.stringify({ text: `Given V = 12 V and R = 6 ohm. By Ohm's law $I = \\frac{V}{R} = 2$ A. (mock transcription of ${n} image${n === 1 ? "" : "s"})`, hasDiagram: false, diagramLabelled: false, finalAnswerHighlighted: true });
}

/** Awards every other step in full, so partial credit and "missing steps" both get exercised. */
function grade(user: string): string {
  const input = JSON.parse(user.slice(user.indexOf("INPUT:") + 6).split("\n\n")[0] ?? "{}") as { scheme: Array<{ marks: number }> };
  return JSON.stringify({
    steps: input.scheme.map((s, i) => ({ index: i, awarded: i % 2 === 0 ? s.marks : 0, evidence: i % 2 === 0 ? "I = V/R" : "not found", comment: { en: i % 2 === 0 ? "Correct." : "This step is missing.", hi: i % 2 === 0 ? "सही।" : "यह चरण छूटा है।" } })),
    presentation: { units: { ok: true, note: { en: "Units are given.", hi: "इकाइयाँ दी गई हैं।" } }, finalAnswer: { stated: true, note: { en: "Final answer is stated.", hi: "अंतिम उत्तर लिखा है।" } } },
    feedback: { en: "Good start; add the missing step next time.", hi: "अच्छी शुरुआत; अगली बार छूटा हुआ चरण जोड़ें।" },
    confidence: "high",
  });
}

export function mockComplete(req: LlmRequest): LlmResult {
  const text = req.role === "vision" ? transcribe(req) : req.user.includes("SPEC:") ? generate(req.user) : req.user.includes("GRADE:") ? grade(req.user) : solve(req.user);
  return { text, inputTokens: tokens(req.system) + tokens(req.user), outputTokens: tokens(text) };
}
