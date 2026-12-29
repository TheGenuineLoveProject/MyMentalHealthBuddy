import fs from 'node:fs/promises';
import path from 'node:path';
import { exportConversationContext as readLegacyContext } from './conversationContextExport.mjs';
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const normalizeConversationUserId = value => typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
export const emptyConversation = () => ({ messages: [], summary: '', profile: null });
export class ConversationChanged extends Error { constructor() { super('Conversation changed; retry with current context'); this.code = 'CONVERSATION_CHANGED'; } }
export function validateConversation(context) {
  if (!context || !Array.isArray(context.messages) || context.messages.some(m => !m || !['user','assistant'].includes(m.role) || typeof m.content !== 'string') || typeof context.summary !== 'string' || (context.profile !== null && (typeof context.profile !== 'object' || Array.isArray(context.profile)))) throw new Error('Invalid conversation context');
  const safe = {messages:context.messages.map(({role,content})=>({role,content})),summary:context.summary,profile:context.profile};
  if (Buffer.byteLength(JSON.stringify(safe)) > 16*1024*1024) throw new Error('Conversation size limit');
  return safe;
}
export async function removeLegacyConversation(userId) {
  const owner=normalizeConversationUserId(userId);
  if (!owner) throw new Error('Account identity required');
  let failed=false;
  for (const [directory,extension] of [['memory','json'],['memory-summary','txt'],['memory-profile','json']]) {
    const base=path.resolve('data',directory);
    try {
      // Reject directory aliases; never traverse a symlink to remove another store.
      if (await fs.realpath(base) !== base) throw new Error('Unexpected conversation directory');
      await fs.rm(path.join(base,`${owner}.${extension}`),{force:true});
    } catch(e) { if(e.code !== 'ENOENT') failed=true; }
  }
  if(failed) throw new Error('Legacy context cleanup pending');
}
export function createConversationStore({pool, readLegacy=readLegacyContext, removeLegacy=removeLegacyConversation}) {
  const ownerId=value=>{const id=normalizeConversationUserId(value);if(!id)throw new Error('Account identity required');return id;};
  async function transaction(operation) {
    const client=await pool.connect(); let rollbackFailed=false;
    try {await client.query('BEGIN');await client.query("SET LOCAL lock_timeout='5s'");const result=await operation(client);await client.query('COMMIT');return result;}
    catch(e){try{await client.query('ROLLBACK');}catch{rollbackFailed=true;}throw e;}
    finally{client.release(rollbackFailed);}
  }
  async function state(client, owner) {
    const account=await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[owner]);
    if(account.rowCount!==1)throw new Error('Account unavailable');
    await client.query('INSERT INTO account_conversation_state(user_id) VALUES($1) ON CONFLICT DO NOTHING',[owner]);
    return (await client.query('SELECT generation,revision,context,cleanup_pending FROM account_conversation_state WHERE user_id=$1 FOR UPDATE',[owner])).rows[0];
  }
  const store={
    async snapshot(userId) {
      const owner=ownerId(userId);
      return transaction(async client=>{
        const row=await state(client,owner);
        if(row.context===null){
          row.context=validateConversation(await readLegacy(owner));
          await client.query('UPDATE account_conversation_state SET context=$2::jsonb,cleanup_pending=true,updated_at=clock_timestamp() WHERE user_id=$1',[owner,JSON.stringify(row.context)]);
        }
        return {generation:row.generation,revision:row.revision,context:validateConversation(row.context)};
      });
    },
    async current(userId,snapshot) {
      const result=await pool.query('SELECT generation FROM account_conversation_state WHERE user_id=$1',[ownerId(userId)]);
      return result.rowCount===1 && result.rows[0].generation===snapshot?.generation;
    },
    async save(userId,snapshot,context) {
      const owner=ownerId(userId),safe=validateConversation(context);
      return transaction(async client=>{
        const row=await state(client,owner);
        if(row.generation!==snapshot?.generation||row.revision!==snapshot?.revision)throw new ConversationChanged();
        await client.query('UPDATE account_conversation_state SET context=$2::jsonb,revision=revision+1,updated_at=clock_timestamp() WHERE user_id=$1',[owner,JSON.stringify(safe)]);
        return true;
      });
    },
    async clear(userId) {
      const owner=ownerId(userId);
      await transaction(async client=>{
        await state(client,owner);
        await client.query('UPDATE account_conversation_state SET context=$2::jsonb,generation=generation+1,revision=revision+1,cleanup_pending=true,updated_at=clock_timestamp() WHERE user_id=$1',[owner,JSON.stringify(emptyConversation())]);
        // Same commit clears the legacy SQL history and creates the durable file job.
        await client.query('DELETE FROM ai_messages WHERE user_id=$1',[owner]);
      });
      const cleaned=await store.cleanup(owner);
      return {contextCleared:true,cleanupPending:!cleaned};
    },
    async cleanup(userId) {
      const owner=ownerId(userId);
      try {
        return await transaction(async client=>{
          const row=(await client.query('SELECT cleanup_pending FROM account_conversation_state WHERE user_id=$1 FOR UPDATE',[owner])).rows[0];
          if(!row?.cleanup_pending)return true;
          await removeLegacy(owner);
          await client.query('UPDATE account_conversation_state SET cleanup_pending=false WHERE user_id=$1',[owner]);
          return true;
        });
      }catch{return false;}
    },
    async retryPending() {
      const pending=await pool.query('SELECT user_id FROM account_conversation_state WHERE cleanup_pending=true ORDER BY updated_at LIMIT 25');
      let completed=0;
      for(const {user_id} of pending.rows)if(await store.cleanup(user_id))completed++;
      return {checked:pending.rowCount,completed};
    },
  };
  return store;
}
let defaultStore;
export async function conversationStore() {
  if(!defaultStore)defaultStore=createConversationStore({pool:(await import('../db/connection.mjs')).pool});
  return defaultStore;
}
export async function readConversationSnapshot(userId) {const owner=normalizeConversationUserId(userId);return owner?(await conversationStore()).snapshot(owner):null;}
export async function exportDurableConversation(userId) {return (await (await conversationStore()).snapshot(userId)).context;}
export function startConversationCleanup() {
  let running=false;
  const run=async()=>{if(running)return;running=true;try{await (await conversationStore()).retryPending();}catch{console.warn('Conversation cleanup retry unavailable');}finally{running=false;}};
  void run(); const timer=setInterval(run,60000);timer.unref();return()=>clearInterval(timer);
}
