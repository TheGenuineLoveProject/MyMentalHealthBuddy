import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tables=['users','journals','moods','subscriptions','user_preferences','wellness_goals','biometric_connections','biometric_readings','healing_journeys','user_journey_progress','account_deletion_requests','account_conversation_state','auth_session_families','auth_session_refresh_credentials','private_history_items','private_history_operations'];
const secret='SYNTHETIC_PRIVATE_SQL_MUST_NOT_LEAK';
function run({rows=tables,mode='ok',empty=false}={}) {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mmhb-restore-contract-'));
 try{
  fs.writeFileSync(dir+'/backup.sql',empty?'':'-- synthetic');
  fs.writeFileSync(dir+'/psql',`#!/bin/sh\nphase=query\nfor arg in "$@"; do if [ "$arg" = '-f' ]; then phase=restore; fi; done\nif [ "$MMHB_FAILURE" = "$phase" ]; then echo "$MMHB_SECRET"; echo "$MMHB_SECRET" >&2; exit 1; fi\nif [ "$phase" = 'query' ]; then printf '%s\\n' "$MMHB_ROWS"; fi\n`,{mode:0o700});
  return spawnSync('/bin/bash',[root+'/scripts/db/verify-restore.sh'],{env:{PATH:dir+':/usr/bin:/bin',RESTORE_DATABASE_URL:'postgresql://synthetic@invalid.test/fixture',BACKUP_FILE:dir+'/backup.sql',MMHB_ROWS:rows.join('\n'),MMHB_FAILURE:mode,MMHB_SECRET:secret},encoding:'utf8',timeout:5000});
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('complete sixteen-table recovery inventory passes',()=>{const r=run();assert.equal(r.status,0);assert.match(r.stdout,/DATABASE RESTORE VERIFY PASS/);});
for(const table of tables)test(`recovery refuses missing ${table}`,()=>{const r=run({rows:tables.filter(t=>t!==table)});assert.equal(r.status,1);assert.doesNotMatch(r.stdout,/DATABASE RESTORE VERIFY PASS/);});
for(const mode of ['restore','query'])test(`recovery ${mode} errors fail without exposing SQL content`,()=>{const r=run({mode});assert.equal(r.status,1);assert.ok(!(r.stdout+r.stderr).includes(secret));});
test('empty backup cannot claim recovery success',()=>assert.equal(run({empty:true}).status,1));
test('duplicate or zero table output cannot claim recovery success',()=>{assert.equal(run({rows:[...tables,tables[0]]}).status,1);assert.equal(run({rows:[]}).status,1);});
