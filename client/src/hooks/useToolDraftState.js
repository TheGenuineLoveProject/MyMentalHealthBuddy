import { useCallback, useEffect, useMemo, useRef } from "react";
import { useAccountDraft } from "./useAccountDraft";
import { useOptionalPrivateHistoryClient } from "../context/PrivateHistoryContext";

// Each editable field is recovered on normal tool mount, with its stable key.
export function useToolDraftState(key, initial) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    const raw = typeof initial === "function" ? initial() : initial;
    initialRef.current = {raw, type: raw instanceof Set ? "set" : raw instanceof Map ? "map" : "json"};
  }
  const {raw, type} = initialRef.current;
  const [stored, setStored, draft] = useAccountDraft(`field:${key}`, type === "set" || type === "map" ? Array.from(raw) : raw);
  const value = useMemo(() => type === "set" ? new Set(stored) : type === "map" ? new Map(stored) : stored, [type, stored]);
  const current = useRef(value);
  current.current = value;
  const setterRef = useRef(null);
  const setStoredRef = useRef(setStored);
  setStoredRef.current = setStored;
  const setValue = useCallback(next => {
    const result = typeof next === "function" ? next(current.current) : next;
    current.current = result;
    setStoredRef.current(type === "set" || type === "map" ? Array.from(result) : result);
  }, [type]);
  setterRef.current = setValue;
  const client = useOptionalPrivateHistoryClient();
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => client?.registerDraft(key, {
    confirm: () => draftRef.current.confirm(),
    reopen: () => draftRef.current.reopen(true),
    replace: value => setterRef.current(value),
    current: () => current.current,
  }), [client, key]);
  return [value, setValue];
}
