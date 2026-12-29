import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import { buildAccountExport, AccountExportError } from '../../server/account/accountExport.mjs';
import { ACCOUNT_EXPORT_POLICY } from '../../server/account/accountExportPolicy.mjs';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SECRET = 'CANARY_PROVIDER_SECRET_DO_NOT_EXPORT';
function fixtures(owner) {
  return Object.fromEntries(ACCOUNT_EXPORT_POLICY.map(entry => [entry.section,
    Object.fromEntries(Object.keys(entry.fields).map(field => [field,
      field === 'userId' || (entry.section === 'user' && field === 'id') ? owner : `${owner}:${field}`]))]));
}
function harness(options = {}) {
  const a = fixtures(A), b = fixtures(B), calls = [], releases = [];
  let tableQueries = 0;
  const pool = { async connect() {
    if (options.connectionError) throw Error(SECRET);
    return { async query(text, values) {
      calls.push({ text, values });
      if (!text.startsWith('SELECT ')) {
        if (options.commitError && text === 'COMMIT') throw Error(SECRET);
        if (options.beginError && text.startsWith('BEGIN ')) throw Error(SECRET);
        if (options.rollbackError && text === 'ROLLBACK') throw Error(SECRET);
        return { rows: [] };
      }
      tableQueries++;
      if (options.queryError === tableQueries) throw Error(SECRET);
      const entry = ACCOUNT_EXPORT_POLICY.find(e => text.includes(`FROM public."${e.table}" `));
      assert.ok(entry, 'query must name a reviewed table');
      assert.match(text.replace(/^.*FROM \(/, '').replace(/\) AS export_row$/, ''), /WHERE "(?:id|user_id)" = \$1 ORDER BY "id" LIMIT \$2$/);
      assert.equal(values[0], A);
      assert.ok(!text.includes(A));
      const preflight = text.startsWith('SELECT count(*)');
      const respond = rows => preflight ? { rows: [{rowCount:String(rows.length),byteCount:String(Buffer.byteLength(JSON.stringify(rows)))}] } : { rows };
      if (options.noUser && entry.section === 'user') return respond([]);
      if (options.empty && entry.section !== 'user') return respond([]);
      const row = { ...a[entry.section], passwordHash: SECRET, encryptedAccessToken: SECRET,
        metadata: { secret: SECRET }, unexpectedFutureSecret: SECRET };
      if (entry.section === 'journals') row.text = 'My own journal can say token without being redacted.';
      if (options.foreign === entry.section) return respond([b[entry.section]]);
      if (options.missingColumn === entry.section) delete row.id;
      if (options.oversize === entry.section) row.id = 'x'.repeat(5000);
      const all = [row, b[entry.section]];
      // Simulate SQL owner filtering; independent PostgreSQL fixture covers real SQL.
      return respond(all.filter(r => (entry.section === 'user' ? r.id : r.userId) === values[0]).slice(0, values[1]));
    }, release(broken) { releases.push(broken); } };
  } };
  const contextOwners = [];
  return { pool, calls, releases, contextOwners,
    readConversationContext: async owner => {
      contextOwners.push(owner);
      if (options.contextError) throw Error(SECRET);
      return { messages: [{ role: 'user', content: 'Owner A context' }], summary: '', profile: {} };
    } };
}
async function run(options = {}, limits) {
  const h = harness(options);
  const data = await buildAccountExport({ ...h, userId: A, ...(limits ? { limits } : {}) });
  return { h, data };
}

