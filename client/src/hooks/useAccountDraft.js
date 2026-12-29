import { useEffect, useRef, useState } from "react";
import { useOptionalPrivateHistoryClient } from "../context/PrivateHistoryContext";
import { accountKind, prepare, acknowledgeAccountEntry } from "../lib/accountDocument";
import { usePrivateHistory, useUnsavedPrivateWarning } from "./usePrivateHistory";
import { readOwnerDraft, writeOwnerDraft } from "../lib/ownerDraft";
import { equalJson } from "../lib/equalJson";

// Whole-resource working draft, never a shared browser-storage fallback.
export function useAccountDraft(key, initial) {
  const initialRef = useRef(null);
  const initialKey = useRef(key);
  if (initialKey.current !== key) { initialKey.current = key; initialRef.current = null; }
  if (initialRef.current === null) initialRef.current = typeof initial === "function" ? initial() : initial;
  const account = usePrivateHistory(accountKind(key), initialRef.current);
  const client = useOptionalPrivateHistoryClient();
  const kind = accountKind(key);
  const baseline = useRef(client?.revision(kind) || 0);
  const [value, setState] = useState(() => {
    if (client) {
      try {
        const draft = readOwnerDraft(window.localStorage, client.owner, kind);
        // A changed server revision requires explicit review, never a silent rebase.
        if (draft) { baseline.current = draft.revision; return draft.value; }
      } catch (err) { queueMicrotask(() => client.draftWarning(kind, err.message)); }
    }
    return account.pending?.body.payload ?? account.value;
  });
  const [error, setError] = useState("");
  const valueRef = useRef(value);
  const setValue = update => {
    const next = typeof update === "function" ? update(valueRef.current) : update;
    if (JSON.stringify(next) === JSON.stringify(valueRef.current)) return;
    valueRef.current = next;
    setState(next);
    if (!client) { setError("This visit only. Sign in to retain a private draft."); return; }
    try {
      client.assertActive();
      writeOwnerDraft(window.localStorage, client.owner, kind, next, baseline.current);
      client.draftWarning(kind, "Working text is retained for this account on this device; account confirmation is pending.");
    } catch (err) {
      setError(err.message || "Working text could not be retained. Keep this page open and copy it.");
      client.draftWarning(kind, "Working text could not be retained. Keep this page open and copy it.");
    }
  };
  const saveRef = useRef(account.save);
  const draftIdentity = useRef({client, kind});
  useEffect(() => {
    if (draftIdentity.current.client === client && draftIdentity.current.kind === kind) return;
    draftIdentity.current = {client, kind};
    baseline.current = client?.revision(kind) || 0;
    let next = account.pending?.body.payload ?? account.value;
    try {
      const owned = client && readOwnerDraft(window.localStorage, client.owner, kind);
      if (owned) { next = owned.value; baseline.current = owned.revision; }
    } catch (err) { setError(err.message); client?.draftWarning(kind, err.message); }
    valueRef.current = next;
    setState(next);
  }, [client, kind]);
  saveRef.current = account.save;
  const inFlight = useRef(null);
  const saveDraft = async next => {
    if (inFlight.current) await inFlight.current;
    const write = saveRef.current(next, baseline.current);
    inFlight.current = write;
    let receipt;
    try { receipt = await write; }
    finally { if (inFlight.current === write) inFlight.current = null; }
    baseline.current = receipt.revision;
    if (!key.startsWith("field:") && next && typeof next === "object") {
      if (Array.isArray(next)) next.forEach(item => { if (item && typeof item === "object") acknowledgeAccountEntry(item, receipt); });
      else acknowledgeAccountEntry(next, receipt);
    }
    if (client && JSON.stringify(next) === JSON.stringify(valueRef.current)) {
      try { writeOwnerDraft(window.localStorage, client.owner, kind, next, receipt.revision); }
      catch { client.draftWarning(kind, "Account confirmed, but this device's working draft receipt could not be updated. Reopen before editing."); }
    }
    return receipt;
  };
  const alive = useRef(true);
  const documentValue = data => key.startsWith("field:") ? data : prepare(data);
  const sameContent = (left, right) => {
    const expected = documentValue(left);
    const observed = documentValue(right);
    // JSONB receipts may reorder object keys. Strings, array order, and value
    // types still have to match; an unset initial field is not a new edit.
    return Object.is(expected, observed) || equalJson(expected, observed);
  };
  // Serialization remains the edit trigger, not the confirmation test.
  const serialized = JSON.stringify(documentValue(value));
  const exists = Boolean(client?.ready && client.peek(accountKind(key)) !== null);
  const confirmed = exists && !account.pending && sameContent(value, account.value);
  const changed = !sameContent(value, initialRef.current);
  useUnsavedPrivateWarning(!confirmed && (changed || Boolean(account.pending)));
  const confirm = async () => {
    try { await saveDraft(valueRef.current); if (alive.current) setError(""); client?.draftWarning(kind, null); }
    catch (err) { if (alive.current) setError(err.message); throw err; }
  };
  useEffect(() => {
    if (!client) return;
    alive.current = true;
    return () => { alive.current = false; };
  }, [client]);
  useEffect(() => {
    if (sameContent(value, account.value) && !account.pending) return;
    // A recovered working draft is not a new edit. If another tool or tab has
    // changed its account version, do not enqueue its old bytes on mount.
    // Keep the working version intact and require explicit review/reopening.
    if (client?.ready && baseline.current !== client.revision(kind)) {
      const message = "This working draft predates the account version. Review or reopen the latest account version before confirming it.";
      setError(message);
      client.draftWarning(kind, message);
      return;
    }
    const timer = setTimeout(() => {
      saveDraft(value).then(() => { if (alive.current) setError(""); client?.draftWarning(kind, null); })
        .catch(err => { if (alive.current) setError(err.message); });
    }, 700);
    return () => clearTimeout(timer);
    // Account receipt/refetch cannot overwrite in-progress working edits or
    // restart auto-save. Only the complete user-edited snapshot is a trigger.
  }, [serialized]);
  const reopen = async (skipConfirm = false) => {
    if (!skipConfirm && !confirmed && !window.confirm("Copy any needed working text first. Replace this draft with the latest full account version?")) return;
    try {
      const item = await account.reload();
      baseline.current = item?.revision || 0;
      if (alive.current) { setValue(item?.payload ?? initialRef.current); setError(""); client?.draftWarning(kind, null); }
    } catch (err) { if (alive.current) setError(err.message); throw err; }
  };
  return [value, setValue, { confirmed, error: error || account.error?.message, saving: account.saving, confirm, reopen }];
}
