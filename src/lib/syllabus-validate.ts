import type { SyllabusChapter } from "../data/syllabus";

// Rules an edited syllabus must satisfy before it can be saved. Pure, so it is tested on its own.
// The central rule: ids are what questions, tests and results point at, so an edit may rename or retire
// them but never remove or move them.

const CHAPTER_ID = /^(phy|chem|mat|bio)(11|12)-\d{2}$/;
const PREFIX: Record<string, string> = { physics: "phy", chemistry: "chem", maths: "mat", biology: "bio" };
const TAGS = new Set(["board", "jee_main", "jee_adv", "neet"]);
const DEVANAGARI = /[ऀ-ॿ]/;

export function validateSyllabusEdit(prev: SyllabusChapter[], next: SyllabusChapter[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const seenTopics = new Set<string>();
  const slots = new Set<string>();

  for (const c of next) {
    const where = `${c.id || "(no id)"}`;
    if (!CHAPTER_ID.test(c.id)) errors.push(`${where}: chapter id must look like phy12-03`);
    if (seen.has(c.id)) errors.push(`${where}: duplicate chapter id`);
    seen.add(c.id);
    if (PREFIX[c.subject] && CHAPTER_ID.test(c.id) && !c.id.startsWith(`${PREFIX[c.subject]}${c.classLevel}-`)) errors.push(`${where}: id does not match its subject and class`);
    if (!Number.isInteger(c.num) || c.num < 1) errors.push(`${where}: NCERT chapter number must be a positive whole number`);
    const slot = `${c.subject}|${c.classLevel}|${c.num}`;
    if (slots.has(slot) && !c.retired) errors.push(`${where}: another active chapter already uses NCERT chapter ${c.num} of this subject and class`);
    slots.add(slot);
    if (!c.name?.en?.trim()) errors.push(`${where}: English name is required`);
    if (!c.name?.hi?.trim() || !DEVANAGARI.test(c.name.hi)) errors.push(`${where}: Hindi name must be written in Devanagari`);
    if (!c.tags?.length || c.tags.some((t) => !TAGS.has(t))) errors.push(`${where}: tags must be a non-empty subset of board, jee_main, jee_adv, neet`);

    for (const t of c.topics ?? []) {
      const tw = `${where} / ${t.id || "(no id)"}`;
      if (!t.id.startsWith(`${c.id}-`) || t.id.length <= c.id.length + 1 || !/^[a-z0-9-]+$/.test(t.id)) errors.push(`${tw}: topic id must be "${c.id}-" followed by lowercase letters, digits or hyphens`);
      if (seenTopics.has(t.id)) errors.push(`${tw}: duplicate topic id`);
      seenTopics.add(t.id);
      if (!t.name?.en?.trim()) errors.push(`${tw}: English name is required`);
      if (!t.name?.hi?.trim() || !DEVANAGARI.test(t.name.hi)) errors.push(`${tw}: Hindi name must be written in Devanagari`);
    }
  }

  const nextById = new Map(next.map((c) => [c.id, c]));
  for (const p of prev) {
    const n = nextById.get(p.id);
    if (!n) {
      errors.push(`${p.id}: cannot be removed because questions may refer to it. Retire it instead`);
      continue;
    }
    if (n.subject !== p.subject || n.classLevel !== p.classLevel) errors.push(`${p.id}: subject and class cannot change`);
    if (n.num !== p.num) errors.push(`${p.id}: NCERT chapter number cannot change (it is part of the id)`);
    const nextTopics = new Set((n.topics ?? []).map((t) => t.id));
    for (const t of p.topics) if (!nextTopics.has(t.id)) errors.push(`${p.id} / ${t.id}: topic cannot be removed because questions may refer to it. Retire it instead`);
  }
  return errors;
}
