import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "./AuthContext";
import AccountMemoryBridge from "../components/AccountMemoryBridge";
import { readSessionItem, sessionGeneration } from "../lib/browserSession";
import { getRequestHeaders } from "../lib/queryClient";
import { privateHistoryRequest } from "../lib/privateHistoryRequest";
import { createPrivateHistoryClient, PrivateHistoryError, setPrivateHistoryRuntime } from "../lib/privateHistoryClient";
import { historyKindLabel, visibleDraftWarnings, visiblePendingSaves } from "../lib/privateHistoryLabels";
import { isIntentionalLeave } from "../lib/intentionalLeave";

function bearerOwner(headers) {
  const raw = headers?.Authorization || headers?.authorization || "";
  if (!raw.startsWith("Bearer ")) return null;
  try {
    const payload = raw.slice(7).split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json?.id === "string" ? json.id : null;
  } catch {
    return null;
  }
}

const Context = createContext(null);

export function PrivateHistoryProvider({ children }) {
  const { user, isLoading } = useAuth();
  const [epoch, setEpoch] = useState(0);
  const [failure, setFailure] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const generation = sessionGeneration();
  const client = useMemo(() => {
    if (!(user?.id && !isLoading)) return null;
    const startedWithBearer = Boolean(readSessionItem("mmhb_token"));
    return createPrivateHistoryClient({
    owner: user.id,
    generation,
    currentGeneration: sessionGeneration,
    storage: {
      getItem: key => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
      removeItem: key => window.localStorage.removeItem(key),
      listKeys: prefix => {
        const keys = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key?.startsWith(prefix)) keys.push(key);
        }
        return keys;
      },
    },
    async request(method, url, body) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      const headers = getRequestHeaders(url, method);
      const tokenOwner = bearerOwner(headers);
      // Replit OIDC sessions are cookie-only and never store mmhb_token.
      // A bearer session that loses its token must not fall through to cookies.
      if (generation !== sessionGeneration()
          || (startedWithBearer && !headers.Authorization)
          || (tokenOwner && tokenOwner !== user.id)) {
        clearTimeout(timer);
        throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
      }
      const confirmCookieOwner = async () => {
        let response;
        try {
          response = await fetch("/api/auth/user", { credentials: "include", cache: "no-store", signal: controller.signal });
        } catch {
          throw new PrivateHistoryError("Account history could not confirm the signed-in owner. Keep your text and retry.", "ACCOUNT_UNAVAILABLE");
        }
        if (response.status === 401 || response.status === 403) {
          throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
        }
        if (!response.ok) {
          throw new PrivateHistoryError("Account history could not confirm the signed-in owner. Keep your text and retry.", "ACCOUNT_UNAVAILABLE");
        }
        const data = await response.json().catch(() => null);
        if (data?.id !== user.id) {
          throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
        }
      };
      // Another tab can replace the OIDC cookie without a storage event.
      // Recheck immediately before each cookie-only fetch, including after CSRF.
      if (!headers.Authorization) {
        try { await confirmCookieOwner(); }
        catch (err) {
          clearTimeout(timer);
          throw err;
        }
      }
      try {
        return await privateHistoryRequest(method, url, body, {
          signal: controller.signal,
          headers,
          fetcher: async (input, init) => {
            if (!headers.Authorization) await confirmCookieOwner();
            return fetch(input, init);
          },
          assertActive: () => {
            if (generation !== sessionGeneration()) throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
            const liveHeaders = getRequestHeaders(url, method);
            const liveOwner = bearerOwner(liveHeaders);
            if (startedWithBearer && !liveHeaders.Authorization) throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
            if (liveOwner && liveOwner !== user.id) throw new PrivateHistoryError("Session changed; reopen your own account history.", "SESSION_CHANGED");
          },
        });
      } finally { clearTimeout(timer); }
    },
    notify(message) {
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("private-history:changed:v1");
        channel.postMessage(message);
        channel.close();
      }
    },
    });
  }, [user?.id, isLoading, generation, epoch]);

  useEffect(() => {
    setLoaded(false);
    setFailure(null);
    setPrivateHistoryRuntime(null);
    if (!client) return;
    // Verified-owner pending drafts remain possible while rollout returns 503.
    // The runtime's read accessor still requires confirmed hydration.
    setPrivateHistoryRuntime(client);
    let alive = true;
    client.initialize().then(() => {
      if (alive) { setPrivateHistoryRuntime(client); setLoaded(true); }
    }).catch(err => { if (alive) setFailure(err.message); });
    const revalidate = () => {
      if (generation !== sessionGeneration()) {
        setPrivateHistoryRuntime(null);
        client.dispose();
        setEpoch(n => n + 1);
        return;
      }
      client.refresh().then(() => { if (alive) { setLoaded(true); setFailure(null); } }).catch(err => { if (alive) setFailure(err.message); });
    };
    const storage = event => {
      if (["mmhb_token", "mmhb_user", null].includes(event.key)) {
        // The AuthContext listener owns validation/generation advancement.
        // Run after it; same-owner token rotation must not destroy an editor.
        queueMicrotask(() => {
          if (!alive) return;
          if (generation !== sessionGeneration() || !event.newValue) {
            setPrivateHistoryRuntime(null);
            client.dispose();
            setLoaded(false);
            setEpoch(n => n + 1);
          } else revalidate();
        });
      } else if (event.key?.startsWith(`private-history:pending:v1:${client.owner}:`)) revalidate();
    };
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("private-history:changed:v1") : null;
    if (channel) channel.onmessage = event => { if (event.data?.owner === client.owner) revalidate(); };
    window.addEventListener("storage", storage);
    window.addEventListener("focus", revalidate);
    return () => {
      alive = false;
      client.dispose();
      setPrivateHistoryRuntime(null);
      channel?.close();
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", revalidate);
    };
  }, [client, generation]);

  if (client && !loaded && !failure) return (
    <div className="container mx-auto p-6" role={failure ? "alert" : "status"}>
      <p>{failure || "Loading your account history…"}</p>
      {failure && <button className="mt-3 underline" onClick={() => setEpoch(n => n + 1)}>Retry account history</button>}
    </div>
  );
  return <Context.Provider value={client}>
    <AccountMemoryBridge client={client} />
    {failure && <aside className="border border-amber-300 bg-amber-50 text-amber-950 p-4" role="alert">
      <p>Account history is unavailable. Practice controls remain usable, but saves are not confirmed. Keep your editable text here.</p>
      <button className="mt-2 underline" onClick={() => setEpoch(n => n + 1)}>Retry account history</button>
    </aside>}
    {client && <PrivateHistoryStatus client={client} />}<div key={client ? `${client.owner}:${generation}` : "guest"}>{children}</div>
  </Context.Provider>;
}

