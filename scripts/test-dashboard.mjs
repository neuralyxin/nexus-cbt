import assert from "node:assert/strict";
import { dashboardData } from "../src/lib/dashboard-data.ts";
import { scoreAttempt } from "../src/lib/scoring.ts";

const now = Date.parse("2026-12-14T00:05:00+05:30");
const chapters = ["physics", "biology"].map(subject => ({ id: subject, subject, name: {en: subject, hi: subject}, num: 1, classLevel: 12 }));
function activity(subject, minutes, ids) {
  const result = scoreAttempt({
    pattern: "NEET", marking: {mcq_single: {correct: 4, negative: 1}}, secondsPerQuestion: {mcq_single: 60},
    questions: [{id: "q", type: "mcq_single", answer: "B", subject, chapterId: subject, topicIds: []}],
    answers: {q: { response: {kind: "options", ids}, timeSpentSec: 15, marked: false }},
  });
  return {id: String(minutes), pattern: "NEET", takenAt: now - minutes*60000, result};
}
const build = (history, stream = "PCM") => dashboardData(history, chapters, stream, [], now);
assert.equal(build([]).weakness, null);
assert.deepEqual(build([]).recent, []);
assert.equal(build([activity("physics", 0, [])]).streak.current, 0);
const history = [activity("biology", 0, ["A"]), activity("physics", 2, ["B"]), activity("physics", 10, ["A"])];
const pcm = build(history);
assert.equal(pcm.streak.current, 2);
assert.equal(pcm.streak.goalDone, 2);
assert.equal(pcm.weakness.summary.attempted.value, 1);
assert.equal(pcm.weakness.summary.accuracy.value, 50);
assert.equal(pcm.weakness.chapters[0].trend, 100);
assert.equal(pcm.weakness.actions.length, 1);
assert.equal(build(history, "PCB").weakness.summary.accuracy.value, 33);
assert.equal(build(history, "PCB").weakness.actions[0].subject, "biology");
console.log("Dashboard history, stream scope, empty states and IST week boundary passed");
