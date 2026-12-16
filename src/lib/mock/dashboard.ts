import { getChapter } from "@/data/syllabus";
import type {
  ActionRec,
  Bilingual,
  ChapterRef,
  ChapterStat,
  ClassLevel,
  DashboardData,
  DayState,
  RecentResult,
  Stream,
  SubjectId,
  UpcomingTest,
  WeaknessData,
} from "@/lib/types";

// MOCK DATA. Chapter numbers follow the NCERT 2023-24 rationalised textbooks; Phase 4 replaces
// this with the versioned UPMSP syllabus seed. Nothing here is a real student's record.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const bi = (en: string, hi: string): Bilingual => ({ en, hi });

/** Chapter references come from the syllabus data so names can never drift from the official ones. */
function ref(id: string): ChapterRef {
  const c = getChapter(id);
  if (!c) throw new Error(`mock data references unknown chapter ${id}`);
  return { subject: c.subject, classLevel: c.classLevel, num: c.num, name: c.name };
}

const CH = {
  phy12_01: ref("phy12-01"),
  phy12_03: ref("phy12-03"),
  phy12_06: ref("phy12-06"),
  phy12_09: ref("phy12-09"),
  phy11_06: ref("phy11-06"),
  chem12_01: ref("chem12-01"),
  chem12_02: ref("chem12-02"),
  chem12_05: ref("chem12-05"),
  chem12_08: ref("chem12-08"),
  chem12_10: ref("chem12-10"),
  mat12_04: ref("mat12-04"),
  mat12_06: ref("mat12-06"),
  mat12_07: ref("mat12-07"),
  mat12_09: ref("mat12-09"),
  bio12_02: ref("bio12-02"),
  bio12_04: ref("bio12-04"),
  bio12_05: ref("bio12-05"),
  bio12_07: ref("bio12-07"),
  bio12_10: ref("bio12-10"),
  bio12_12: ref("bio12-12"),
} satisfies Record<string, ChapterRef>;

function chapterStat(id: keyof typeof CH, accuracy: number, attempts: number, avgSec: number, trend: number): ChapterStat {
  return { ...CH[id], id: id.replace("_", "-"), accuracy, attempts, avgSec, trend };
}

/** Monday-first index of today, 0..6. */
function mondayIndex(now: number): number {
  return (new Date(now).getDay() + 6) % 7;
}

function weekStates(now: number, empty: boolean): DayState[] {
  const today = mondayIndex(now);
  return Array.from({ length: 7 }, (_, i): DayState => {
    if (i === today) return "today";
    if (i > today) return "upcoming";
    if (empty) return "missed";
    // One freeze used earlier this week, so the freeze story is visible.
    return i === 1 && today >= 3 ? "frozen" : "done";
  });
}

