import { z } from "zod";

export const TermSchema = z.object({
  subject: z.enum(["physics", "chemistry", "maths", "biology"]),
  en: z.string().trim().min(2).max(80),
  hi: z.string().trim().min(1).max(120).refine((v) => /[\u0900-\u097F]/.test(v), "Hindi term must be written in Devanagari"),
});
