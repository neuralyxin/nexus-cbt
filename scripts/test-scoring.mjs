// Runs with: node scripts/test-scoring.mjs   (Node strips the TypeScript types itself; no test framework needed)
import assert from "node:assert/strict";
import { scoreAttempt, applyEvaluations } from "../src/lib/scoring.ts";

const NEET = { mcq_single: { correct: 4, negative: 1 } };
const ADV = { mcq_single: { correct: 3, negative: 1 }, mcq_multi: { correct: 4, negative: 2, partialPerOption: 1 }, numerical: { correct: 4, negative: 0 } };
const secs = { mcq_single: 60, mcq_multi: 200, numerical: 220, written: 360 };
const q = (id, type, answer, extra = {}) => ({ id, type, answer, subject: "physics", chapterId: "phy12-03", topicIds: ["phy12-03-kirchhoff"], ...extra });
const opt = (...ids) => ({ response: { kind: "options", ids }, marked: false, timeSpentSec: 50 });
const num = (v, t = 100) => ({ response: { kind: "number", value: v }, marked: false, timeSpentSec: t });
const run = (marking, questions, answers) => scoreAttempt({ pattern: "T", marking, secondsPerQuestion: secs, questions, answers });
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("  ok", name); };

test("NEET +4 / -1 / 0: correct, wrong, skipped", () => {
  const r = run(NEET, [q("a", "mcq_single", "B"), q("b", "mcq_single", "C"), q("c", "mcq_single", "A")], { a: opt("B"), b: opt("D"), c: undefined });
  assert.equal(r.totals.marks, 3); assert.equal(r.totals.maxMarks, 12);
  assert.deepEqual([r.totals.correct, r.totals.incorrect, r.totals.skipped, r.totals.attempted], [1, 1, 1, 2]);
  assert.equal(r.totals.accuracyOnAttempted, 0.5); assert.equal(r.totals.accuracyOverall, 1 / 3);
});
test("a single-answer question with two options chosen is wrong", () => {
  const r = run(NEET, [q("a", "mcq_single", "B")], { a: opt("A", "B") });
  assert.equal(r.questions[0].outcome, "incorrect"); assert.equal(r.totals.marks, -1);
});
test("multi-correct: full, partial, wrong-option penalty, nothing", () => {
  const qs = [q("f", "mcq_multi", "A,C"), q("p", "mcq_multi", "A,C,D"), q("w", "mcq_multi", "A,C"), q("n", "mcq_multi", "A,C")];
  const r = run(ADV, qs, { f: opt("C", "A"), p: opt("A", "D"), w: opt("A", "B"), n: undefined });
  assert.deepEqual(r.questions.map((x) => [x.outcome, x.marks]), [["correct", 4], ["partial", 2], ["incorrect", -2], ["skipped", 0]]);
});
test("multi-correct without a partial rule: an incomplete pick is simply wrong", () => {
  const r = run({ mcq_multi: { correct: 4, negative: 1 } }, [q("p", "mcq_multi", "A,C")], { p: opt("A") });
  assert.deepEqual([r.questions[0].outcome, r.questions[0].marks], ["incorrect", -1]);
});
test("numerical: tolerance, wrong value, zero negative marking", () => {
  const qs = [q("a", "numerical", "98"), q("b", "numerical", "98"), q("c", "numerical", "1.6e-19")];
  const r = run(ADV, qs, { a: num("98.4"), b: num("90"), c: num("1.6e-19") });
  assert.deepEqual(r.questions.map((x) => [x.outcome, x.marks]), [["correct", 4], ["incorrect", 0], ["correct", 4]]);
});
test("non-numeric text in a numerical answer is wrong, not a crash", () => {
  const r = run(ADV, [q("a", "numerical", "5")], { a: num("abc") });
  assert.equal(r.questions[0].outcome, "incorrect");
});
test("written questions are pending: no marks, not counted in accuracy or maximum", () => {
  const written = { response: { kind: "written", text: "Step 1", photoIds: [] }, marked: false, timeSpentSec: 300 };
  const r = run({ ...NEET, mcq_single: { correct: 1, negative: 0 } }, [q("a", "mcq_single", "A"), q("w", "written", "x")], { a: opt("A"), w: written });
  assert.equal(r.totals.pending, 1); assert.equal(r.totals.maxMarks, 1); assert.equal(r.totals.accuracyOverall, 1); assert.equal(r.totals.targetSec, 60);
});
test("an untouched written question is skipped, not pending", () => {
  const r = run(NEET, [q("w", "written", "x")], {});
  assert.equal(r.totals.skipped, 1); assert.equal(r.totals.pending, 0);
});
test("fast wrong answers are flagged as probable guesses; slow wrong ones are not", () => {
  const fast = { response: { kind: "options", ids: ["D"] }, marked: false, timeSpentSec: 10 };
  const slow = { response: { kind: "options", ids: ["D"] }, marked: false, timeSpentSec: 55 };
  const r = run(NEET, [q("f", "mcq_single", "A"), q("s", "mcq_single", "A")], { f: fast, s: slow });
  assert.deepEqual(r.guessing.questionIds, ["f"]); assert.equal(r.guessing.fastWrong, 1);
});
test("breakdown by subject, chapter and topic uses attempted-only accuracy", () => {
  const qs = [q("a", "mcq_single", "A"), q("b", "mcq_single", "A"), q("c", "mcq_single", "A", { subject: "chemistry", chapterId: "chem12-02", topicIds: ["chem12-02-nernst"] })];
  const r = run(NEET, qs, { a: opt("A"), b: opt("B"), c: undefined });
  const phy = r.bySubject.find((g) => g.id === "physics"); const chem = r.bySubject.find((g) => g.id === "chemistry");
  assert.equal(phy.accuracyOnAttempted, 0.5); assert.equal(chem.accuracyOnAttempted, null);
  assert.equal(r.byChapter.find((g) => g.id === "phy12-03").attempted, 2);
  assert.equal(r.byTopic.find((g) => g.id === "chem12-02-nernst").skipped, 1);
});
test("the rules used are recorded, so a later rule change cannot rewrite this result", () => {
  const r = run(NEET, [q("a", "mcq_single", "A")], { a: opt("A") });
  assert.deepEqual(r.markingUsed, NEET);
});
test("a missing rule for a used type is an error, not a silent zero", () => {
  assert.throws(() => run({}, [q("a", "mcq_single", "A")], { a: opt("A") }), /No marking rule/);
});

