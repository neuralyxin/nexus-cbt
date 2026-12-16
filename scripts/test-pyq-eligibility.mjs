import assert from "node:assert/strict";
import { eligiblePyq } from "../src/lib/pyq-eligibility.ts";

assert.equal(eligiblePyq("pyq", { exam: "NEET", dropped: false }, "NEET"), true);
assert.equal(eligiblePyq("pyq", { exam: "JEE_MAIN", dropped: false }, "NEET"), false);
assert.equal(eligiblePyq("pyq", { exam: "NEET", dropped: true }, "NEET"), false);
assert.equal(eligiblePyq("pyq", null, "NEET"), false);
assert.equal(eligiblePyq("ai_generated", null, "NEET"), true);
console.log("PYQs are restricted to their source exam and dropped items are excluded");
