import { Prisma } from "@prisma/client";
import { SYLLABUS, SYLLABUS_VERSION, activeSyllabusVersion, setActiveSyllabus, type SyllabusChapter } from "@/data/syllabus";
import { validateSyllabusEdit } from "@/lib/syllabus-validate";
import { db } from "./db";

// The active syllabus lives in the database so an admin can correct it without a deploy. The file in
// src/data/syllabus.ts is the seed (revision 1) and the fallback if the database is unreachable.

let checkedAt = 0;
const TTL_MS = 30_000;

async function seedIfEmpty(): Promise<void> {
  if ((await db.syllabusVersion.count()) > 0) return;
  try {
    await db.syllabusVersion.create({ data: { version: `${SYLLABUS_VERSION}.r1`, label: SYLLABUS_VERSION, revision: 1, note: "Seed from src/data/syllabus.ts", data: SYLLABUS as never, active: true } });
  } catch (err) {
    // Another instance seeded at the same moment; that is fine.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
  }
}

/** Makes the in-memory syllabus match the active database version. Cheap to call: it re-checks at most every 30 s. */
export async function ensureSyllabus(force = false): Promise<void> {
  if (!force && Date.now() - checkedAt < TTL_MS) return;
  try {
    await seedIfEmpty();
    const row = await db.syllabusVersion.findFirst({ where: { active: true }, orderBy: { createdAt: "desc" } });
    if (row && row.version !== activeSyllabusVersion()) setActiveSyllabus(row.version, row.data as unknown as SyllabusChapter[]);
    checkedAt = Date.now();
  } catch (err) {
    console.warn("[syllabus] database unavailable, keeping the current syllabus:", err instanceof Error ? err.message : err);
  }
}

export async function activeVersionRow() {
  await seedIfEmpty();
  return db.syllabusVersion.findFirst({ where: { active: true }, orderBy: { createdAt: "desc" } });
}

export class SyllabusEditError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems[0] ?? "Invalid syllabus");
    this.problems = problems;
  }
}

/** Validates an edit against the active version and stores it as a new, inactive revision. */
export async function saveRevision(next: SyllabusChapter[], note: string | undefined, label?: string): Promise<{ id: string; version: string }> {
  const current = await activeVersionRow();
  const prev = (current?.data ?? SYLLABUS) as unknown as SyllabusChapter[];
  const problems = validateSyllabusEdit(prev, next);
  if (problems.length > 0) throw new SyllabusEditError(problems);

  const useLabel = (label?.trim() || current?.label || SYLLABUS_VERSION).replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 60);
  const last = await db.syllabusVersion.aggregate({ where: { label: useLabel }, _max: { revision: true } });
  const revision = (last._max.revision ?? 0) + 1;
  const row = await db.syllabusVersion.create({ data: { version: `${useLabel}.r${revision}`, label: useLabel, revision, note: note?.slice(0, 300), data: next as never, active: false } });
  return { id: row.id, version: row.version };
}

/** Publishes a stored revision (also how a rollback works). Exactly one version is ever active. */
export async function activateRevision(id: string): Promise<string | null> {
  const row = await db.syllabusVersion.findUnique({ where: { id } });
  if (!row) return null;
  await db.$transaction([db.syllabusVersion.updateMany({ where: { active: true }, data: { active: false } }), db.syllabusVersion.update({ where: { id }, data: { active: true } })]);
  setActiveSyllabus(row.version, row.data as unknown as SyllabusChapter[]);
  checkedAt = Date.now();
  return row.version;
}