function upcomingTests(stream: Stream, now: number): UpcomingTest[] {
  const at = (days: number, hour: number) => {
    const d = new Date(now + days * DAY);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  };
  // Starts 2 days 4 hours from now so the countdown reads naturally.
  const nextStart = now + 2 * DAY + 4 * HOUR;

  const boardLive: UpcomingTest = {
    id: "ub-phy-ut2",
    title: bi("UP Board Physics Unit Test 2 (Class 12)", "यूपी बोर्ड भौतिक विज्ञान इकाई परीक्षा 2 (कक्षा 12)"),
    pattern: "UP_BOARD",
    startsAt: now - 1 * HOUR,
    windowEndsAt: now + 20 * HOUR,
    durationMin: 90,
    questions: 20,
    subjects: ["physics"],
    chapters: [CH.phy12_01, CH.phy12_03, CH.phy12_06],
    marking: [bi("Objective: +1 per correct answer, no negative marking", "वस्तुनिष्ठ: प्रत्येक सही उत्तर पर +1, ऋणात्मक अंकन नहीं"), bi("Written: step-wise marks, 3 and 5 mark questions", "लिखित: चरणबद्ध अंक, 3 और 5 अंक के प्रश्न")],
  };

  if (stream === "PCB") {
    return [
      boardLive,
      {
        id: "neet-fs-4",
        title: bi("NEET Full Syllabus Mock #4", "नीट पूर्ण पाठ्यक्रम मॉक #4"),
        pattern: "NEET",
        startsAt: nextStart,
        windowEndsAt: nextStart + 6 * HOUR,
        durationMin: 180,
        questions: 180,
        subjects: ["physics", "chemistry", "biology"],
        chapters: [CH.phy12_03, CH.phy12_09, CH.chem12_02, CH.chem12_08, CH.bio12_04, CH.bio12_05, CH.bio12_12],
        marking: [bi("+4 for each correct answer, −1 for each wrong answer", "प्रत्येक सही उत्तर पर +4, प्रत्येक गलत उत्तर पर −1"), bi("Unattempted questions score 0", "अनुत्तरित प्रश्न पर 0 अंक")],
      },
      {
        id: "ub-bio-ct3",
        title: bi("UP Board Biology Chapter Test: Human Reproduction", "यूपी बोर्ड जीव विज्ञान अध्याय परीक्षा: मानव जनन"),
        pattern: "UP_BOARD",
        startsAt: at(5, 16),
        windowEndsAt: at(5, 22),
        durationMin: 60,
        questions: 25,
        subjects: ["biology"],
        chapters: [CH.bio12_02],
        marking: [bi("Objective: +1 per correct answer, no negative marking", "वस्तुनिष्ठ: प्रत्येक सही उत्तर पर +1, ऋणात्मक अंकन नहीं")],
      },
      {
        id: "neet-chem-ct",
        title: bi("NEET Chemistry Sectional: Organic Reactions", "नीट रसायन विज्ञान सेक्शनल: कार्बनिक अभिक्रियाएँ"),
        pattern: "NEET",
        startsAt: at(11, 10),
        windowEndsAt: at(11, 20),
        durationMin: 45,
        questions: 45,
        subjects: ["chemistry"],
        chapters: [CH.chem12_08, CH.chem12_10],
        marking: [bi("+4 for each correct answer, −1 for each wrong answer", "प्रत्येक सही उत्तर पर +4, प्रत्येक गलत उत्तर पर −1")],
      },
      {
        id: "neet-fs-5",
        title: bi("NEET Full Syllabus Mock #5", "नीट पूर्ण पाठ्यक्रम मॉक #5"),
        pattern: "NEET",
        startsAt: at(18, 14),
        windowEndsAt: at(18, 22),
        durationMin: 180,
        questions: 180,
        subjects: ["physics", "chemistry", "biology"],
        chapters: [CH.phy12_06, CH.chem12_05, CH.bio12_07, CH.bio12_10],
        marking: [bi("+4 for each correct answer, −1 for each wrong answer", "प्रत्येक सही उत्तर पर +4, प्रत्येक गलत उत्तर पर −1")],
      },
    ];
  }

  return [
    boardLive,
    {
      id: "jeem-fs-6",
      title: bi("JEE Main Full Syllabus Mock #6", "जेईई मेन पूर्ण पाठ्यक्रम मॉक #6"),
      pattern: "JEE_MAIN",
      startsAt: nextStart,
      windowEndsAt: nextStart + 6 * HOUR,
      durationMin: 180,
      questions: 75,
      subjects: ["physics", "chemistry", "maths"],
      chapters: [CH.phy12_03, CH.phy11_06, CH.chem12_02, CH.chem12_05, CH.mat12_06, CH.mat12_07],
      marking: [bi("MCQ: +4 correct, −1 wrong", "बहुविकल्पीय: सही +4, गलत −1"), bi("Numerical: +4 correct, no negative marking", "संख्यात्मक: सही +4, ऋणात्मक अंकन नहीं")],
    },
    {
      id: "ub-mat-ct2",
      title: bi("UP Board Maths Chapter Test: Integrals", "यूपी बोर्ड गणित अध्याय परीक्षा: समाकलन"),
      pattern: "UP_BOARD",
      startsAt: at(5, 16),
      windowEndsAt: at(5, 22),
      durationMin: 60,
      questions: 15,
      subjects: ["maths"],
      chapters: [CH.mat12_07],
      marking: [bi("Written: step-wise marks, 3 and 5 mark questions", "लिखित: चरणबद्ध अंक, 3 और 5 अंक के प्रश्न")],
    },
    {
      id: "jeea-p1-2",
      title: bi("JEE Advanced Paper 1 Practice #2", "जेईई एडवांस्ड पेपर 1 अभ्यास #2"),
      pattern: "JEE_ADV",
      startsAt: at(12, 9),
      windowEndsAt: at(12, 20),
      durationMin: 180,
      questions: 54,
      subjects: ["physics", "chemistry", "maths"],
      chapters: [CH.phy12_06, CH.phy12_09, CH.chem12_08, CH.mat12_09],
      marking: [bi("Single-correct: +3 correct, −1 wrong", "एकल-सही: सही +3, गलत −1"), bi("Multi-correct: partial marking, up to +4", "बहु-सही: आंशिक अंकन, अधिकतम +4")],
    },
    {
      id: "jeem-fs-7",
      title: bi("JEE Main Full Syllabus Mock #7", "जेईई मेन पूर्ण पाठ्यक्रम मॉक #7"),
      pattern: "JEE_MAIN",
      startsAt: at(19, 14),
      windowEndsAt: at(19, 22),
      durationMin: 180,
      questions: 75,
      subjects: ["physics", "chemistry", "maths"],
      chapters: [CH.phy12_01, CH.chem12_01, CH.chem12_10, CH.mat12_04, CH.mat12_09],
      marking: [bi("MCQ: +4 correct, −1 wrong", "बहुविकल्पीय: सही +4, गलत −1"), bi("Numerical: +4 correct, no negative marking", "संख्यात्मक: सही +4, ऋणात्मक अंकन नहीं")],
    },
  ];
}