function PrivateHistoryStatus({ client }) {
  useSyncExternalStore(client.subscribe, client.snapshot, client.snapshot);
  const [error, setError] = useState("");
  const pending = visiblePendingSaves(client.pending);
  const draftWarnings = visibleDraftWarnings(client.draftWarnings);
  useEffect(() => {
    const warn = event => {
      if (isIntentionalLeave()) return;
      if (visiblePendingSaves(client.pending).length) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [client]);
  if (!pending.length && !client.error && !draftWarnings.length) return null;
  if (!pending.length && !draftWarnings.length && client.error) {
    // Operational background writes must not surface as a user-content save warning.
    const onlyBackground = client.pending.length > 0 && visiblePendingSaves(client.pending).length === 0;
    if (onlyBackground) return null;
    if (client.error?.code === "EDUCATIONAL_ACK_REQUIRED" && visiblePendingSaves(client.pending).length === 0) return null;
  }
  return <aside className="border border-amber-300 bg-amber-50 text-amber-950 p-4" aria-label="Unconfirmed private work">
    <p role="alert">{error || client.error?.message || "A save is not confirmed. Keep your writing and retry."}</p>
    {draftWarnings.map(([kind, message]) => <p key={kind}>{historyKindLabel(kind)}: {message}</p>)}
    {pending.map(([kind, op]) => <div key={op.body.operationId} className="mt-2 flex gap-3 flex-wrap">
      <span>{historyKindLabel(kind)}{op.conflict ? " — conflict: review the latest version" : " — not confirmed yet"}</span>
      {!op.conflict && <button className="underline" onClick={() => client.retry(kind, op.body.operationId).catch(err => setError(err.message))}>Retry exact save</button>}
      <a className="underline" href="/account/private-history">Review full content</a>
    </div>)}
  </aside>;
}

export function usePrivateHistoryClient() {
  const client = useContext(Context);
  if (!client) throw new PrivateHistoryError("Sign in to save private account history.", "SIGNED_OUT");
  return client;
}

export function useOptionalPrivateHistoryClient() { return useContext(Context); }
