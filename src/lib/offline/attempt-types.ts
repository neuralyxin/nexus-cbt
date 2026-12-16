import type { PublicQuestion } from "@/lib/question-schema";

export type ResponseValue =
  | { kind: "options"; ids: string[] }
  | { kind: "number"; value: string }
  | { kind: "written"; text: string; photoIds: string[] };

export type AnswerState = "not_visited" | "not_answered" | "answered" | "marked" | "answered_marked";

export interface AnswerRecord {
  response: ResponseValue | null;
  visited: boolean;
  marked: boolean;
  timeSpentSec: number;
  /** Device clock ms of the last change; lets sync tell whether a record changed while a request was in flight. */
  updatedAt: number;
}

export interface Snapshot {
  durationSec: number | null;
  pattern: string;
  config: unknown;
  questions: PublicQuestion[];
}

export interface LocalAttempt {
  id: string;
  /** Last server version confirmed by a read or successful sync. */
  version: number;
  snapshot: Snapshot;
  currentIndex: number;
  answers: Record<string, AnswerRecord>;
  /** Question ids whose latest value the server hasn't confirmed. */
  dirty: string[];
  indexDirty: boolean;
  /** Server-clock epoch ms when the clock started; null until begun. */
  startedAt: number | null;
  /** serverNow - deviceNow at last contact, so a wrong phone clock can't extend or cut the timer. */
  skew: number;
  submitRequested: boolean;
  submitted: boolean;
}

export const emptyRecord = (): AnswerRecord => ({ response: null, visited: false, marked: false, timeSpentSec: 0, updatedAt: 0 });

export function hasResponse(r: ResponseValue | null): boolean {
  if (!r) return false;
  if (r.kind === "options") return r.ids.length > 0;
  if (r.kind === "number") return r.value.trim() !== "";
  return r.text.trim() !== "" || r.photoIds.length > 0;
}

/** NTA palette state, derived so it can never disagree with the stored response. */
export function stateOf(rec: AnswerRecord | undefined): AnswerState {
  if (!rec || !rec.visited) return "not_visited";
  const answered = hasResponse(rec.response);
  if (rec.marked) return answered ? "answered_marked" : "marked";
  return answered ? "answered" : "not_answered";
}