function weakness(stream: Stream): WeaknessData {
  const common = {
    summary: {
      accuracy: { value: 66, delta: 4 },
      avgSec: { value: 84, targetSec: 90, delta: -6 },
      attempted: { value: 142, delta: 23 },
    },
    mistakes: [
      { type: "conceptual" as const, count: 24 },
      { type: "calculation" as const, count: 17 },
      { type: "misread" as const, count: 9 },
      { type: "time" as const, count: 8 },
      { type: "skipped" as const, count: 5 },
    ],
  };

  const kirchhoff: ActionRec = {
    id: "act-kirchhoff",
    subject: "physics",
    title: bi("Revise Kirchhoff's rules", "किरचॉफ के नियम दोहराएँ"),
    reference: bi("Class 12 Physics · Ch 3 Current Electricity · Kirchhoff's Rules", "कक्षा 12 भौतिक विज्ञान · अध्याय 3 विद्युत धारा · किरचॉफ के नियम"),
    evidence: bi("41% over 18 questions. 5 of your 7 errors here were conceptual.", "18 प्रश्नों में 41%। यहाँ आपकी 7 में से 5 गलतियाँ संकल्पनात्मक थीं।"),
    cta: bi("Start 15-question focused test", "15 प्रश्नों का केंद्रित टेस्ट शुरू करें"),
    href: "/tests/new?subject=physics&chapter=phy12-03&topic=phy12-03-kirchhoff&count=15",
  };

  if (stream === "PCB") {
    return {
      ...common,
      chapters: [
        chapterStat("phy12_03", 41, 18, 112, -3),
        chapterStat("bio12_05", 44, 16, 96, 2),
        chapterStat("chem12_02", 49, 16, 105, 5),
        chapterStat("phy12_06", 52, 14, 98, -1),
        chapterStat("bio12_04", 57, 21, 71, 6),
        chapterStat("chem12_08", 60, 19, 88, 0),
        chapterStat("bio12_07", 61, 13, 64, 3),
        chapterStat("chem12_10", 69, 12, 58, 4),
        chapterStat("phy12_09", 71, 17, 92, -2),
        chapterStat("bio12_12", 76, 15, 52, 2),
        chapterStat("bio12_02", 83, 22, 49, 5),
        chapterStat("bio12_10", 0, 4, 60, 0),
      ],
      actions: [
        kirchhoff,
        {
          id: "act-lac",
          subject: "biology",
          title: bi("Revisit transcription and the lac operon", "अनुलेखन और लैक ओपेरॉन दोहराएँ"),
          reference: bi("Class 12 Biology · Ch 5 Molecular Basis of Inheritance · Regulation of Gene Expression", "कक्षा 12 जीव विज्ञान · अध्याय 5 वंशागति के आणविक आधार · जीन अभिव्यक्ति का नियमन"),
          evidence: bi("44% over 16 questions. Most misses were on inducer and repressor roles.", "16 प्रश्नों में 44%। अधिकतर गलतियाँ इंड्यूसर और रिप्रेसर की भूमिका पर थीं।"),
          cta: bi("Start 15-question focused test", "15 प्रश्नों का केंद्रित टेस्ट शुरू करें"),
          href: "/tests/new?subject=biology&chapter=bio12-05&topic=bio12-05-lac-operon&count=15",
        },
        {
          id: "act-nernst",
          subject: "chemistry",
          title: bi("Practise the Nernst equation and cell EMF", "नर्न्स्ट समीकरण और सेल का विद्युत वाहक बल अभ्यास करें"),
          reference: bi("Class 12 Chemistry · Ch 2 Electrochemistry · Nernst Equation", "कक्षा 12 रसायन विज्ञान · अध्याय 2 वैद्युतरसायन · नर्न्स्ट समीकरण"),
          evidence: bi("49% over 16 questions. 4 calculation slips with concentration terms.", "16 प्रश्नों में 49%। सांद्रता वाले पदों में 4 गणना की चूकें।"),
          cta: bi("Start 10-question focused test", "10 प्रश्नों का केंद्रित टेस्ट शुरू करें"),
          href: "/tests/new?subject=chemistry&chapter=chem12-02&topic=chem12-02-nernst&count=10",
        },
      ],
    };
  }

  return {
    ...common,
    chapters: [
      chapterStat("phy12_03", 41, 18, 112, -3),
      chapterStat("phy11_06", 47, 22, 118, 1),
      chapterStat("chem12_02", 49, 16, 105, 5),
      chapterStat("mat12_07", 54, 25, 132, 4),
      chapterStat("phy12_06", 52, 14, 98, -1),
      chapterStat("chem12_05", 58, 12, 74, 2),
      chapterStat("mat12_06", 63, 20, 121, 3),
      chapterStat("phy12_09", 71, 17, 92, -2),
      chapterStat("chem12_01", 78, 15, 61, 5),
      chapterStat("phy12_01", 82, 19, 66, 3),
      chapterStat("mat12_04", 86, 19, 77, 1),
      chapterStat("mat12_09", 0, 6, 140, 0),
    ],
    actions: [
      kirchhoff,
      {
        id: "act-integrals",
        subject: "maths",
        title: bi("Practise integration by parts and partial fractions", "खंडशः समाकलन और आंशिक भिन्न का अभ्यास करें"),
        reference: bi("Class 12 Maths · Ch 7 Integrals · Methods of Integration", "कक्षा 12 गणित · अध्याय 7 समाकलन · समाकलन की विधियाँ"),
        evidence: bi("54% over 25 questions, averaging 132 s each. Time pressure is the main cost.", "25 प्रश्नों में 54%, औसतन 132 सेकंड प्रति प्रश्न। मुख्य समस्या समय का दबाव है।"),
        cta: bi("Start 15-question focused test", "15 प्रश्नों का केंद्रित टेस्ट शुरू करें"),
        href: "/tests/new?subject=maths&chapter=mat12-07&topic=mat12-07-methods&count=15",
      },
      {
        id: "act-nernst",
        subject: "chemistry",
        title: bi("Practise the Nernst equation and cell EMF", "नर्न्स्ट समीकरण और सेल का विद्युत वाहक बल अभ्यास करें"),
        reference: bi("Class 12 Chemistry · Ch 2 Electrochemistry · Nernst Equation", "कक्षा 12 रसायन विज्ञान · अध्याय 2 वैद्युतरसायन · नर्न्स्ट समीकरण"),
        evidence: bi("49% over 16 questions. 4 calculation slips with concentration terms.", "16 प्रश्नों में 49%। सांद्रता वाले पदों में 4 गणना की चूकें।"),
        cta: bi("Start 10-question focused test", "10 प्रश्नों का केंद्रित टेस्ट शुरू करें"),
        href: "/tests/new?subject=chemistry&chapter=chem12-02&topic=chem12-02-nernst&count=10",
      },
    ],
  };
}

