import { GLOSSARY, type GlossaryTerm } from "@/data/glossary";
import type { SubjectId } from "@/lib/types";
import { db } from "./db";

// Terminology the prompts must use. The admin panel edits the database copy; src/data/glossary.ts is the seed
// and the fallback if the database is unreachable, so generation never loses its glossary.

let cache: { at: number; terms: GlossaryTerm[] } | null = null;
const TTL_MS = 30_000;

export function invalidateGlossaryCache(): void {
  cache = null;
}

async function load(): Promise<GlossaryTerm[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.terms;
  try {
    let rows = await db.glossaryTerm.findMany({ orderBy: [{ subject: "asc" }, { en: "asc" }] });
    if (rows.length === 0) {
      await db.glossaryTerm.createMany({ data: GLOSSARY.map((g) => ({ subject: g.subject, en: g.en, hi: g.hi })), skipDuplicates: true });
      rows = await db.glossaryTerm.findMany({ orderBy: [{ subject: "asc" }, { en: "asc" }] });
    }
    cache = { at: Date.now(), terms: rows.map((r) => ({ subject: r.subject as SubjectId, en: r.en, hi: r.hi })) };
  } catch (err) {
    console.warn("[glossary] database unavailable, using the built-in list:", err instanceof Error ? err.message : err);
    return GLOSSARY;
  }
  return cache.terms;
}

export async function getGlossary(subject: SubjectId): Promise<GlossaryTerm[]> {
  return (await load()).filter((t) => t.subject === subject);
}
