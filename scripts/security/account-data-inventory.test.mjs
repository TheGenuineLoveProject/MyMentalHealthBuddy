import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyAccountDataInventory, parseReviewedPolicy } from './verify-account-data-inventory.mjs';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const inventoryPath = 'server/account/accountDataInventory.reviewed.json';
const policyPath = 'server/account/accountExportPolicy.mjs';
const gatePath = 'scripts/security/verify-account-data-inventory.mjs';
const originalInventory = JSON.parse(fs.readFileSync(path.join(sourceRoot, inventoryPath), 'utf8'));
const names = [...originalInventory.sources.map(s=>s.path), inventoryPath, policyPath, gatePath];
const originals = new Map(names.map(file=>[file,fs.readFileSync(path.join(sourceRoot,file))]));
const results = [];
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mmhb-inventory-gate-'));
  try {
    for (const [file,bytes] of originals) { fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true}); fs.writeFileSync(path.join(root,file),bytes); }
    return fn(root);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
}
function edit(root,file,change) { const target=path.join(root,file); fs.writeFileSync(target,change(fs.readFileSync(target,'utf8'))); }
function repin(root,file) {
  edit(root,inventoryPath,text=>{const data=JSON.parse(text);data.sources.find(s=>s.path===file).sha256=sha(fs.readFileSync(path.join(root,file)));return JSON.stringify(data);});
}
function policyEdit(root,change) {
  edit(root,policyPath,text=>{
    const {entries}=parseReviewedPolicy(text);
    const literal=JSON.stringify(entries,null,2);
    assert.ok(text.includes(literal),'Fixture policy must retain reviewed literal formatting');
    change(entries);
    return text.replace(literal,JSON.stringify(entries,null,2));
  });
}
function fail(root,code) { assert.throws(()=>verifyAccountDataInventory({root}),error=>error.message.includes(code)); }
function check(name,fn) { fixture(fn); results.push({name,status:'PASS'}); console.log(`PASS ${name}`); }

