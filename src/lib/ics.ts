import type { UpcomingTest } from "@/lib/types";

const pad = (n: number) => String(n).padStart(2, "0");

function toIcsUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** RFC 5545 single-event calendar file for a scheduled test. */
export function buildIcs(test: UpcomingTest, now = Date.now()): string {
  const end = test.startsAt + test.durationMin * 60_000;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nexus CBT//Mock Tests//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${test.id}@nexus-cbt.local`,
    `DTSTAMP:${toIcsUtc(now)}`,
    `DTSTART:${toIcsUtc(test.startsAt)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeText(`${test.title.en} / ${test.title.hi}`)}`,
    `DESCRIPTION:${escapeText(`${test.questions} questions, ${test.durationMin} minutes. Open Nexus CBT to start.`)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Mock test starts in 30 minutes",
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

export function downloadIcs(test: UpcomingTest): void {
  const blob = new Blob([buildIcs(test)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${test.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
