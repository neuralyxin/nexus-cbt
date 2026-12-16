// Run with scripts/register-ts-paths.mjs against a disposable local PostgreSQL database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/server/db.ts";
import { resolveIdentity } from "../src/lib/server/identity.ts";
import { PUT as sync } from "../src/app/api/attempts/[id]/sync/route.ts";
import { POST as submit } from "../src/app/api/attempts/[id]/submit/route.ts";
import { GET as dashboard } from "../src/app/api/dashboard/route.ts";
import { clearRateLimit, consumeRateLimit } from "../src/lib/server/durable-limiter.ts";

const url = process.env.NEXUS_TEST_DATABASE_URL;
assert(url && url === process.env.DATABASE_URL && ["localhost", "127.0.0.1"].includes(new URL(url).hostname),
  "Set DATABASE_URL and NEXUS_TEST_DATABASE_URL to the same disposable local database");
const origin = "http://localhost";
const guests = [];
const ids = [];
try {
  const limiterKey = randomUUID();
  try {
    assert.equal(await consumeRateLimit("integration", limiterKey, 2, 60_000), true);
    assert.equal(await consumeRateLimit("integration", limiterKey, 2, 60_000), true);
    assert.equal(await consumeRateLimit("integration", limiterKey, 2, 60_000), false);
  } finally {
    await clearRateLimit("integration", limiterKey);
  }
  async function guest() {
    const identity = await resolveIdentity(new Request(origin));
    guests.push(identity.userId);
    return { cookie: identity.setCookie.split(";")[0] };
  }
  const headers = await guest();
  const other = await guest();
  const userId = guests[0];
  const test = await db.test.create({data: {userId, config: {}, pattern: "UP_BOARD"}});
  const responses = [{kind:"options",ids:["A"]}, {kind:"number",value:"42"}, {kind:"written",text:"work",photoIds:[]}];
  for (const [position,type] of ["mcq_single","numerical","written"].entries()) {
    const {id} = await db.question.create({data: {
      source:"ai_generated", classLevel:12, subject:"physics", chapterId:"phy12-03", topicIds:[],
      ncertRef:{}, type, difficulty:"easy", examTags:["board"], question:{en:"Fixture"},
      answer:position === 0 ? "A" : "42", solution:{}, concepts:[], contentHash:randomUUID(),
    }});
    ids.push(id);
    await db.testQuestion.create({data:{testId:test.id, questionId:id, position}});
  }
  const {id} = await db.attempt.create({data:{userId,testId:test.id,startedAt:new Date()}});
  const ctx = {params:Promise.resolve({id})};
  const save = (version, clear=false, owner=headers) => sync(new Request(origin, {
    method:"PUT", headers:owner, body:JSON.stringify({version,currentIndex:0,
      answers:ids.map((questionId,i)=>({questionId,response:clear ? null : responses[i],
        state:clear ? "not_answered" : "answered", timeSpentSec:5}))}),
  }),ctx);
  const finish = (version, owner=headers) => submit(new Request(origin, {
    method:"POST", headers:owner, body:JSON.stringify({version}),
  }),ctx);
  assert.equal((await save(0,false,other)).status,404);
  assert.equal((await finish(0,other)).status,404);
  const race = await Promise.all([save(0),save(0)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  assert.equal((await finish(0)).status,409);
  const answers = () => db.answer.findMany({where:{attemptId:id}});
  const saved = await answers();
  assert.equal(saved.length,3);
  for (const row of saved) assert.deepEqual(row.response,responses[ids.indexOf(row.questionId)]);
  assert.equal((await save(1,true)).status,200);
  assert.deepEqual((await answers()).map(a=>a.response),[null,null,null]);
  assert.equal((await finish(2)).status,200);
  assert.equal((await finish(2)).status,200);
  assert.equal((await save(2)).status,409);
  const {result} = await db.attempt.findUniqueOrThrow({where:{id}});
  assert.equal(result.totals.skipped,3);
  assert.equal(result.totals.marks,0);
  const home = async headers => (await (await dashboard(new Request(origin,{headers}))).json()).PCM;
  assert.equal((await home(headers)).recent[0].id,id);
  assert.deepEqual((await home(other)).recent,[]);
  console.log("Passed durable throttling, ownership, concurrent sync, clears, submission, scoring and dashboard isolation");
} finally {
  try {
    await db.user.deleteMany({where:{id:{in:guests}}});
    await db.question.deleteMany({where:{id:{in:ids}}});
  } finally {
    await db.$disconnect();
  }
}
