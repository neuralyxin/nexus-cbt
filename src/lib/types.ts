export type Locale = "en" | "hi";
export type LangMode = Locale | "both";
export type Bilingual = { en: string; hi: string };

export type Stream = "PCM" | "PCB";
export type ClassLevel = 11 | 12;
export type SubjectId = "physics" | "chemistry" | "maths" | "biology";
export type ExamTarget = "UP_BOARD" | "JEE_MAIN" | "JEE_ADV" | "NEET";

export interface Profile {
  stream: Stream;
  classLevel: ClassLevel;
  targets: ExamTarget[];
}

export type DayState = "done" | "frozen" | "missed" | "today" | "upcoming";

export interface StreakData {
  current: number;
  longest: number;
  freezes: number;
  /** Mon..Sun */
  week: DayState[];
  goalDone: number;
  goalTarget: number;
  /** Days of streak left before the next freeze is earned. */
  daysToNextFreeze: number;
}

export interface SubjectStat {
  subject: SubjectId;
  /** null until the student has attempted enough questions. */
  accuracy: number | null;
  chaptersPracticed: number;
  chaptersTotal: number;
  lastPracticedDaysAgo: number | null;
}

export interface InProgressTest {
  id: string;
  title: Bilingual;
  answered: number;
  total: number;
}

export interface ChapterRef {
  subject: SubjectId;
  classLevel: ClassLevel;
  num: number;
  name: Bilingual;
}

export interface UpcomingTest {
  id: string;
  title: Bilingual;
  pattern: ExamTarget;
  startsAt: number;
  windowEndsAt: number;
  durationMin: number;
  questions: number;
  subjects: SubjectId[];
  chapters: ChapterRef[];
  marking: Bilingual[];
}

export interface ChapterStat extends ChapterRef {
  id: string;
  accuracy: number;
  attempts: number;
  avgSec: number;
  /** Percentage-point change vs last week. */
  trend: number | null;
}

export type MistakeType = "conceptual" | "calculation" | "misread" | "time" | "skipped";

export interface WeaknessSummary {
  accuracy: { value: number; delta: number | null };
  avgSec: { value: number; targetSec: number; delta: number | null };
  attempted: { value: number; delta: number | null };
}

export interface ActionRec {
  id: string;
  subject: SubjectId;
  title: Bilingual;
  reference: Bilingual;
  evidence: Bilingual;
  cta: Bilingual;
  href: string;
}

export interface WeaknessData {
  summary: WeaknessSummary;
  chapters: ChapterStat[];
  mistakes: Array<{ type: MistakeType; count: number }>;
  actions: ActionRec[];
}

export interface RecentResult {
  id: string;
  title: Bilingual;
  pattern: ExamTarget;
  takenAt: number;
  score: number;
  total: number;
}

export interface DashboardData {
  streak: StreakData;
  subjects: SubjectStat[];
  inProgress: InProgressTest | null;
  upcoming: UpcomingTest[];
  weakness: WeaknessData | null;
  recent: RecentResult[];
}
