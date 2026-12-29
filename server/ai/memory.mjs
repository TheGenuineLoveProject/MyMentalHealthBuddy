import { summarizeWithAI } from './summarizer.mjs';
import { extractProfile } from './profileExtractor.mjs';
import { mergeProfiles } from './profileStore.mjs';
import { conversationStore, readConversationSnapshot, normalizeConversationUserId } from '../account/conversationStore.mjs';
export async function loadMemory(userId, limit=6) { return (await readConversationSnapshot(userId))?.context.messages.slice(-limit) || []; }
export async function saveMemory(userId, message, reply, openai, snapshot) {
  const owner=normalizeConversationUserId(userId);
  if(!owner)return {persisted:false};
  if(!snapshot)throw new Error('Conversation snapshot required');
  const context=await prepareConversationTurn({snapshot,message,reply,openai});
  await (await conversationStore()).save(owner,snapshot,context);
  return {persisted:true};
}
export async function prepareConversationTurn({snapshot,message,reply,openai,summarize=summarizeWithAI,extract=extractProfile}) {
  let history=[...snapshot.context.messages,{role:'user',content:message},{role:'assistant',content:reply}];
  let summary=snapshot.context.summary, profile=snapshot.context.profile;
  if(openai&&history.length>=4&&history.length%4===0){
    try{const fresh=await extract({openai,history});if(fresh)profile=mergeProfiles(profile,fresh);}catch{/* Keep existing profile on provider failure. */}
  }
  if(history.length>12){
    let next='';
    try{next=await summarize({openai,history});}catch{/* Keep every message on compaction failure. */}
    if(typeof next==='string'&&next.trim()){summary=next;history=history.slice(-6);}
  }
  return {messages:history,summary,profile};
}
