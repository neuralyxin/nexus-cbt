import assert from "node:assert/strict";
import { glossaryMisses } from "../src/lib/glossary-check.ts";
const T = [{ en: "potential difference", hi: "विभवांतर" }, { en: "current", hi: "विद्युत धारा" }, { en: "Ohm's law", hi: "ओम का नियम" }];
assert.deepEqual(glossaryMisses(T, "What is the potential difference?", "संभावित अंतर कितना है?"), ["potential difference = विभवांतर"]);
assert.deepEqual(glossaryMisses(T, "What is the potential difference?", "विभवांतर कितना है?"), []);
assert.deepEqual(glossaryMisses(T, "Find the currently used value", "मान ज्ञात कीजिए"), [], "a term inside another word is not a match");
assert.deepEqual(glossaryMisses(T, "State Ohm's law.", "नियम लिखिए।"), ["Ohm's law = ओम का नियम"], "punctuation in a term is matched literally");
console.log("4 glossary-check tests passed");
