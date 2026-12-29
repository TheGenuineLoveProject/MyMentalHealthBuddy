import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Monitor, Globe, Clock, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/queryClient';

function formatDate(dateStr) {
  if (!dateStr) return 'Unknown';
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function failureMessage(error, revoking = false) {
  if (error?.status === 401) return 'Your sign-in has ended. Sign in again to manage your sessions.';
  if (error?.status === 429) return 'Too many requests. Wait a minute, refresh your sessions, then try again.';
  if (error?.status === 503) return revoking
    ? 'The service could not confirm revocation. Refresh your sessions to check, or retry the request.'
    : 'The session service is temporarily unavailable. Please try loading your sessions again.';
  if (error?.name === 'AbortError' || /timed out/i.test(error?.message || '')) return revoking
    ? 'The request timed out. Revocation may have completed. Refresh your sessions to check before retrying.'
    : 'Loading your sessions timed out. Please try again.';
  return revoking
    ? 'Revocation could not be confirmed. Refresh your sessions to check, or retry the request.'
    : 'Your sessions could not be loaded. Please try again.';
}

function requestReference(error) {
  const value = error?.requestId;
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(value) ? value : null;
}

// Remount all local feedback when the account changes. apiRequest also checks
// the browser session generation before returning an asynchronous result.
export default function SessionsPage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <main className="container max-w-2xl py-12"><p role="status">Loading your account…</p></main>;
  if (!user?.id) return <main className="container max-w-2xl py-12"><h1>Active Sessions</h1><Link href="/login">Sign in to manage your sessions</Link></main>;
  return <OwnedSessions key={user.id} owner={user.id} />;
}

function OwnedSessions({ owner }) {
  const client = useQueryClient();
  const inFlight = useRef(false);
  const [revokingId, setRevokingId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const queryKey = ['/api/account/sessions', owner];
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await apiRequest('GET', '/api/account/sessions');
      if (result?.ok !== true || !Array.isArray(result.sessions)) throw new Error('Invalid session response');
      return result;
    },
  });
  const sessions = Array.isArray(data?.sessions) ? data.sessions : [];

  const revoke = useMutation({
    retry: false,
    mutationFn: async sessionId => {
      const result = await apiRequest('DELETE', `/api/account/sessions/${sessionId}`);
      if (result?.ok !== true || result.revoked !== true || result.sessionId !== sessionId) throw new Error('Revocation was not confirmed');
      return result;
    },
    onSuccess: async (_, sessionId) => {
      // Remove the confirmed ended sign-in immediately and refresh the list.
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, previous => previous ? {
        ...previous, sessions: previous.sessions.filter(session => session.id !== sessionId),
      } : previous);
      setFeedback({ kind: 'success', message: 'The selected sign-in has been revoked.' });
      void client.invalidateQueries({ queryKey, exact: true });
    },
    onError: (failure, sessionId) => {
      setFeedback({
        kind: 'error', message: failureMessage(failure, true),
        requestId: requestReference(failure), sessionId,
        signInRequired: failure?.status === 401,
      });
    },
    onSettled: () => {
      inFlight.current = false;
      setRevokingId(null);
    },
  });

  function handleRevoke(sessionId) {
    // The synchronous ref also prevents a second click before React rerenders.
    if (inFlight.current || isFetching || error) return;
    const session = sessions.find(item => item.id === sessionId);
    if (!session || session.isCurrent) return;
    inFlight.current = true;
    setRevokingId(sessionId);
    setFeedback({ kind: 'pending', message: 'Revoking the selected sign-in…' });
    revoke.mutate(sessionId);
  }

  const pending = revoke.isPending || revokingId !== null;
  const retrySession = feedback?.kind === 'error'
    && !feedback.signInRequired
    && sessions.find(session => session.id === feedback.sessionId && !session.isCurrent);
  const loadReference = requestReference(error);

  return (
    <main className="container max-w-2xl py-12">
      <Card>
        <CardHeader className="pb-6">
          <h1 className="flex items-center gap-2 text-2xl md:text-3xl font-semibold">
            <Globe aria-hidden="true" className="h-6 w-6" />
            Active Sessions
          </h1>
          <CardDescription className="text-base mt-2">
            These are your active sign-ins. Device details are not stored.
            If you don't recognize a session, revoke it immediately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4" aria-busy={pending || isFetching}>
          {feedback && <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            aria-atomic="true"
            className={`rounded-lg border p-4 space-y-2 ${feedback.kind === 'error' ? 'border-destructive' : ''}`}
          >
            <p>{feedback.message}</p>
            {feedback.requestId && <p className="text-sm">Request reference: <code>{feedback.requestId}</code></p>}
            {feedback.signInRequired && <a href="/login" className="underline">Sign in again</a>}
            {retrySession && <Button
              variant="outline"
              disabled={pending || isFetching || Boolean(error)}
              onClick={() => handleRevoke(retrySession.id)}
            >Retry revocation</Button>}
          </div>}

          {error && <div role="alert" className="rounded-lg border border-destructive p-4 space-y-2">
            <p>{failureMessage(error)}</p>
            {loadReference && <p className="text-sm">Request reference: <code>{loadReference}</code></p>}
            {error.status === 401 && <a href="/login" className="underline">Sign in again</a>}
          </div>}
          <Button
            variant="outline"
            onClick={() => { if (!inFlight.current) void refetch(); }}
            disabled={pending || isFetching}
          >{isFetching ? 'Refreshing sessions…' : error ? 'Retry loading sessions' : 'Refresh sessions'}</Button>

          {isLoading && <p role="status">Loading your active sign-ins…</p>}
          {!isLoading && !error && sessions.length === 0 && <p className="text-center text-muted-foreground py-8">No active sessions found.</p>}
          {!isLoading && !error && sessions.map(session => (
            <div
              key={session.id}
              className={`flex items-center gap-4 p-4 border rounded-lg ${session.isCurrent ? 'border-primary bg-primary/5' : ''}`}
              data-testid={`session-item-${session.id}`}
            >
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                <Monitor aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate">{session.kind === 'oidc' ? 'Provider sign-in' : 'Account sign-in'}</span>
                  {session.isCurrent && <Badge variant="outline" className="text-xs">Current</Badge>}
                </div>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Clock aria-hidden="true" className="h-3 w-3" />
                  {formatDate(session.createdAt)}
                </p>
              </div>
              {!session.isCurrent && <Button
                variant="ghost"
                onClick={() => handleRevoke(session.id)}
                disabled={pending || isFetching}
                className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-destructive hover:text-destructive"
                aria-label={`Revoke sign-in from ${formatDate(session.createdAt)}`}
                data-testid={`revoke-session-${session.id}`}
              >
                <Trash2 aria-hidden="true" className="h-5 w-5" />
              </Button>}
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