test('populated export preserves legacy shape, includes reviewed sections and never serializes extra secret fields', async () => {
  const {h,data} = await run();
  assert.equal(data.user.id, A);
  for (const entry of ACCOUNT_EXPORT_POLICY.filter(e => e.section !== 'user')) assert.equal(data[entry.section].length, 1);
  assert.equal(ACCOUNT_EXPORT_POLICY.length, 14);
  assert.equal(data.aiMessages[0].sessionId, `${A}:sessionId`);
  assert.match(data.journals[0].text, /token/);
  assert.ok(!JSON.stringify(data).includes(SECRET));
  assert.ok(!JSON.stringify(data).includes(B));
  assert.equal(data.exportScope.completeness, 'partial');
  assert.match(data.exportScope.conversationConsistency, /separate durable database snapshot/);
  assert.deepEqual(h.contextOwners,[A]);
  assert.equal(h.calls[0].text,'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(h.calls.at(-1).text,'COMMIT');
  assert.deepEqual(h.releases,[false]);
});
test('valid empty account returns empty arrays, not a missing account', async () => {
  const {data} = await run({empty:true});
  for (const e of ACCOUNT_EXPORT_POLICY.filter(e=>e.section!=='user')) assert.deepEqual(data[e.section],[]);
});
for (const userId of [undefined, null, '', B+'; DROP TABLE users', '../user', {}]) {
  test(`invalid identity is rejected before connecting: ${String(userId)}`, async () => {
    const h=harness();
    await assert.rejects(buildAccountExport({...h,userId}),e=>e.code==='ACCOUNT_EXPORT_IDENTITY_REQUIRED');
    assert.deepEqual(h.calls,[]);
  });
}
test('uppercase UUID is normalized before queries and file ownership lookup', async () => {
  const h=harness(); await buildAccountExport({...h,userId:A.toUpperCase()});
  assert.deepEqual(h.contextOwners,[A]);
});
for (const section of ACCOUNT_EXPORT_POLICY.map(e=>e.section)) {
  test(`foreign owner from ${section} cannot escape defense in depth`, async () => {
    const h=harness({foreign:section});
    await assert.rejects(buildAccountExport({...h,userId:A}),e=>e.code==='ACCOUNT_EXPORT_UNAVAILABLE');
    assert.equal(h.calls.at(-1).text,'ROLLBACK');
    assert.deepEqual(h.contextOwners,[]);
  });
}
for (const options of [{connectionError:true},{beginError:true},{queryError:5},{queryError:5,rollbackError:true},{missingColumn:'journals'},{commitError:true},{contextError:true}]) {
  test(`failure is sanitized and never returns partial data: ${JSON.stringify(options)}`, async () => {
    const h=harness(options);
    await assert.rejects(buildAccountExport({...h,userId:A}),e=>e.code==='ACCOUNT_EXPORT_UNAVAILABLE'&&!e.message.includes(SECRET));
    assert.equal(h.releases.length,options.connectionError?0:1);
    if (!options.connectionError && !options.contextError) assert.equal(h.releases[0],true);
  });
}
test('missing account is explicit and does not read further private stores', async()=>{
  const h=harness({noUser:true});
  await assert.rejects(buildAccountExport({...h,userId:A}),e=>e.status===404);
  assert.equal(h.calls.filter(c=>c.text.startsWith('SELECT ')&&!c.text.startsWith('SELECT count(*)')).length,1);
  assert.deepEqual(h.contextOwners,[]);
});
test('row budget fails explicitly rather than silently truncating',async()=>{
  const h=harness();
  await assert.rejects(buildAccountExport({...h,userId:A,limits:{rows:3,bytes:100000}}),e=>e.status===413);
  assert.equal(h.calls.at(-1).text,'ROLLBACK');
});
test('byte budget fails explicitly rather than returning oversized partial data',async()=>{
  const h=harness();
  await assert.rejects(buildAccountExport({...h,userId:A,limits:{rows:100,bytes:100}}),e=>e.status===413);
});
test('conversation bytes count towards the final export limit',async()=>{
  const h=harness({empty:true});
  await assert.rejects(buildAccountExport({...h,userId:A,limits:{rows:100,bytes:5000},readConversationContext:()=>({messages:['x'.repeat(6000)]})}),e=>e.status===413);
});

const source=fs.readFileSync(new URL('../../server/routes/account.mjs',import.meta.url),'utf8');
const marker='router.get("/export", requireAuth, sensitiveRateLimit, async (req, res) => {';
const start=source.indexOf(marker),end=source.indexOf('\n});',start);
assert.ok(start>=0&&end>start,'authenticated, rate-limited export route remains mounted');
const body=source.slice(start+marker.length,end);
function routeHarness(build) {
  const headers={},logs=[];
  const sandbox={pool:{},buildAccountExport:build,AccountExportError,exportConversationContext:()=>{},
    logAuditEvent:async()=>{},AuditActions:{DATA_EXPORT:'DATA_EXPORT'},logger:{error:(...args)=>logs.push(args)},Date};
  vm.createContext(sandbox);
  const handler=vm.runInContext(`(async(req,res)=>{${body}})`,sandbox);
  const res={statusCode:200,setHeader:(k,v)=>{headers[k]=v;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};
  return {handler,res,headers,logs};
}
test('route uses authenticated identity, keeps attachment shape and disables caching',async()=>{
  const h=routeHarness(async args=>{assert.equal(args.userId,A);return {user:{id:A},moods:[]};});
  await h.handler({dbUserId:A,query:{userId:B},body:{userId:B},requestId:'synthetic'},h.res);
  assert.equal(h.res.body.user.id,A);assert.equal(h.res.body.ok,undefined);
  assert.equal(h.headers['Cache-Control'],'private, no-store');
  assert.match(h.headers['Content-Disposition'],/^attachment; filename=/);
});
test('route logs and returns no raw errors, SQL, credentials or partial attachment on failure',async()=>{
  const h=routeHarness(async()=>{throw Error(SECRET);});
  await h.handler({dbUserId:A,requestId:'synthetic'},h.res);
  assert.equal(h.res.statusCode,503);
  assert.equal(h.headers['Cache-Control'],'private, no-store');
  assert.equal(h.headers['Content-Disposition'],undefined);
  assert.ok(!JSON.stringify([h.res.body,h.logs]).includes(SECRET));
});

 test('exact row limit is accepted without truncation',async()=>{
  const {data}=await run({}, {rows:14,bytes:100000});
  assert.equal(data.biometricReadings.length,1);
 });
 test('oversized database row is rejected before payload fetch',async()=>{
  const h=harness({oversize:'journals'});
  await assert.rejects(buildAccountExport({...h,userId:A,limits:{rows:100,bytes:5000}}),e=>e.status===413);
  assert.ok(!h.calls.some(c=>c.text.startsWith('SELECT "')&&c.text.includes('FROM public."journals"')));
 });
