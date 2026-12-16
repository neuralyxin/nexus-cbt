"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/ui/bi";
import { useDashboard } from "@/lib/use-dashboard";
import { useProfile } from "@/lib/use-profile";
import { EXAM_PATTERNS } from "@/data/exam-patterns";
import type { ExamTarget, InProgressTest, Profile, SubjectId } from "@/lib/types";
import { OfflineBanner } from "@/components/pwa";
import { Achievements, AchievementsSkeleton } from "./achievements";
import { CardError } from "./card-error";
import { ExamCountdown, ExamCountdownSkeleton } from "./exam-countdown";
import { FocusTimer, FocusTimerSkeleton } from "./focus-timer";
import { Onboarding } from "./onboarding";
import { QuickStart, QuickStartSkeleton } from "./quick-start";
import { RecentResults, RecentResultsSkeleton } from "./recent-results";
import { StreakCard, StreakCardSkeleton } from "./streak-card";
import { SubjectTile, SubjectTileSkeleton } from "./subject-tile";
import { TodaysPlan, TodaysPlanSkeleton } from "./todays-plan";
import { TopBar } from "./top-bar";
import { UpcomingTests, UpcomingTestsSkeleton } from "./upcoming-tests";
import { WeaknessAnalysis, WeaknessEmpty, WeaknessSkeleton } from "./weakness-analysis";
import { cn } from "@/lib/cn";

// Grid slots. DOM order is the mobile priority order (Streak, Quick Start, Subjects, Upcoming,
// Weakness, Recent); desktop positions come from explicit column/row placement.
const SLOT = {
  streak: "md:col-span-2 lg:col-span-4 lg:col-start-1 lg:row-span-2 lg:row-start-1",
  quick: "md:col-span-2 lg:col-span-4 lg:col-start-9 lg:row-start-2",
  s1: "lg:col-span-4 lg:col-start-5 lg:row-start-1",
  s2: "lg:col-span-4 lg:col-start-9 lg:row-start-1",
  s3: "md:col-span-2 lg:col-span-4 lg:col-start-5 lg:row-start-2",
  plan: "md:col-span-2 lg:col-span-5 lg:col-start-1 lg:row-start-3",
  exam: "lg:col-span-3 lg:col-start-6 lg:row-start-3",
  focus: "lg:col-span-4 lg:col-start-9 lg:row-start-3",
  upcoming: "md:col-span-2 lg:col-span-5 lg:col-start-1 lg:row-start-4",
  weakness: "md:col-span-2 lg:col-span-7 lg:col-start-6 lg:row-start-4",
  recent: "md:col-span-2 lg:col-span-12 lg:col-start-1 lg:row-start-5",
  achievements: "md:col-span-2 lg:col-span-12 lg:col-start-1 lg:row-start-6",
} as const;

const GRID = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-6";

function subjectTitleKey(subject: SubjectId): string {
  return `subject.${subject}`;
}

function SkeletonCards() {
  return (
    <>
      <StreakCardSkeleton className={SLOT.streak} />
      <QuickStartSkeleton className={SLOT.quick} />
      <TodaysPlanSkeleton className={SLOT.plan} />
      <SubjectTileSkeleton className={SLOT.s1} />
      <SubjectTileSkeleton className={SLOT.s2} />
      <SubjectTileSkeleton className={SLOT.s3} />
      <ExamCountdownSkeleton className={SLOT.exam} />
      <FocusTimerSkeleton className={SLOT.focus} />
      <UpcomingTestsSkeleton className={SLOT.upcoming} />
      <WeaknessSkeleton className={SLOT.weakness} />
      <RecentResultsSkeleton className={SLOT.recent} />
      <AchievementsSkeleton className={SLOT.achievements} />
    </>
  );
}

/** Last known attempt from this device, used when the dashboard API is unreachable. */
function useLocalActiveAttempt(): InProgressTest | null {
  const [active, setActive] = useState<InProgressTest | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("nexus.active.v1");
      if (!raw) return;
      const v = JSON.parse(raw) as { id?: string; answered?: number; total?: number; pattern?: string };
      if (typeof v.id !== "string" || typeof v.answered !== "number" || typeof v.total !== "number" || v.total < 1) return;
      const label = EXAM_PATTERNS[v.pattern as ExamTarget]?.label ?? { en: "Practice", hi: "अभ्यास" };
      setActive({ id: v.id, answered: v.answered, total: v.total, title: { en: `${label.en} practice test`, hi: `${label.hi} अभ्यास टेस्ट` } });
    } catch {
      // unreadable storage: no continue card
    }
  }, []);
  return active;
}