check('reviewed 82 canonical, 6 additive tables and 14 projections pass',root=>{
  const result=verifyAccountDataInventory(root);
  assert.equal(result.canonicalTables,82);assert.equal(result.additiveTables,6);assert.equal(result.projections,14);
  assert.equal(result.behaviorTested,false);assert.equal(result.liveDatabaseQueried,false);assert.equal(result.sourceFiles,10);
});
check('any shared source drift requires hash review',root=>{edit(root,'shared/schema.mjs',s=>s+'\n// changed\n');fail(root,'SOURCE_REVIEW_REQUIRED:shared/schema.mjs');});
check('new canonical field fails even after source hash repin',root=>{edit(root,'shared/schema.mjs',s=>s.replace('name: varchar("name",','privateSecret: text("private_secret"),\n  name: varchar("name",'));repin(root,'shared/schema.mjs');fail(root,'CANONICAL_FIELD_SET_DRIFT:users');});
check('owner physical-column drift fails after repin',root=>{edit(root,'shared/schema.mjs',s=>s.replace('userId: uuid("user_id")','userId: uuid("account_id")'));repin(root,'shared/schema.mjs');fail(root,'CANONICAL_FIELD_SET_DRIFT:journals');});
check('owner type drift fails after repin',root=>{edit(root,'shared/schema.mjs',s=>s.replace('userId: uuid("user_id")','userId: text("user_id")'));repin(root,'shared/schema.mjs');fail(root,'CANONICAL_FIELD_TYPE_DRIFT:journals.user_id');});
check('new table in shared schema fails after repin',root=>{edit(root,'shared/schema.mjs',s=>s+'\nexport const extra = pgTable("extra_owned", {\n  userId: uuid("user_id")\n});\n');repin(root,'shared/schema.mjs');fail(root,'CANONICAL_TABLE_SET_DRIFT');});
check('removed canonical table fails after repin',root=>{edit(root,'shared/schema.mjs',s=>s.replace(/export const analytics = pgTable\("analytics", \{[\s\S]*?\n\}\);/,''));repin(root,'shared/schema.mjs');fail(root,'CANONICAL_TABLE_SET_DRIFT');});
check('refresh bridge change requires source review',root=>{edit(root,'database/schema/index.ts',s=>s+'\nexport * from "./unreviewed.ts";\n');fail(root,'SOURCE_REVIEW_REQUIRED:database/schema/index.ts');});
check('refresh-token new field fails after repin',root=>{edit(root,'server/db/schema/refreshTokens.js',s=>s.replace('tokenHash: text("token_hash")','rawToken: text("raw_token"),\n    tokenHash: text("token_hash")'));repin(root,'server/db/schema/refreshTokens.js');fail(root,'CANONICAL_FIELD_SET_DRIFT:refresh_tokens');});
check('manual-additive owner type change fails after repin',root=>{edit(root,'server/db/migrations/private-history-additive.sql',s=>s.replace('user_id uuid NOT NULL','user_id text NOT NULL'));repin(root,'server/db/migrations/private-history-additive.sql');fail(root,'ADDITIVE_FIELD_TYPE_DRIFT:private_history_items.user_id');});
check('manual-additive new field fails after repin',root=>{edit(root,'migrations/manual/20261008_revocable_sessions.sql',s=>s.replace('kind text NOT NULL','credential_copy text,\n  kind text NOT NULL'));repin(root,'migrations/manual/20261008_revocable_sessions.sql');fail(root,'ADDITIVE_FIELD_SET_DRIFT:auth_session_families');});
check('new declaration file is detected',root=>{fs.writeFileSync(path.join(root,'database/schema/extra.ts'),'export const extra = pgTable("extra", {});');fail(root,'SCHEMA_DECLARATION_FILE_SET_DRIFT');});
check('new migration file is detected',root=>{fs.writeFileSync(path.join(root,'migrations/new-owned.sql'),'CREATE TABLE extra_owned (user_id uuid);');fail(root,'MIGRATION_FILE_SET_DRIFT');});
check('bootstrap physical-column drift fails after repin',root=>{edit(root,'server/db/schema.canonical.sql',s=>s.replace('CREATE TABLE IF NOT EXISTS "users" (','CREATE TABLE IF NOT EXISTS "users" (\n\t"extra_secret" text,'));repin(root,'server/db/schema.canonical.sql');fail(root,'BOOTSTRAP_FIELD_SET_DRIFT:users');});
check('missing referenced schema fails closed',root=>{fs.unlinkSync(path.join(root,'shared/schema.mjs'));assert.throws(()=>verifyAccountDataInventory({root}),{code:'ENOENT'});});
check('password-hash projection is rejected',root=>{policyEdit(root,p=>p[0].fields.passwordHash='password_hash');fail(root,'POLICY_FORBIDDEN_FIELD:user');});
check('encrypted provider credential projection is rejected',root=>{policyEdit(root,p=>p.find(e=>e.table==='biometric_connections').fields.accessToken='encrypted_access_token');fail(root,'POLICY_FORBIDDEN_FIELD:biometricConnections');});
check('opaque metadata projection is rejected',root=>{policyEdit(root,p=>p.find(e=>e.table==='biometric_readings').fields.metadata='metadata');fail(root,'POLICY_FORBIDDEN_FIELD:biometricReadings');});
check('opaque preferences projection is rejected',root=>{policyEdit(root,p=>p.find(e=>e.table==='user_preferences').fields.preferences='preferences');fail(root,'POLICY_FORBIDDEN_FIELD:userPreferences');});
check('email-based owner expansion is rejected',root=>{policyEdit(root,p=>p[0].ownerColumn='email');fail(root,'POLICY_OWNER_NOT_APPROVED:user');});
check('undeclared field is rejected',root=>{policyEdit(root,p=>p[0].fields.unknown='unknown_column');fail(root,'POLICY_FIELD_NOT_DECLARED:user');});
check('adding an unreviewed but non-secret field is rejected',root=>{policyEdit(root,p=>p[0].fields.role='role');fail(root,'POLICY_PROJECTION_REVIEW_REQUIRED');});
check('changing an output alias requires review',root=>{policyEdit(root,p=>{p[0].fields.accountEmail=p[0].fields.email;delete p[0].fields.email;});fail(root,'POLICY_PROJECTION_REVIEW_REQUIRED');});
check('fourteenth projection is rejected',root=>{policyEdit(root,p=>p.push({...p[0],section:'extra'}));fail(root,'POLICY_SECTION_COUNT_DRIFT');});
check('duplicate section is rejected',root=>{policyEdit(root,p=>p[1].section=p[0].section);fail(root,'POLICY_DUPLICATE_SECTION');});
check('duplicate table is rejected',root=>{policyEdit(root,p=>p[1].table=p[0].table);fail(root,'POLICY_DUPLICATE_TABLE');});
check('dynamic wrapper transformation requires review',root=>{edit(root,policyPath,s=>s.replace('fields: Object.freeze(entry.fields)','fields: Object.freeze({ ...entry.fields, leaked: "password_hash" })'));fail(root,'POLICY_WRAPPER_REVIEW_REQUIRED');});
check('computed projection is not evaluated or accepted',root=>{edit(root,policyPath,s=>s.replace('"id": "id"','"id": globalThis.process.exit(0)'));fail(root,'POLICY_MUST_BE_LITERAL_JSON_ARRAY');});
check('reviewed ownership-type inconsistency is rejected',root=>{edit(root,inventoryPath,s=>{const data=JSON.parse(s);data.canonicalTables.users.owners[0].type='text';return JSON.stringify(data);});fail(root,'CANONICAL_OWNER_DRIFT:users');});
check('CLI succeeds without database configuration',root=>{
  const result=spawnSync(process.execPath,[path.join(root,gatePath)],{env:{PATH:process.env.PATH||''},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/ACCOUNT_DATA_INVENTORY_VERIFY_PASS/);
});
check('CLI failure is nonzero and does not print changed source content',root=>{
  edit(root,'shared/schema.mjs',s=>s+'\nconst credential = "SYNTHETIC_SECRET_DO_NOT_PRINT";\n');
  const result=spawnSync(process.execPath,[path.join(root,gatePath)],{env:{PATH:process.env.PATH||''},encoding:'utf8'});
  assert.equal(result.status,1);assert.match(result.stderr,/SOURCE_REVIEW_REQUIRED/);
  assert.ok(!(result.stdout+result.stderr).includes('SYNTHETIC_SECRET_DO_NOT_PRINT'));
});
for(const [file,bytes] of originals) assert.equal(sha(fs.readFileSync(path.join(sourceRoot,file))),sha(bytes),`Original repair input changed: ${file}`);
const receipt={generatedAt:new Date().toISOString(),passed:results.length,failed:0,tests:results,sourceInputsUnchanged:true,offlineOnly:true,behaviorTested:false,
  boundary:'Tests verify source inventory and static projection gate failures. They do not establish route, live ownership, live schema, retention, or provider behavior.'};
if(process.env.INVENTORY_TEST_RECEIPT) fs.writeFileSync(process.env.INVENTORY_TEST_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
console.log(`ALL ${results.length} INVENTORY GATE CHECKS PASSED; no database or provider access.`);