function recent(stream: Stream, now: number): RecentResult[] {
  if (stream === "PCB") {
    return [
      { id: "r-neet-3", title: bi("NEET Full Syllabus Mock #3", "नीट पूर्ण पाठ्यक्रम मॉक #3"), pattern: "NEET", takenAt: now - 3 * DAY, score: 412, total: 720 },
      { id: "r-ub-chem", title: bi("UP Board Chemistry Half-Yearly Mock", "यूपी बोर्ड रसायन विज्ञान अर्धवार्षिक मॉक"), pattern: "UP_BOARD", takenAt: now - 6 * DAY, score: 54, total: 70 },
      { id: "r-neet-bio", title: bi("NEET Biology Sectional: Genetics", "नीट जीव विज्ञान सेक्शनल: आनुवंशिकी"), pattern: "NEET", takenAt: now - 9 * DAY, score: 138, total: 180 },
      { id: "r-ub-phy", title: bi("UP Board Physics Unit Test 1", "यूपी बोर्ड भौतिक विज्ञान इकाई परीक्षा 1"), pattern: "UP_BOARD", takenAt: now - 13 * DAY, score: 17, total: 25 },
      { id: "r-neet-2", title: bi("NEET Full Syllabus Mock #2", "नीट पूर्ण पाठ्यक्रम मॉक #2"), pattern: "NEET", takenAt: now - 17 * DAY, score: 376, total: 720 },
    ];
  }
  return [
    { id: "r-jeem-5", title: bi("JEE Main Full Syllabus Mock #5", "जेईई मेन पूर्ण पाठ्यक्रम मॉक #5"), pattern: "JEE_MAIN", takenAt: now - 3 * DAY, score: 148, total: 300 },
    { id: "r-ub-mat", title: bi("UP Board Maths Half-Yearly Mock", "यूपी बोर्ड गणित अर्धवार्षिक मॉक"), pattern: "UP_BOARD", takenAt: now - 6 * DAY, score: 61, total: 80 },
    { id: "r-jeem-phy", title: bi("JEE Main Physics Sectional: Electrostatics", "जेईई मेन भौतिक विज्ञान सेक्शनल: स्थिर वैद्युतिकी"), pattern: "JEE_MAIN", takenAt: now - 9 * DAY, score: 64, total: 100 },
    { id: "r-jeea-1", title: bi("JEE Advanced Paper 1 Practice #1", "जेईई एडवांस्ड पेपर 1 अभ्यास #1"), pattern: "JEE_ADV", takenAt: now - 14 * DAY, score: 52, total: 180 },
    { id: "r-jeem-4", title: bi("JEE Main Full Syllabus Mock #4", "जेईई मेन पूर्ण पाठ्यक्रम मॉक #4"), pattern: "JEE_MAIN", takenAt: now - 17 * DAY, score: 131, total: 300 },
  ];
}

