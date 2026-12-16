import { z } from "zod";
import { QUESTION_TYPES } from "./question-schema";

// Shared by the Test Builder (client) and POST /api/tests/generate (server, which re-validates everything).

export const MAX_QUESTIONS = 90;

export const TestConfigSchema = z.object({
  stream: z.enum(["PCM", "PCB"]),
  classes: z.array(z.union([z.literal(11), z.literal(12)])).min(1).max(2),
  subject: z.enum(["physics", "chemistry", "maths", "biology"]),
  /** Chapters in scope. Omit `topicIds` for the whole chapter. */
  selection: z
    .array(z.object({ chapterId: z.string().min(1), topicIds: z.array(z.string()).optional() }))
    .min(1)
    .max(30),
  pattern: z.enum(["UP_BOARD", "JEE_MAIN", "JEE_ADV", "NEET"]),
  types: z.array(z.enum(QUESTION_TYPES)).min(1),
  source: z.enum(["ai", "pyq", "mix"]),
  difficulty: z.enum(["easy", "medium", "hard", "adaptive"]),
  count: z.number().int().min(1).max(MAX_QUESTIONS),
  timer: z.object({ enabled: z.boolean(), durationSec: z.number().int().min(60).max(14_400).optional() }),
  language: z.enum(["en", "hi", "both"]),
});

export type TestConfig = z.infer<typeof TestConfigSchema>;

/** One line of the NDJSON stream from POST /api/tests/generate. */
export type GenerateEvent =
  | { type: "start"; testId: string; attemptId: string; total: number }
  | { type: "progress"; stage: "bank" | "generating" | "verifying"; ready: number; total: number }
  | { type: "question"; position: number; question: import("./question-schema").PublicQuestion }
  | { type: "notice"; code: "short" | "pyq_empty" | "regenerated"; message: string }
  | { type: "complete"; testId: string; attemptId: string; ready: number; total: number }
  | { type: "error"; code: "rate_limited" | "cost_cap_user" | "cost_cap_global" | "invalid" | "llm" | "internal"; message: string; retryAfterSec?: number };
