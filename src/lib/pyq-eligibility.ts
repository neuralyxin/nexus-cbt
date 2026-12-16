import type { ExamTarget } from "./types";

/** Official past-year questions belong only to the exam recorded by the importer. */
export function eligiblePyq(source: "ai_generated" | "pyq", pyq: unknown, pattern: ExamTarget): boolean {
  if (source !== "pyq") return true;
  if (!pyq || typeof pyq !== "object" || Array.isArray(pyq)) return false;
  const meta = pyq as { exam?: unknown; dropped?: unknown };
  return meta.exam === pattern && meta.dropped !== true;
}
