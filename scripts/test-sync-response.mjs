import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { responseForDb } from "../src/lib/server/sync-response.ts";

for (const response of [
  { kind: "options", ids: ["A"] },
  { kind: "number", value: "42" },
  { kind: "written", text: "My answer", photoIds: [] },
]) {
  assert.equal(responseForDb(response), response);
  assert.equal(responseForDb(null), Prisma.DbNull);
}
console.log("3 response kinds preserve values and clear to Prisma DbNull");