function PageSkeleton() {
  return (
    <div className="min-h-dvh" aria-busy="true">
      <div className="h-24 border-b border-border bg-surface" />
      <div className={cn("mx-auto max-w-content px-4 py-6 md:px-6", GRID)}>
        <SkeletonCards />
      </div>
    </div>
  );
}

function DashboardBody({ profile }: { profile: Profile }) {
  const { state, retry } = useDashboard();
  const localActive = useLocalActiveAttempt();


  if (state.status === "loading") {
    return (
      <div className={cn("mx-auto max-w-content px-4 py-6 md:px-6", GRID)} aria-busy="true">
        <p className="sr-only" role="status">
          <T k="loading" />
        </p>
        <SkeletonCards />
      </div>
    );
  }

  if (state.status === "error") {
    const slots = [SLOT.s1, SLOT.s2, SLOT.s3];
    const subjects: SubjectId[] = ["physics", "chemistry", profile.stream === "PCM" ? "maths" : "biology"];
    return (
      <div className={cn("mx-auto max-w-content px-4 py-6 md:px-6", GRID)}>
        <CardError title={<T k="streak.title" />} onRetry={retry} className={SLOT.streak} />
        <QuickStart inProgress={localActive} className={SLOT.quick} />
        <CardError title={<T k="plan.title" />} onRetry={retry} className={SLOT.plan} />
        {subjects.map((s, i) => (
          <CardError key={s} title={<T k={subjectTitleKey(s)} />} onRetry={retry} className={slots[i]} />
        ))}
        {/* These two keep working offline: they only use on-device state. */}
        <ExamCountdown targets={profile.targets} className={SLOT.exam} />
        <FocusTimer className={SLOT.focus} />
        <CardError title={<T k="tests.title" />} onRetry={retry} className={SLOT.upcoming} />
        <CardError title={<T k="weak.title" />} onRetry={retry} className={SLOT.weakness} />
        <CardError title={<T k="recent.title" />} onRetry={retry} className={SLOT.recent} />
        <CardError title={<T k="ach.title" />} onRetry={retry} className={SLOT.achievements} />
      </div>
    );
  }

  // Both streams arrive together, so switching stream re-renders from memory with no request.
  const data = state.data[profile.stream];
  const [s1, s2, s3] = data.subjects;

  return (
    <div className={cn("mx-auto max-w-content px-4 py-6 md:px-6", GRID)}>
      <StreakCard data={data.streak} className={SLOT.streak} />
      <QuickStart inProgress={data.inProgress ?? localActive} className={SLOT.quick} />
      <TodaysPlan actions={data.weakness?.actions.length ? data.weakness.actions : null} subjects={data.subjects} className={SLOT.plan} />
      {s1 ? <SubjectTile stat={s1} className={SLOT.s1} /> : null}
      {s2 ? <SubjectTile stat={s2} className={SLOT.s2} /> : null}
      {s3 ? <SubjectTile key={s3.subject} stat={s3} className={SLOT.s3} /> : null}
      <ExamCountdown targets={profile.targets} className={SLOT.exam} />
      <FocusTimer className={SLOT.focus} />
      <UpcomingTests tests={data.upcoming} className={SLOT.upcoming} />
      {data.weakness ? <WeaknessAnalysis data={data.weakness} className={SLOT.weakness} /> : <WeaknessEmpty className={SLOT.weakness} />}
      <RecentResults results={data.recent} className={SLOT.recent} />
      <Achievements data={data} className={SLOT.achievements} />
    </div>
  );
}

export function DashboardApp() {
  const { profile, hydrated, save, clear } = useProfile();
  const [editing, setEditing] = useState(false);

  if (!hydrated) return <PageSkeleton />;

  if (!profile || editing) {
    return (
      <Onboarding
        initial={profile}
        onDone={(p) => {
          save(p);
          setEditing(false);
        }}
      />
    );
  }

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-3 focus:text-bg"
      >
        <T k="skip" />
      </a>
      <OfflineBanner />
      <TopBar profile={profile} onStreamChange={(stream) => save({ ...profile, stream })} onEditProfile={() => setEditing(true)} onReset={clear} />
      <main id="main" tabIndex={-1}>
        <DashboardBody profile={profile} />
      </main>
    </>
  );
}

