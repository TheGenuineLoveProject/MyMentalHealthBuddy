// Isolated synthetic PostgreSQL + real account HTTP routes. Never connects to the
// configured application database or inherits its credentials into test workers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
const filename=fileURLToPath(import.meta.url),root=path.resolve(path.dirname(filename),'../..');
const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const sha=v=>createHash('sha256').update(v).digest('hex');
if(!process.argv.includes('--fixture')&&!process.argv.includes('--restart-check')){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mmhb-lifecycle-'));fs.chmodSync(dir,0o700);
 for(const part of ['home','socket'])fs.mkdirSync(path.join(dir,part),{mode:0o700});
 const clean={PATH:process.env.PATH,HOME:path.join(dir,'home')};let started=false;
 const command=(name,args)=>execFileSync(name,args,{env:clean,encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']});
 try{
  command('initdb',['-D',dir+'/db','-U','fixture_admin','--auth-local=trust','--auth-host=reject']);
  command('pg_ctl',['-D',dir+'/db','-l',dir+'/postgres.log','-o',`-c listen_addresses= -k ${dir}/socket`,'-w','-t','20','start']);started=true;
  const env={...clean,DATABASE_URL:`postgresql://fixture_admin@localhost/postgres?host=${encodeURIComponent(dir+'/socket')}`,DATABASE_SSL:'false',NODE_ENV:'test',JWT_SECRET:'synthetic-fixture-secret-'+ 'x'.repeat(40),DOTENV_CONFIG_PATH:'/dev/null'};
  const result=spawnSync(process.execPath,[filename,'--fixture',dir],{cwd:root,env,encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024});
  fs.writeFileSync(dir+'/worker.log',result.stdout+'\n'+result.stderr,{mode:0o600});
  if(result.status!==0){console.log(result.stdout.slice(-7000));console.log(result.stderr.slice(-3000));throw Error('LIFECYCLE_FIXTURE_FAILED');}
  const receipt=JSON.parse(fs.readFileSync(dir+'/receipt.json','utf8'));
  const restarted=spawnSync(process.execPath,[filename,'--restart-check',dir],{cwd:root,env,encoding:'utf8',timeout:30000});
  if(restarted.status!==0){console.log(restarted.stderr.slice(-2000));throw Error('RESTART_CHECK_FAILED');}
  receipt.checks.push({name:'fresh process retains request receipt, cleared context and session revocation',status:'PASS'});
  command('pg_dump',['-h',dir+'/socket','-U','fixture_admin','-d','postgres','-f',dir+'/synthetic.sql']);
  command('createdb',['-h',dir+'/socket','-U','fixture_admin','recovered']);
  const recoveryEnv={...clean,RESTORE_DATABASE_URL:env.DATABASE_URL.replace('/postgres?','/recovered?'),BACKUP_FILE:dir+'/synthetic.sql'};
  const verification=spawnSync('bash',[root+'/scripts/db/verify-restore.sh'],{env:recoveryEnv,encoding:'utf8',timeout:60000});
  assert.equal(verification.status,0,verification.stdout);assert.match(verification.stdout,/DATABASE RESTORE VERIFY PASS/);
  command('pg_dump',['-h',dir+'/socket','-U','fixture_admin','-d','postgres','--exclude-table=account_conversation_state','-f',dir+'/incomplete.sql']);
  command('createdb',['-h',dir+'/socket','-U','fixture_admin','incomplete']);
  const incomplete=spawnSync('bash',[root+'/scripts/db/verify-restore.sh'],{env:{...recoveryEnv,RESTORE_DATABASE_URL:env.DATABASE_URL.replace('/postgres?','/incomplete?'),BACKUP_FILE:dir+'/incomplete.sql'},encoding:'utf8',timeout:60000});
  assert.equal(incomplete.status,1);assert.doesNotMatch(incomplete.stdout,/DATABASE RESTORE VERIFY PASS/);
  receipt.checks.push({name:'real restore verifier refuses a backup missing durable conversation state',status:'PASS'});
  const restored=spawnSync(process.execPath,[filename,'--restart-check',dir],{cwd:root,env:{...env,DATABASE_URL:env.DATABASE_URL.replace('/postgres?','/recovered?')},encoding:'utf8',timeout:30000});
  if(restored.status!==0){console.log(restored.stderr.slice(-2000));throw Error('RESTORE_CHECK_FAILED');}
  receipt.checks.push({name:'full synthetic schema dump restores lifecycle receipts, empty context, sessions and constraints',status:'PASS'});
  command('pg_ctl',['-D',dir+'/db','-w','-t','20','stop']);started=false;
  receipt.status='ACCOUNT_LIFECYCLE_POSTGRES_PASS';receipt.clusterStopped=true;receipt.applicationDatabaseAccessed=false;receipt.checkedAt=new Date().toISOString();
  fs.writeFileSync(path.join(root,'MMHB-Account-Lifecycle-Test-Receipt.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt,null,2));
 }finally{if(started)try{command('pg_ctl',['-D',dir+'/db','-w','-t','20','stop']);}catch{} }
}else{
 const dir=process.argv.at(-1),{Pool}=await import('pg');
 const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:false});
 const {createConversationStore,emptyConversation,ConversationChanged}=await import('../../server/account/conversationStore.mjs');
 const {createDeletionRequests}=await import('../../server/account/deletionRequests.mjs');
 const {createSession,verifySessionToken,rotateSession}=await import('../../server/services/sessionBoundary.mjs');
 if(process.argv.includes('--restart-check')){
  const proof=JSON.parse(fs.readFileSync(dir+'/private-proof.json','utf8'));
  const requests=await createDeletionRequests(pool).list(A);assert.ok(requests.some(r=>r.id===proof.requestId&&r.status==='received'));
  const store=createConversationStore({pool,readLegacy:()=>{throw Error('Legacy must never be reimported')}});
  assert.deepEqual((await store.snapshot(A)).context,emptyConversation());await assert.rejects(verifySessionToken(proof.revokedToken));
  await assert.rejects(pool.query("INSERT INTO account_deletion_requests(id,user_id,request_key) VALUES($1,$2,$3)",[randomUUID(),A,randomUUID()]),e=>e.code==='23505');
  await pool.end();process.exit(0);
 }
 const checks=[],check=name=>checks.push({name,status:'PASS'});
 await pool.query(fs.readFileSync(root+'/server/db/schema.canonical.sql','utf8'));
 await pool.query(fs.readFileSync(root+'/migrations/manual/20261008_revocable_sessions.sql','utf8'));
 await pool.query(fs.readFileSync(root+'/server/db/migrations/private-history-additive.sql','utf8'));
 const migration=fs.readFileSync(root+'/migrations/manual/20261114_account_lifecycle.sql','utf8');await pool.query(migration);await pool.query(migration);check('additive migration can be rerun without losing records');
 const bcrypt=(await import('bcrypt')).default, password='Synthetic-before-recovery-369!',passwordHash=await bcrypt.hash(password,10);
 await pool.query('INSERT INTO users(id,email,password_hash,name) VALUES($1,$2,$3,$4),($5,$6,$3,$7)',[A,'owner-a@example.invalid',passwordHash,'Synthetic A',B,'owner-b@example.invalid','Synthetic B']);
 let failCleanup=true, removals=0;
 const legacy={messages:[{role:'user',content:'Synthetic legacy A'}],summary:'Synthetic summary',profile:{values:['Synthetic value']}};
 const store=createConversationStore({pool,readLegacy:async owner=>owner===A?legacy:emptyConversation(),removeLegacy:async()=>{removals++;if(failCleanup)throw Error('Synthetic disk failure');}});
 const first=await store.snapshot(A);assert.deepEqual(first.context,legacy);check('legacy messages, summary and profile import once into durable storage');
 assert.deepEqual((await store.snapshot(B)).context,emptyConversation());check('conversation snapshots isolate owner A from owner B');
 await pool.query('INSERT INTO ai_messages(id,user_id,role,content) VALUES($1,$2,$3,$4)',[randomUUID(),A,'user','Synthetic legacy SQL']);
 const cleared=await store.clear(A);assert.deepEqual(cleared,{contextCleared:true,cleanupPending:true});
 assert.deepEqual((await store.snapshot(A)).context,emptyConversation());assert.equal((await pool.query('SELECT count(*) FROM ai_messages WHERE user_id=$1',[A])).rows[0].count,'0');check('clear commits empty context, SQL removal and pending file cleanup together');
 await assert.rejects(store.save(A,first,legacy),ConversationChanged);check('delayed provider write cannot restore context cleared in another request');
 const secondStore=createConversationStore({pool,readLegacy:()=>{throw Error('No reimport')},removeLegacy:async()=>{}});
 assert.deepEqual((await secondStore.snapshot(A)).context,emptyConversation());assert.deepEqual(await secondStore.retryPending(),{checked:2,completed:2});check('new service instance retries persisted cleanup failures without exposing old context');
 const beforeWrite=await store.snapshot(A);await store.save(A,beforeWrite,legacy);await assert.rejects(secondStore.save(A,beforeWrite,legacy),ConversationChanged);check('concurrent writes use revision checks and cannot silently overwrite each other');
 // Make SQL failure occur after the logical clear update, then prove rollback.
 await pool.query('ALTER TABLE ai_messages RENAME TO fixture_ai_messages');const beforeFailure=await store.snapshot(A);await assert.rejects(store.clear(A));assert.deepEqual(await store.snapshot(A),beforeFailure);await pool.query('ALTER TABLE fixture_ai_messages RENAME TO ai_messages');check('SQL cleanup failure rolls back both content and generation');
 failCleanup=false;await store.clear(A);
 const requests=createDeletionRequests(pool),key=randomUUID();
 const receipts=await Promise.all(Array.from({length:12},(_,i)=>requests.submit(A,i%2?key:randomUUID())));assert.equal(new Set(receipts.map(r=>r.id)).size,1);const receipt=receipts[0];check('concurrent retries and distinct keys produce one active durable deletion receipt');
 assert.deepEqual(await requests.list(B),[]);await assert.rejects(requests.cancel(B,receipt.id),e=>e.status===404);check('owner B cannot list or cancel owner A deletion requests');
 const cancelled=await requests.cancel(A,receipt.id);assert.equal(cancelled.status,'cancelled');assert.equal((await requests.cancel(A,receipt.id)).updatedAt.toISOString(),cancelled.updatedAt.toISOString());check('request cancellation is durable and retry-safe');
 const active=await requests.submit(A,randomUUID());assert.notEqual(active.id,receipt.id);check('a cancelled request permits a new request with a new receipt');
 await pool.query(`CREATE FUNCTION fixture_reject_request() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic write failure'; END $$; CREATE TRIGGER fixture_request_failure BEFORE INSERT ON account_deletion_requests FOR EACH ROW EXECUTE FUNCTION fixture_reject_request()`);
 await assert.rejects(requests.submit(B,randomUUID()));assert.deepEqual(await requests.list(B),[]);await pool.query('DROP TRIGGER fixture_request_failure ON account_deletion_requests');check('database failure never acknowledges or leaves an invented receipt');
 const a1=await createSession({userId:A}),a2=await createSession({userId:A}),b1=await createSession({userId:B});
 const express=(await import('express')).default,app=express();app.set('trust proxy','loopback');app.use(express.json());app.use('/api/account',(await import('../../server/routes/account.mjs')).default);app.use('/api/private-history',(await import('../../server/routes/private-history.mjs')).default);
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));let callId=0;
 const call=async(method,url,token=a1.token,body,peer)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api/account${url}`,{method,headers:{'Content-Type':'application/json','X-Forwarded-For':peer||`192.0.2.${++callId}`,...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,body:await r.json(),headers:r.headers};};
 const historyCall=async(method,kind,token,body)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api/private-history${kind?'/'+kind:''}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,body:await r.json()};};
 const historyOperation={operationId:randomUUID(),expectedRevision:0,payload:{value:'Synthetic saved practice'}};
 const savedHistory=await historyCall('PUT','test-lifecycle',a1.token,historyOperation);assert.equal(savedHistory.status,200);assert.equal(savedHistory.body.item.user_id,A);assert.deepEqual((await historyCall('GET','test-lifecycle',b1.token)).body.item,null);check('existing private-history route saves only the authenticated owner after its missing tables are supplied');
 const retriedHistory=await historyCall('PUT','test-lifecycle',a1.token,historyOperation);assert.equal(retriedHistory.body.item.id,savedHistory.body.item.id);assert.equal(retriedHistory.body.item.revision,1);check('private-history retries preserve one durable operation receipt');
 assert.equal((await historyCall('PUT','test-lifecycle',a1.token,{...historyOperation,payload:{value:'Conflicting retry'}})).status,409);assert.equal((await historyCall('PUT','test-lifecycle',a1.token,{operationId:randomUUID(),expectedRevision:0,payload:{value:'Stale'}})).status,409);check('private-history conflicting retries and stale edits are refused');
 assert.equal((await historyCall('PUT','test-lifecycle',a1.token,{...historyOperation,userId:B})).status,400);assert.equal((await historyCall('GET','test-lifecycle',null)).status,401);check('private-history ownership injection and unauthenticated access are refused');
 await pool.query('ALTER TABLE private_history_operations RENAME TO fixture_private_history_operations');assert.equal((await historyCall('PUT','test-lifecycle',a1.token,{operationId:randomUUID(),expectedRevision:1,payload:{value:'Must roll back'}})).status,503);await pool.query('ALTER TABLE fixture_private_history_operations RENAME TO private_history_operations');assert.equal((await historyCall('GET','test-lifecycle',a1.token)).body.item.revision,1);check('private-history receipt failure rolls back the saved content');
 const removedHistory=await historyCall('DELETE','test-lifecycle',a1.token,{operationId:randomUUID(),expectedRevision:1});assert.equal(removedHistory.status,200);assert.equal(removedHistory.body.item.payload,null);assert.ok(removedHistory.body.item.deleted_at);check('private-history deletion records a durable tombstone');
 const listed=await call('GET','/sessions');assert.equal(listed.status,200);assert.equal(listed.body.sessions.length,2);assert.equal(listed.body.sessions.filter(r=>r.isCurrent).length,1);assert.ok(!JSON.stringify(listed.body).includes('token'));check('real HTTP session list shows durable families and the actual current session');
 assert.equal((await call('DELETE','/sessions/'+a2.family.id,b1.token)).status,404);assert.equal((await call('DELETE','/sessions/'+a1.family.id)).status,400);
 assert.equal((await call('DELETE','/sessions/'+a2.family.id)).status,200);await assert.rejects(verifySessionToken(a2.token));await assert.rejects(rotateSession(a2.refreshToken));assert.equal((await call('DELETE','/sessions/'+a2.family.id)).status,200);check('revoking another owned session rejects bearer and refresh credentials; retries remain safe');
 assert.equal((await call('GET','/sessions',null)).status,401);check('anonymous account lifecycle requests are rejected');
 const forged=await call('POST','/delete-request',a1.token,{confirmation:'DELETE MY ACCOUNT',requestKey:randomUUID(),userId:B});assert.equal(forged.status,400);check('request API rejects caller-supplied owner and extra fields');
 const submitted=await call('POST','/delete-request',a1.token,{confirmation:'DELETE MY ACCOUNT',requestKey:randomUUID()});assert.equal(submitted.status,202);assert.equal(submitted.body.request.id,active.id);assert.equal(submitted.headers.get('cache-control'),'private, no-store');assert.equal((await call('GET','/delete-requests')).body.requests.length,2);check('real HTTP request returns the saved receipt and reload retrieves the same status');
 assert.equal((await call('DELETE','/',a1.token,{password})).status,409);assert.equal((await pool.query('SELECT count(*) FROM users WHERE id=$1',[A])).rows[0].count,'1');check('unsafe legacy direct-delete route cannot partially erase an account');
 const exported=await call('GET','/export');assert.equal(exported.status,200);assert.equal(exported.body.user.id,A);assert.equal(exported.body.deletionRequests.length,2);assert.deepEqual(exported.body.conversationContext,emptyConversation());assert.ok(!JSON.stringify(exported.body).includes(passwordHash));assert.ok(!JSON.stringify(exported.body).includes(B));check('real authenticated export includes only this owner and excludes password material');
 // One continuous client exhausts the shared sensitive-operation budget.
 const peer='198.51.100.42';
 for(let i=0;i<3;i++)assert.equal((await call('GET','/export',a1.token,undefined,peer)).status,200);
 assert.equal((await call('POST','/delete-request',a1.token,{confirmation:'DELETE MY ACCOUNT',requestKey:randomUUID()},peer)).status,202);
 assert.equal((await call('DELETE','/delete-requests/'+receipt.id,a1.token,undefined,peer)).status,200);
 assert.equal((await call('GET','/export',a1.token,undefined,peer)).status,429);
 const independent=await createSession({userId:A});
 assert.equal((await call('DELETE','/sessions/'+independent.family.id,a1.token,undefined,peer)).status,200,'revocation must remain available after the sensitive-operation budget is exhausted');
 await assert.rejects(verifySessionToken(independent.token));await assert.rejects(rotateSession(independent.refreshToken));
 check('same-IP export and deletion-request budget exhaustion cannot block session revocation');
 const raced=await createSession({userId:A});
 const [rotation,revocation]=await Promise.allSettled([rotateSession(raced.refreshToken),call('DELETE','/sessions/'+raced.family.id,a1.token,undefined,peer)]);
 assert.equal(revocation.status,'fulfilled');assert.equal(revocation.value.status,200);await assert.rejects(verifySessionToken(raced.token));
 if(rotation.status==='fulfilled'){await assert.rejects(verifySessionToken(rotation.value.token));await assert.rejects(rotateSession(rotation.value.refreshToken));}
 check('refresh racing with revocation cannot leave a usable credential after revocation completes');
 let limited;for(let i=0;i<31;i++){limited=await call('DELETE','/sessions/'+independent.family.id,a1.token,undefined,`203.0.113.${i+1}`);if(limited.status===429)break;assert.equal(limited.status,200);}
 assert.equal(limited.status,429);assert.equal(limited.body.code,'SESSION_REVOCATION_RATE_LIMITED');assert.ok(Number(limited.headers.get('retry-after'))>0);
 const b2=await createSession({userId:B});assert.equal((await call('DELETE','/sessions/'+b2.family.id,b1.token,undefined,peer)).status,200);await assert.rejects(verifySessionToken(b2.token));
 check('revocation throttling follows the authenticated owner across IP changes and does not consume another owner budget');
 // Recovery token is synthetic; no provider email or real credential is used.
 const reset='a'.repeat(64),resetHash=sha(reset);
 await pool.query('INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,now()+interval \'1 hour\')',[randomUUID(),A,resetHash]);
 const recovered=await call('POST','/password-reset/confirm',null,{token:reset,password:'Synthetic-after-recovery-369!'});assert.equal(recovered.status,200);assert.equal((await call('POST','/password-reset/confirm',null,{token:reset,password:'Synthetic-repeat-369!'})).status,400);await assert.rejects(verifySessionToken(a1.token));await assert.rejects(rotateSession(a1.refreshToken));check('password recovery consumes one token and revokes existing access and refresh sessions');
 await assert.rejects(createSession({userId:A,expectedPasswordHash:passwordHash,expectedMfaEnabled:false}));check('login with a password checked before recovery cannot issue a stale session');
 await pool.query('INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,now()-interval \'1 minute\')',[randomUUID(),A,sha('b'.repeat(64))]);assert.equal((await call('POST','/password-reset/confirm',null,{token:'b'.repeat(64),password:'Synthetic-unused-369!'})).status,400);check('expired recovery tokens are refused');
 const a3=await createSession({userId:A});assert.equal((await call('POST','/password',a3.token,{currentPassword:'Synthetic-after-recovery-369!',newPassword:'Synthetic-changed-369!'})).status,200);await assert.rejects(verifySessionToken(a3.token));check('password change atomically revokes every existing session');
 fs.writeFileSync(dir+'/private-proof.json',JSON.stringify({requestId:active.id,revokedToken:a2.token}),{mode:0o600});
 fs.writeFileSync(dir+'/receipt.json',JSON.stringify({checks,syntheticUsers:2,liveProviderCalls:0,realUserRecordsRead:0}));
 server.close();await pool.end();process.exit(0);
}