test("bonus: full marks for anyone who attempted, nothing for a skip", () => {
  const r = run(NEET, [q("a", "mcq_single", "A", { bonus: true }), q("b", "mcq_single", "A", { bonus: true })], { a: opt("D"), b: undefined });
  assert.deepEqual(r.questions.map((x) => [x.outcome, x.marks]), [["correct", 4], ["skipped", 0]]);
});
const WRITE = { mcq_single: { correct: 1, negative: 0 } };
const wr = { response: { kind: "written", text: "answer", photoIds: [] }, marked: false, timeSpentSec: 200 };
const base = () => run(WRITE, [q("m", "mcq_single", "A"), q("w", "written", "x", { subject: "chemistry", chapterId: "chem12-02", topicIds: ["chem12-02-nernst"] })], { m: opt("A"), w: wr });
const meta = { w: { subject: "chemistry", chapterId: "chem12-02", topicIds: ["chem12-02-nernst"] } };
test("evaluated written marks overlay: partial credit updates totals, counts and groups", () => {
  const r = applyEvaluations(base(), meta, [{ questionId: "w", marks: 2, maxMarks: 3 }]);
  assert.deepEqual([r.totals.marks, r.totals.maxMarks, r.totals.pending, r.totals.partial, r.totals.attempted], [3, 4, 0, 1, 2]);
  assert.equal(r.totals.accuracyOnAttempted, 0.5); assert.equal(r.totals.estimatedMarks, 2); assert.equal(r.totals.estimatedMax, 3);
  assert.equal(r.questions[1].estimated, true); assert.equal(r.questions[1].outcome, "partial");
  assert.equal(r.bySubject.find((g) => g.id === "chemistry").marks, 2);
  assert.equal(r.byTopic.find((g) => g.id === "chem12-02-nernst").attempted, 1);
});
test("evaluation: full marks is correct, zero is incorrect, and marks are clamped to the maximum", () => {
  assert.equal(applyEvaluations(base(), meta, [{ questionId: "w", marks: 3, maxMarks: 3 }]).questions[1].outcome, "correct");
  assert.equal(applyEvaluations(base(), meta, [{ questionId: "w", marks: 0, maxMarks: 3 }]).questions[1].outcome, "incorrect");
  assert.equal(applyEvaluations(base(), meta, [{ questionId: "w", marks: 99, maxMarks: 3 }]).totals.marks, 4);
});
test("evaluation: the stored result is untouched and re-applying is a no-op", () => {
  const b = base(); const snapshot = JSON.stringify(b);
  const once = applyEvaluations(b, meta, [{ questionId: "w", marks: 2, maxMarks: 3 }]);
  assert.equal(JSON.stringify(b), snapshot);
  assert.deepEqual(applyEvaluations(once, meta, [{ questionId: "w", marks: 1, maxMarks: 3 }]), once);
});
test("evaluation for a question that was never pending (skipped or unknown) is ignored", () => {
  const r = run(WRITE, [q("w", "written", "x")], {});
  assert.deepEqual(applyEvaluations(r, { w: meta.w }, [{ questionId: "w", marks: 3, maxMarks: 3 }]), r);
});
console.log(`${n} scoring tests passed`);
