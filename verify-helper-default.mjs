import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'..');
const {Client}=createRequire(path.join(root,'repo/package.json'))('pg');
const config=JSON.parse(await fs.readFile(path.join(root,'runtime/connection.json'),'utf8'));
const ca=await fs.readFile(path.join(root,'runtime/server.crt'),'utf8');
const url=new URL(`postgresql://${config.host}:${config.port}/mmhb_atomic_refined`);url.username=config.user;url.password=config.password;
Object.assign(process.env,{DATABASE_URL:url.href,DATABASE_SSL:'true',DATABASE_SSL_CA_PEM:ca,NODE_ENV:'test',LOG_LEVEL:'error',DOTENV_CONFIG_PATH:path.join(root,'runtime/absent.env')});
const observer=new Client({...config,database:'mmhb_atomic_refined',ssl:{ca,rejectUnauthorized:true}});await observer.connect();
const moduleUrl=pathToFileURL(path.join(root,'repo/server/services/refreshTokens.service.mjs')).href;
const {storeRefreshToken,revokeRefreshToken}=await import(moduleUrl);
const {pool}=await import(pathToFileURL(path.join(root,'repo/server/db/client.mjs')).href);
const run=JSON.parse(await fs.readFile(path.join(root,'qualification/refined.json'),'utf8'));
const email=`mmhb-atomic-${run.run_id}-success@example.invalid`;
const token=randomBytes(32).toString('hex');
const userId=(await observer.query('SELECT id FROM users WHERE email=$1',[email])).rows[0].id;
const total=async()=>Number((await observer.query('SELECT count(*) FROM refresh_tokens')).rows[0].count);
let inserted=false;
try{
 const before=await total();
 const saved=await storeRefreshToken({userId,token});inserted=true;
 assert.equal(saved.tokenHash,createHash('sha256').update(token).digest('hex'));
 assert(saved.expiresAt instanceof Date && saved.expiresAt>new Date());
 assert.equal(await total(),before+1);
 assert.equal((await observer.query('SELECT count(*)::int AS n FROM refresh_tokens WHERE user_id=$1 AND token_hash=$2',[userId,saved.tokenHash])).rows[0].n,1);
 await revokeRefreshToken({userId,token});inserted=false;
 assert.equal(await total(),before);
 const receipt={schema:'MMHB_REFRESH_HELPER_DEFAULT_V1',status:'PASS',supplied_executor:false,returned_hash_verified:true,expiry_verified:true,native_storage_verified:true,cleanup_verified:true,source:run.source};
 await fs.writeFile(path.join(root,'qualification/helper-default.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({status:receipt.status,supplied_executor:receipt.supplied_executor,native_storage_verified:receipt.native_storage_verified,cleanup_verified:receipt.cleanup_verified}));
}finally{
 if(inserted)await revokeRefreshToken({userId,token});
 await pool.end();await observer.end();
}
