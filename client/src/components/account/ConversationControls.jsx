import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/queryClient';
export default function ConversationControls() {
  const [pending,setPending]=useState(false),[message,setMessage]=useState('');
  async function clear(){
    if(!window.confirm('Clear saved AI conversation messages, summaries, and conversation profile? This cannot be undone. Your journals and other saved tools are separate.'))return;
    setPending(true);
    try{const result=await apiRequest('DELETE','/api/ai/history');if(result.contextCleared!==true)throw new Error('Unconfirmed');setMessage(result.cleanupPending?'Conversation context cleared. Removal of older file copies is pending and will be retried.':'Saved conversation context and older file copies cleared.');}
    catch{setMessage('Complete clearing could not be confirmed. Please retry.');}
    finally{setPending(false);}
  }
  return <section aria-label="AI conversation data" className="rounded-xl border p-4 space-y-3">
    <h3>AI conversation data</h3><p>Clear saved chat messages, summaries, and the profile used for AI conversation context. This does not remove journals, other saved tools, or existing backups.</p>
    <Button variant="outline" disabled={pending} onClick={clear}>{pending?'Clearing…':'Clear AI conversation data'}</Button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
