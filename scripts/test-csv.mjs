import assert from "node:assert/strict";
import { parseCsv, csvToObjects } from "../src/lib/csv.ts";
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("  ok", name); };
test("quoted commas, escaped quotes and embedded newlines survive", () => {
  const rows = parseCsv('a,b,c\n"x, y","say ""hi""","line1\nline2"\n');
  assert.deepEqual(rows[1], ["x, y", 'say "hi"', "line1\nline2"]);
});
test("CRLF, BOM, trailing blank lines and a missing final newline", () => {
  assert.deepEqual(parseCsv("﻿a,b\r\n1,2\r\n\r\n3,4"), [["a", "b"], ["1", "2"], ["3", "4"]]);
});
test("objects are keyed by header, short rows pad with empty strings, Hindi text is untouched", () => {
  assert.deepEqual(csvToObjects("exam,question_hi,answer\nNEET,विद्युत क्षेत्र\n"), [{ exam: "NEET", question_hi: "विद्युत क्षेत्र", answer: "" }]);
});
console.log(`${n} csv tests passed`);
