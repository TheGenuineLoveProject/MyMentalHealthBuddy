import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/queryClient';
import { useAuth } from '@/hooks/useAuth';

// Keyed by account: a pending receipt or confirmation must never cross accounts.
export default function DeleteAccountPage() {
  const { user } = useAuth();
  return user?.id ? <DeletionRequestForm key={user.id} owner={user.id} /> : <main className="container max-w-xl py-12"><h1>Account deletion request</h1><Link href="/login">Sign in to manage your request</Link></main>;
}
function DeletionRequestForm({owner}) {
  const client=useQueryClient();
  const [confirmation,setConfirmation]=useState('');
  const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID());
  const [message,setMessage]=useState('');
  const key=['/api/account/delete-requests',owner];
  const {data,isLoading,error,refetch}=useQuery({queryKey:key,queryFn:()=>apiRequest('GET','/api/account/delete-requests')});
  const requests=Array.isArray(data?.requests)?data.requests:[];
  const active=requests.find(r=>r.status==='received');
  const submit=useMutation({
    mutationFn:()=>apiRequest('POST','/api/account/delete-request',{confirmation,requestKey}),
    onSuccess:({request})=>{client.setQueryData(key,old=>({ok:true,requests:[request,...(old?.requests||[]).filter(r=>r.id!==request.id)]}));setConfirmation('');setMessage('Your request is saved. Your account remains active while it awaits review.');void client.invalidateQueries({queryKey:key});},
    onError:()=>{setMessage('Saving could not be confirmed. Refresh the status or retry; a retry will not create a duplicate active request.');},
  });
  const cancel=useMutation({
    mutationFn:id=>apiRequest('DELETE',`/api/account/delete-requests/${id}`),
    onSuccess:({request})=>{client.setQueryData(key,old=>({ok:true,requests:(old?.requests||[]).map(r=>r.id===request.id?request:r)}));setRequestKey(crypto.randomUUID());setMessage('Request cancelled. Your account remains active.');void client.invalidateQueries({queryKey:key});},
    onError:()=>setMessage('Cancellation could not be confirmed. Refresh the status before trying again.'),
  });
  return <main className="container max-w-xl py-12">
    <Link href="/settings">Back to settings</Link>
    <Card className="mt-5"><CardHeader><h1 className="text-2xl font-semibold">Account deletion request</h1></CardHeader><CardContent className="space-y-5">
      <p>Submit a request for review and track its saved status here. Submitting a request does not delete or deactivate your account.</p>
      <p>No deletion date or confirmation email is promised by this form. You can cancel a received request here.</p>
      <Link href="/settings">Download your account data in Settings</Link>
      {message&&<p role="status">{message}</p>}
      {isLoading&&<p role="status">Loading your saved requests…</p>}
      {error&&<div role="alert"><p>Saved requests could not be loaded. No status is confirmed.</p><Button onClick={()=>refetch()}>Retry status</Button></div>}
      {!error&&!isLoading&&active&&<section aria-label="Saved deletion request" className="rounded-lg border p-4 space-y-2">
        <h2>Request received</h2><p>Receipt: <code>{active.id}</code></p><p>Saved {new Date(active.createdAt).toLocaleString()}</p>
        <Button variant="outline" onClick={()=>cancel.mutate(active.id)} disabled={cancel.isPending||submit.isPending}>{cancel.isPending?'Cancelling…':'Cancel request'}</Button>
      </section>}
      {!error&&!isLoading&&!active&&<form onSubmit={e=>{e.preventDefault();submit.mutate();}} className="space-y-3">
        <label htmlFor="deletion-confirmation">Type DELETE MY ACCOUNT to request deletion</label>
        <input id="deletion-confirmation" className="w-full rounded border p-3" value={confirmation} autoComplete="off" onChange={e=>setConfirmation(e.target.value)} />
        <Button type="submit" disabled={confirmation!=='DELETE MY ACCOUNT'||submit.isPending||cancel.isPending}>{submit.isPending?'Saving request…':'Submit deletion request'}</Button>
      </form>}
      {!!requests.filter(r=>r.status==='cancelled').length&&<section aria-label="Cancelled requests"><h2>Cancelled requests</h2>{requests.filter(r=>r.status==='cancelled').map(r=><p key={r.id}><code>{r.id}</code> — Cancelled</p>)}</section>}
    </CardContent></Card>
  </main>;
}
