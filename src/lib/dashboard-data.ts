import type { DashboardData, ExamTarget, SubjectId, Stream, MistakeType, ChapterStat, RecentResult } from "./types";
import type { SyllabusChapter } from "../data/syllabus";
import type { AttemptResult } from "./scoring";

const day = (ms: number) => Math.floor((ms + 330 * 60000) / 86400000);
const percent = (correct: number, count: number) => Math.round(100 * correct / count);
type Activity = { id: string; takenAt: number; pattern: ExamTarget; result: AttemptResult };
const counts = () => ({ correct: 0, attempted: 0, seconds: 0, target: 0, total: 0 });
type Counts = ReturnType<typeof counts>;

export function dashboardData(history: Activity[], chapters: SyllabusChapter[], stream: Stream, mistakes: Array<{type: MistakeType; count: number}>, now: number): DashboardData {
  const today = day(now);
  const monday = today - (today + 3) % 7;
  const days = new Set<number>();
  const subjects: SubjectId[] = ["physics", "chemistry", stream === "PCM" ? "maths" : "biology"];
  const scope = chapters.filter(c => !c.retired && subjects.includes(c.subject));
  const stats = new Map(scope.map(c => [c.id, { chapter: c, all: counts(), week: counts(), previous: counts(), last: -1 }]));
  const all = counts(), week = counts(), previous = counts();
  let goalDone = 0;
  for (const { takenAt, result } of history) {
    const date = day(takenAt);
    if (result.totals.attempted + result.totals.pending > 0) {
      days.add(date);
      if (date === today) goalDone++;
    }
    for (const g of result.byChapter) {
      const stat = stats.get(g.id);
      if (!stat) continue;
      if (g.attempted) stat.last = Math.max(stat.last, date);
      const targets: Counts[] = [all, stat.all];
      if (date >= monday) targets.push(week, stat.week);
      else if (date >= monday - 7) targets.push(previous, stat.previous);
      for (const t of targets) {
        t.correct += g.correct;
        t.attempted += g.attempted;
        t.total += g.total;
        t.seconds += g.timeSpentSec;
        t.target += g.targetSec;
      }
    }
  }
  let current = 0, longest = 0;
  for (let i = days.has(today) ? today : today - 1; days.has(i); i--) current++;
  for (const date of days) {
    if (days.has(date - 1)) continue;
    let length = 1;
    while (days.has(date + length)) length++;
    longest = Math.max(longest, length);
  }
  const accuracy = (g: Counts) => percent(g.correct, g.attempted);
  const avg = (g: Counts) => Math.round(g.seconds / g.total);
  const trend = (a: Counts, b: Counts) => a.attempted && b.attempted ? accuracy(a) - accuracy(b) : null;
  const rows: ChapterStat[] = [];
  for (const {chapter, all, week, previous} of stats.values()) {
    if (!all.attempted) continue;
    const {id, subject, classLevel, name, num} = chapter;
    rows.push({ id, subject, classLevel, name, num, attempts: all.attempted, accuracy: accuracy(all), avgSec: avg(all), trend: trend(week, previous) });
  }
  const actions = rows.filter(c => c.accuracy < 100).sort((a,b) => a.accuracy - b.accuracy).slice(0,3).map(c => ({
    id: c.id, subject: c.subject, title: c.name,
    reference: { en: "Class " + c.classLevel + " · Chapter " + c.num, hi: "कक्षा " + c.classLevel + " · अध्याय " + c.num },
    evidence: { en: c.accuracy + "% accuracy across " + c.attempts + " attempts", hi: c.attempts + " प्रयासों में " + c.accuracy + "% सही" },
    cta: { en: "Practise 10 questions", hi: "10 प्रश्नों का अभ्यास करें" },
    href: "/tests/new?subject=" + c.subject + "&chapter=" + c.id + "&count=10",
  }));
  const recent: RecentResult[] = history.slice(0,5).map(({id, pattern, takenAt, result: { totals }}) => ({
    id, pattern, takenAt, score: totals.marks, total: totals.maxMarks,
    title: totals.pending ? { en: "Written marks pending", hi: "लिखित मूल्यांकन बाकी है" } : { en: "Practice test", hi: "अभ्यास टेस्ट" },
  }));
  return {
    streak: { current, longest, goalDone, goalTarget: 1, freezes: 0, daysToNextFreeze: 0,
      week: Array.from({length: 7}, (_,i) => days.has(monday+i) ? "done" : monday+i === today ? "today" : monday+i < today ? "missed" : "upcoming") },
    subjects: subjects.map(subject => {
      const mine = [...stats.values()].filter(s => s.chapter.subject === subject && s.last >= 0);
      const attempted = mine.reduce((sum,s) => sum + s.all.attempted, 0);
      return { subject, chaptersTotal: scope.filter(c => c.subject === subject).length, chaptersPracticed: mine.length,
        accuracy: attempted ? percent(mine.reduce((sum,s) => sum + s.all.correct, 0), attempted) : null,
        lastPracticedDaysAgo: mine.length ? today - Math.max(...mine.map(s => s.last)) : null };
    }),
    inProgress: null, upcoming: [], recent,
    weakness: !all.attempted ? null : { chapters: rows, mistakes, actions, summary: {
      accuracy: { value: accuracy(all), delta: null },
      avgSec: { value: avg(all), targetSec: Math.round(all.target / all.total), delta: null },
      attempted: { value: week.attempted, delta: previous.attempted ? week.attempted - previous.attempted : null },
    }},
  };
}
