import assert from "node:assert/strict";
import { hashPassword, verifyPassword, burnTime } from "../src/lib/server/password.ts";

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("  ok", name); };

await test("a password verifies against its own hash, and a wrong one does not", async () => {
  const h = await hashPassword("correct horse battery");
  assert.equal(await verifyPassword("correct horse battery", h), true);
  assert.equal(await verifyPassword("correct horse batter", h), false);
  assert.equal(await verifyPassword("", h), false);
});
await test("the same password hashes differently each time (random salt) yet both verify", async () => {
  const a = await hashPassword("same-password-1"), b = await hashPassword("same-password-1");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("same-password-1", a), true);
  assert.equal(await verifyPassword("same-password-1", b), true);
});
await test("the hash never contains the password and records its own cost parameters", async () => {
  const h = await hashPassword("hunter2-hunter2");
  assert.equal(h.includes("hunter2"), false);
  assert.match(h, /^scrypt\$32768\$8\$1\$/);
});
await test("Unicode-equivalent passwords match (NFKC), including Hindi", async () => {
  const h = await hashPassword("पासवर्ड-१२३४५");
  assert.equal(await verifyPassword("पासवर्ड-१२३४५", h), true);
  const composed = "é-secret-pass", decomposed = "é-secret-pass";
  const h2 = await hashPassword(composed);
  assert.equal(await verifyPassword(decomposed, h2), true);
});
await test("malformed or foreign hashes are rejected without throwing", async () => {
  for (const bad of ["", "plain", "bcrypt$10$abc$def", "scrypt$x$y$z$a$b", "scrypt$32768$8$1$AAAA", "scrypt$1$1$1$AAAA$BBBB"]) assert.equal(await verifyPassword("anything", bad), false);
});
await test("an old hash with different cost parameters still verifies, so costs can be raised later", async () => {
  const { scryptSync, randomBytes } = await import("node:crypto");
  const salt = randomBytes(16);
  const key = scryptSync("legacy-password-1".normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 });
  assert.equal(await verifyPassword("legacy-password-1", ["scrypt", 16384, 8, 1, salt.toString("base64"), key.toString("base64")].join("$")), true);
});
await test("burnTime runs without error (used to equalise timing for unknown emails)", async () => { await burnTime("whatever"); });
console.log(`${n} password tests passed`);
