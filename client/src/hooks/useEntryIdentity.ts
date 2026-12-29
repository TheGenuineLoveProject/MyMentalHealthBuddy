import { useToolDraftState } from "./useToolDraftState";
import { useEffect } from "react";
import { useOptionalPrivateHistoryClient } from "../context/PrivateHistoryContext";
import { accountKind } from "../lib/accountDocument";
import { readOwnerDraft, writeOwnerDraft } from "../lib/ownerDraft";

export function useEntryIdentity(scope: string) {
  const fresh = () => ({ id: crypto.randomUUID(), createdAt: new Date().toISOString() });
  const [entry, setEntry] = useToolDraftState(`${scope}/logicalEntryIdentity`, fresh);
  const client = useOptionalPrivateHistoryClient();
  useEffect(() => {
    if (!client) return;
    const kind = accountKind(`field:${scope}/logicalEntryIdentity`);
    try {
      client.assertActive();
      if (!readOwnerDraft(window.localStorage, client.owner, kind, true))
        writeOwnerDraft(window.localStorage, client.owner, kind, entry, client.revision(kind));
    } catch { client.draftWarning(kind, "This entry's retry identity could not be retained. Keep this tool open and copy its full text before leaving."); }
  }, [client, scope]);
  const isCurrent = (snapshot: Record<string, unknown>) => !!client && Object.entries(snapshot).every(([field, expected]) => {
    const action = client.draftActions.find(([key]) => key === `${scope}/${field}`)?.[1];
    return JSON.stringify(action?.current?.()) === JSON.stringify(expected);
  });
  return { ...entry, isCurrent, renew: () => setEntry(fresh()) };
}