function subjects(stream: Stream) {
  const third: SubjectId = stream === "PCM" ? "maths" : "biology";
  return [
    { subject: "physics" as const, accuracy: 68, chaptersPracticed: 9, chaptersTotal: 14, lastPracticedDaysAgo: 2 },
    { subject: "chemistry" as const, accuracy: 74, chaptersPracticed: 6, chaptersTotal: 10, lastPracticedDaysAgo: 4 },
    third === "maths"
      ? { subject: "maths" as const, accuracy: 61, chaptersPracticed: 8, chaptersTotal: 13, lastPracticedDaysAgo: 1 }
      : { subject: "biology" as const, accuracy: 79, chaptersPracticed: 7, chaptersTotal: 13, lastPracticedDaysAgo: 3 },
  ];
}

export interface MockOptions {
  empty?: boolean;
  /** Override the current streak, to preview the 7 / 30 / 100-day milestone states. */
  streak?: number;
}

export function buildDashboard(stream: Stream, now: number, opts: MockOptions = {}): DashboardData {
  if (opts.empty) {
    const third: SubjectId = stream === "PCM" ? "maths" : "biology";
    const totals: Record<SubjectId, number> = { physics: 14, chemistry: 10, maths: 13, biology: 13 };
    return {
      streak: { current: 0, longest: 0, freezes: 0, week: weekStates(now, true), goalDone: 0, goalTarget: 3, daysToNextFreeze: 7 },
      subjects: (["physics", "chemistry", third] as SubjectId[]).map((subject) => ({
        subject,
        accuracy: null,
        chaptersPracticed: 0,
        chaptersTotal: totals[subject],
        lastPracticedDaysAgo: null,
      })),
      inProgress: null,
      upcoming: [],
      weakness: null,
      recent: [],
    };
  }

  const current = opts.streak ?? 12;
  return {
    streak: {
      current,
      longest: Math.max(21, current),
      freezes: 1,
      week: weekStates(now, false),
      goalDone: 2,
      goalTarget: 3,
      daysToNextFreeze: 7 - (current % 7),
    },
    subjects: subjects(stream),
    // The real in-progress attempt comes from this device (see useActiveAttempt), not mock data.
    inProgress: null,
    upcoming: upcomingTests(stream, now),
    weakness: weakness(stream),
    recent: recent(stream, now),
  };
}

/** Simulates the network. `fail` rejects the call; the caller decides which attempts fail. */
export async function fetchDashboard(now: number, opts: MockOptions & { fail?: boolean }): Promise<Record<Stream, DashboardData>> {
  await new Promise((resolve) => setTimeout(resolve, 600));
  if (opts.fail) throw new Error("mock network failure");
  return { PCM: buildDashboard("PCM", now, opts), PCB: buildDashboard("PCB", now, opts) };
}
