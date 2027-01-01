import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useOptionalPrivateHistoryClient } from "../context/PrivateHistoryContext";
import { retainAccountEntry, releaseAcknowledgedEntries } from "../lib/retainedEntry";
import { isIntentionalLeave } from "../lib/intentionalLeave";
import { prepare } from "../lib/accountDocument";
import { equalJson } from "../lib/equalJson";

const subscribeEmpty = () => () => {};
const snapshotEmpty = () => 0;

export function usePrivateHistory(kind, initialValue = null) {
  const client = useOptionalPrivateHistoryClient();
  useSyncExternalStore(client?.subscribe || subscribeEmpty, client?.snapshot || snapshotEmpty, snapshotEmpty);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const baseRevision = useRef(client?.revision(kind) || 0);
  const identity = useRef({ client, kind, epoch: 0 });
  if (identity.current.client !== client || identity.current.kind !== kind) {
    identity.current = { client, kind, epoch: identity.current.epoch + 1 };
    baseRevision.current = client?.revision(kind) || 0;
  }
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, [client, kind]);
  const save = useCallback(async (payload, expectedRevision) => {
    const epoch = identity.current.epoch;
    setSaving(true);
    setError(null);
    try {
      if (!client) throw new Error("Sign in to save private account history.");
      client.assertActive();
      const existing = client.items.find(item => item.tool_kind === kind && !item.deleted_at);
      if (Array.isArray(payload)) {
        const confirmedIds = new Set(Array.isArray(existing?.payload) ? existing.payload.map(item => item?.id) : []);
        payload = payload.map(item => item && typeof item === "object" && typeof item.id === "string"
          ? retainAccountEntry(kind, item, confirmedIds.has(item.id)) : item);
        const seen = new Set();
        payload = payload.filter(item => {
          if (!item?.id) return true;
          if (seen.has(item.id)) return false;
          seen.add(item.id); return true;
        });
      }
      if (!kind.startsWith("account:field:")) payload = prepare(payload);
      // A global exact retry may already have acknowledged this logical save.
      if (existing && equalJson(existing.payload, payload)) {
        releaseAcknowledgedEntries(kind, payload);
        baseRevision.current = existing.revision;
        return existing;
      }
      const receipt = await client.write(kind, payload, "PUT", expectedRevision ?? baseRevision.current);
      try { releaseAcknowledgedEntries(kind, payload); }
      catch { client.draftWarning(kind, "Account confirmed, but the form's retained identity could not be released. Reopen before starting another entry."); }
      client.assertActive();
      if (epoch !== identity.current.epoch) throw new Error("The open tool changed. Reopen its account document before continuing.");
      baseRevision.current = receipt.revision;
      return receipt;
    }
    catch (err) { if (mounted.current && epoch === identity.current.epoch) setError(err); throw err; }
    finally { if (mounted.current && epoch === identity.current.epoch) setSaving(false); }
  }, [client, kind]);
  const remove = useCallback(async () => {
    const epoch = identity.current.epoch;
    setError(null);
    try {
      if (!client) throw new Error("Sign in to change private account history.");
      const receipt = await client.write(kind, undefined, "DELETE", baseRevision.current);
      if (epoch !== identity.current.epoch) throw new Error("The open tool changed. Reopen its account document before continuing.");
      baseRevision.current = receipt.revision;
      return receipt;
    }
    catch (err) { if (mounted.current && epoch === identity.current.epoch) setError(err); throw err; }
  }, [client, kind]);
  return {
    value: client?.peek(kind) ?? initialValue, save, remove, error, saving,
    reload: async () => {
      if (!client) throw new Error("Sign in to reopen history.");
      const item = await client.read(kind);
      baseRevision.current = item?.revision || 0;
      return item;
    },
    pending: client?.pending.filter(([k]) => k === kind).at(-1)?.[1] || null,
  };
}

export function useUnsavedPrivateWarning(dirty) {
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const warn = event => {
      if (isIntentionalLeave()) return;
      if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; }
    };
    const link = event => {
      if (isIntentionalLeave()) return;
      const anchor = event.target.closest?.("a[href]");
      if (dirtyRef.current && anchor && !window.confirm("This page has unconfirmed changes. Leave without saving?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", link, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", link, true); };
  }, []);
}
