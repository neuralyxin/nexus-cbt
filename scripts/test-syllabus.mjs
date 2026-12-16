import assert from "node:assert/strict";
import { SYLLABUS, setActiveSyllabus, getChapter, chaptersFor, activeSyllabusVersion, SYLLABUS_VERSION } from "../src/data/syllabus.ts";
import { validateSyllabusEdit } from "../src/lib/syllabus-validate.ts";

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("  ok", name); };
const clone = () => structuredClone(SYLLABUS);

test("the shipped seed is itself a valid syllabus (and an unchanged copy is a valid edit)", () => {
  assert.deepEqual(validateSyllabusEdit(SYLLABUS, clone()), []);
});
test("renaming a chapter and a topic, and adding a topic, is allowed", () => {
  const next = clone();
  const ch = next.find((c) => c.id === "phy12-03");
  ch.name = { en: "Current Electricity (revised)", hi: "विद्युत धारा (संशोधित)" };
  ch.topics[0].name = { en: "Ohm's law", hi: "ओम का नियम" };
  ch.topics.push({ id: "phy12-03-meter-bridge", name: { en: "Meter bridge", hi: "मीटर सेतु" } });
  assert.deepEqual(validateSyllabusEdit(SYLLABUS, next), []);
});
test("retiring a chapter or a topic is allowed; deleting is not", () => {
  const retire = clone();
  retire.find((c) => c.id === "chem12-09").retired = true;
  retire.find((c) => c.id === "phy12-03").topics[1].retired = true;
  assert.deepEqual(validateSyllabusEdit(SYLLABUS, retire), []);
  const del = clone().filter((c) => c.id !== "chem12-09");
  assert.match(validateSyllabusEdit(SYLLABUS, del).join("\n"), /chem12-09: cannot be removed/);
  const delTopic = clone();
  delTopic.find((c) => c.id === "phy12-03").topics.pop();
  assert.match(validateSyllabusEdit(SYLLABUS, delTopic).join("\n"), /topic cannot be removed/);
});
test("ids, subject, class and NCERT number are immutable", () => {
  const moved = clone();
  const c = moved.find((x) => x.id === "mat12-07");
  c.num = 9;
  assert.match(validateSyllabusEdit(SYLLABUS, moved).join("\n"), /chapter number cannot change/);
  const reclass = clone();
  reclass.find((x) => x.id === "mat12-07").classLevel = 11;
  assert.match(validateSyllabusEdit(SYLLABUS, reclass).join("\n"), /subject and class cannot change/);
});
test("Hindi must be Devanagari and English must be present", () => {
  const bad = clone();
  bad.find((c) => c.id === "phy12-01").name.hi = "Electric charges";
  bad.find((c) => c.id === "phy12-02").name.en = "  ";
  const errs = validateSyllabusEdit(SYLLABUS, bad).join("\n");
  assert.match(errs, /phy12-01: Hindi name must be written in Devanagari/);
  assert.match(errs, /phy12-02: English name is required/);
});
test("new chapters need a well-formed id, a free NCERT number and valid tags", () => {
  const add = clone();
  add.push({ id: "phy12-15", subject: "physics", classLevel: 12, num: 15, name: { en: "Communication Systems", hi: "संचार व्यवस्था" }, tags: ["board"], topics: [] });
  assert.deepEqual(validateSyllabusEdit(SYLLABUS, add), []);
  const dup = clone();
  dup.push({ id: "phy12-16", subject: "physics", classLevel: 12, num: 3, name: { en: "x", hi: "क" }, tags: ["board"], topics: [] });
  assert.match(validateSyllabusEdit(SYLLABUS, dup).join("\n"), /already uses NCERT chapter 3/);
  const badId = clone();
  badId.push({ id: "physics-15", subject: "physics", classLevel: 12, num: 15, name: { en: "x", hi: "क" }, tags: ["nope"], topics: [] });
  const errs = validateSyllabusEdit(SYLLABUS, badId).join("\n");
  assert.match(errs, /chapter id must look like/);
  assert.match(errs, /tags must be/);
});
test("topic ids must be namespaced under their chapter and unique", () => {
  const bad = clone();
  const ch = bad.find((c) => c.id === "phy12-03");
  ch.topics.push({ id: "chem12-01-x", name: { en: "x", hi: "क" } });
  ch.topics.push({ id: ch.topics[0].id, name: { en: "dup", hi: "क" } });
  const errs = validateSyllabusEdit(SYLLABUS, bad).join("\n");
  assert.match(errs, /topic id must be "phy12-03-"/);
  assert.match(errs, /duplicate topic id/);
});
test("retired chapters stay resolvable for old questions but are not offered for new tests", () => {
  const next = clone();
  next.find((c) => c.id === "chem12-09").retired = true;
  setActiveSyllabus("test.r2", next);
  try {
    assert.equal(activeSyllabusVersion(), "test.r2");
    assert.equal(getChapter("chem12-09").name.en, "Amines", "an old result can still show the chapter's name");
    assert.equal(chaptersFor("chemistry", [12]).some((c) => c.id === "chem12-09"), false, "the builder no longer offers it");
    assert.equal(chaptersFor("chemistry", [12]).length, 9);
  } finally {
    setActiveSyllabus(SYLLABUS_VERSION, SYLLABUS);
  }
  assert.equal(chaptersFor("chemistry", [12]).length, 10, "restoring the seed brings it back");
});
test("a renamed chapter shows its new name everywhere the lookup is used", () => {
  const next = clone();
  next.find((c) => c.id === "phy12-03").name = { en: "Current Electricity (reviewed)", hi: "विद्युत धारा" };
  setActiveSyllabus("test.r3", next);
  try { assert.equal(getChapter("phy12-03").name.en, "Current Electricity (reviewed)"); } finally { setActiveSyllabus(SYLLABUS_VERSION, SYLLABUS); }
});
console.log(`${n} syllabus tests passed`);
