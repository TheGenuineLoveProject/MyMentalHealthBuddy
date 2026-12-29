// Run only as a qualification command. Creates its own socket-only PostgreSQL
// cluster and synthetic rows; never reads application DATABASE_URL or secrets.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { buildAccountExport } from '../../server/account/accountExport.mjs';
import { ACCOUNT_EXPORT_POLICY } from '../../server/account/accountExportPolicy.mjs';

// Resolve the existing reviewed project's installed driver; do not install packages.
const require = createRequire('/home/runner/workspace/package.json');
const { Pool } = require('pg');
const types = JSON.parse(fs.readFileSync(new URL('./account-export-schema.fixture.json',import.meta.url),'utf8'));
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',C='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CANARY='SYNTHETIC_CREDENTIAL_CANARY_NEVER_EXPORT';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mmhb-account-export.'));
fs.chmodSync(dir,0o700);
for(const name of ['home','socket']) fs.mkdirSync(path.join(dir,name),{mode:0o700});
const env={PATH:process.env.PATH,HOME:path.join(dir,'home')};
const checks=[];
let started=false,pool,mutator,failure;
const command=(name,args)=>execFileSync(name,args,{env,encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']});
const id=value=>{assert.match(value,/^[a-zA-Z][a-zA-Z0-9_]*$/);return `"${value}"`;};
const context=owner=>({messages:[{role:'user',content:`Synthetic context ${owner}`}],summary:'',profile:{}});
const exported=options=>buildAccountExport({pool,userId:A,readConversationContext:context,...options});
const check=(name)=>checks.push({name,status:'PASS'});
try {
  command('initdb',['-D',path.join(dir,'db'),'-U','fixture_admin','--auth-local=trust','--auth-host=reject']);
  command('pg_ctl',['-D',path.join(dir,'db'),'-l',path.join(dir,'postgres.log'),'-o',`-c listen_addresses= -k ${path.join(dir,'socket')}`,'-w','-t','20','start']);started=true;
  const settings={host:path.join(dir,'socket'),port:5432,user:'fixture_admin',password:'',database:'postgres',ssl:false,max:1,connectionTimeoutMillis:3000,statement_timeout:10000};
  pool=new Pool(settings);mutator=new Pool(settings);
  const safeTypes=new Set(['uuid','varchar','text','timestamp','integer','boolean','jsonb']);
  for(const table of types) {
    for(const c of table.columns) assert.ok(safeTypes.has(c.type),c.type);
    await pool.query(`CREATE TABLE ${id(table.table)} (${table.columns.map(c=>`${id(c.name)} ${c.type}`).join(', ')}, extra_credential_canary text)`);
    for(const owner of [A,B,...(table.table==='users'?[C]:[null])]) {
      const columns=[...table.columns.map(c=>c.name),'extra_credential_canary'];
      const values=table.columns.map(c=>{
        if(c.name==='user_id'||(table.table==='users'&&c.name==='id'))return owner;
        if(c.type==='uuid')return randomUUID();
        if(c.type==='integer')return 369;
        if(c.type==='boolean')return true;
        if(c.type==='timestamp')return new Date('2026-11-12T00:00:00Z');
        if(c.type==='jsonb')return JSON.stringify({secret:CANARY});
        if(/password|secret|token|backup_codes|metadata|last_sync_error/.test(c.name))return CANARY;
        return `Synthetic ${owner||'null-owner'} ${c.name}`;
      });values.push(CANARY);
      await pool.query(`INSERT INTO ${id(table.table)} (${columns.map(id).join(',')}) VALUES (${values.map((_,i)=>'$'+(i+1)).join(',')})`,values);
    }
  }
  const data=await exported();
  assert.equal(data.user.id,A);
  for(const e of ACCOUNT_EXPORT_POLICY.filter(e=>e.section!=='user')) {assert.equal(data[e.section].length,1);assert.equal(data[e.section][0].userId,A);}
  assert.ok(!JSON.stringify(data).includes(B));assert.ok(!JSON.stringify(data).includes(CANARY));
  check('13 real SQL sections isolate owner A from B, null owners and credential canaries');
  const b=await exported({userId:B});assert.equal(b.user.id,B);assert.ok(!JSON.stringify(b).includes(A));check('owner B receives its own distinct records');
  const empty=await exported({userId:C});for(const e of ACCOUNT_EXPORT_POLICY.filter(e=>e.section!=='user'))assert.deepEqual(empty[e.section],[]);check('existing empty account exports empty sections');
  await assert.rejects(exported({userId:randomUUID()}),e=>e.status===404);check('missing account is explicit');
  let mutated=false;
  const snapshotPool={async connect(){const client=await pool.connect();return {async query(text,values){
    const result=await client.query(text,values);
    if(text.startsWith('BEGIN ')) {
      assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only,'on');
      assert.equal((await client.query('SHOW transaction_isolation')).rows[0].transaction_isolation,'repeatable read');
    }
    if(!mutated&&text.startsWith('SELECT "')&&text.includes('FROM public."users"')){
      mutated=true;await mutator.query('UPDATE gratitude_entries SET response=$1 WHERE user_id=$2',['changed-after-snapshot',A]);
    }return result;
  },release:broken=>client.release(broken)};}};
  const snapshot=await exported({pool:snapshotPool});assert.ok(mutated);assert.notEqual(snapshot.gratitudeEntries[0].response,'changed-after-snapshot');
  assert.equal((await exported()).gratitudeEntries[0].response,'changed-after-snapshot');check('read-only repeatable-read snapshot resists concurrent section change');
  await assert.rejects(exported({limits:{rows:12,bytes:1000000}}),e=>e.status===413);assert.equal((await exported({limits:{rows:13,bytes:1000000}})).user.id,A);check('row budget rejects overflow and accepts exact boundary');
  await pool.query('UPDATE journals SET text=$1 WHERE user_id=$2',['x'.repeat(50000),A]);
  let fetchedHugeRow=false;
  const boundedPool={async connect(){const c=await pool.connect();return {query(t,v){if(t.startsWith('SELECT "')&&t.includes('FROM public."journals"'))fetchedHugeRow=true;return c.query(t,v);},release:b=>c.release(b)};}};
  await assert.rejects(exported({pool:boundedPool,limits:{rows:100,bytes:10000}}),e=>e.status===413);assert.equal(fetchedHugeRow,false);check('oversized record is rejected before payload transfer');
  await pool.query('ALTER TABLE gratitude_entries RENAME COLUMN response TO response_missing');
  await assert.rejects(exported(),e=>e.code==='ACCOUNT_EXPORT_UNAVAILABLE');
  await pool.query('ALTER TABLE gratitude_entries RENAME COLUMN response_missing TO response');check('missing required column fails without partial export');
  await assert.rejects(exported({readConversationContext:()=>{throw Error(CANARY);}}),e=>e.status===503&&!e.message.includes(CANARY));check('strict context failure returns sanitized unavailable');
  assert.equal((await exported()).user.id,A);check('pool remains usable after failures');
} catch(error) { failure={type:error.name,code:error.code||null}; }
finally {
  if(pool)await pool.end();if(mutator)await mutator.end();
  let stopped=!started;
  if(started){try{command('pg_ctl',['-D',path.join(dir,'db'),'-m','fast','-w','-t','15','stop']);stopped=true;}catch{failure={type:'FixtureStopFailed'};}}
  const file=new URL('../../server/account/accountExport.mjs',import.meta.url);
  const receipt={status:failure?'FAIL':'PASS',checkedAt:new Date().toISOString(),fixture:dir,syntheticOnly:true,applicationDatabaseAccessed:false,networkListening:false,fixtureStopped:stopped,postgresCases:checks.length,checks,failure,engineSha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),scope:'Real PostgreSQL, canonical names and basic types for 13 supported tables; not full application migrations or middleware/browser qualification.'};
  fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
  fs.writeFileSync(new URL('./account-export-postgres-receipt.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n');
  console.log(JSON.stringify(receipt,null,2));
}
if(failure)process.exitCode=1;
