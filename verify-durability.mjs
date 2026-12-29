import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const root=path.resolve(import.meta.dirname,'..');
const {Client}=createRequire(path.join(root,'repo/package.json'))('pg');
const sourceReceipt=JSON.parse(await fs.readFile(path.join(root,'qualification/refined.json'),'utf8'));
const config=JSON.parse(await fs.readFile(path.join(root,'runtime/connection.json'),'utf8'));
const ca=await fs.readFile(path.join(root,'runtime/server.crt'),'utf8');
const observer=new Client({...config,database:'mmhb_atomic_refined',ssl:{ca,rejectUnauthorized:true}});
await observer.connect();
const expected={success:[1,2],refreshfail:[0,0],signfail:[0,0],deferred:[0,0],unique:[0,0],concurrent:[1,1],httpdrop:[1,2],commitunknown:[1,2]};
const rows=[];
try {
 assert.equal((await observer.query('SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()')).rows[0].ssl,true);
 for(const [tag,[users,refresh]] of Object.entries(expected)){
  const email=`mmhb-atomic-${sourceReceipt.run_id}-${tag}@example.invalid`;
  const r=(await observer.query('SELECT (SELECT count(*)::int FROM users WHERE email=$1) AS users,(SELECT count(*)::int FROM refresh_tokens r JOIN users u ON u.id=r.user_id WHERE u.email=$1) AS refresh',[email])).rows[0];
  assert.deepEqual(r,{users,refresh},`Durability mismatch for ${tag}`);
  rows.push({case:tag,...r});
 }
 const total=(await observer.query('SELECT count(*)::int AS count FROM refresh_tokens')).rows[0].count;
 assert.equal(total,7);
 const receipt={schema:'MMHB_REGISTRATION_POSTGRES_RESTART_DURABILITY_V1',source:sourceReceipt.source,postgresql_restarted:true,tls:true,cases:rows,total_refresh:total,status:'PASS'};
 await fs.writeFile(path.join(root,'qualification/durability.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt));
} finally {await observer.end();}
