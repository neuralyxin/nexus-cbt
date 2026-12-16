import type { Bilingual } from "./types";

export interface InsightStrength {
  chapterId: string;
  title: Bilingual;
  evidence: Bilingual;
}

export interface InsightFocus {
  chapterId: string;
  topicId: string | null;
  title: Bilingual;
  /** The numbers behind the recommendation, so it never reads as generic advice. */
  evidence: Bilingual;
  whatToRevise: Bilingual;
  ncertRef: { class: number; chapter: number; section: Bilingual };
  action: { count: number; chapterId: string; topicIds: string[] };
}

export interface InsightPlanDay {
  day: number;
  chapterId: string;
  minutes: number;
  task: Bilingual;
}

export interface InsightNextTest {
  subject: string;
  chapterId: string;
  topicIds: string[];
  count: number;
  reason: Bilingual;
}

export interface InsightData {
  version: 1;
  /** "ai" when a model wrote the guidance, "rules" when only the computed fallback was available. */
  source: "ai" | "rules";
  strengths: InsightStrength[];
  focus: InsightFocus[];
  plan: InsightPlanDay[];
  next: InsightNextTest | null;
}
