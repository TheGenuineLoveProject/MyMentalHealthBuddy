import { useEffect, useRef, useState } from "react";
import { usePrivateHistoryClient } from "../../context/PrivateHistoryContext";
import { useUnsavedPrivateWarning } from "../../hooks/usePrivateHistory";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";

const fields = {
  gratitude: ["prompt", "response"],
  daily: ["text"],
  "grief-letter": ["text", "tags"],
  "weekly-reflection": ["text", "tags"],
  "meaning-map": ["text", "tags", "state_snapshot"],
  "challenge-progress": ["text"],
  boundaries: ["situation", "boundary_type", "script", "soft_version", "practice_notes"],
};

export default function OwnedHistoryPanel() {
  const client = usePrivateHistoryClient();
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [changes, setChanges] = useState({});
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  useUnsavedPrivateWarning(dirty);
  const action = async fn => {
    if (!alive.current) return;
    setBusy(true); setError("");
    try { await fn(); }
    catch (err) {
      if (alive.current && err.code !== "SESSION_CHANGED") setError(err.code === "REVISION_CONFLICT" ?
        "This account record changed in another tab. Your text is retained. Copy it, reopen the latest full version, and review before saving again." : err.message);
    } finally { if (alive.current) setBusy(false); }
  };
  const refresh = async () => {
    const records = [];
    for (const kind of Object.keys(fields)) {
      let offset = 0;
      do {
        const res = await client.ownedRequest("GET", kind, null, undefined, offset);
        records.push(...res.items.map(item => ({ ...item, kind })));
        if (res.nextOffset !== null && (!Number.isSafeInteger(res.nextOffset) || res.nextOffset <= offset)) throw new Error("Invalid account history pagination.");
        offset = res.nextOffset;
      } while (offset !== null);
    }
    client.assertActive();
    if (!alive.current) return;
    setRows(records);
    const current = selectedRef.current;
    if (current && !records.some(item => item.id === current.id && item.kind === current.kind)) {
      setSelected(null); setChanges({}); setDirty(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    void action(refresh);
    const revalidate = () => { void action(refresh); };
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("private-history:changed:v1") : null;
    if (channel) channel.onmessage = event => { if (event.data?.owner === client.owner) revalidate(); };
    window.addEventListener("focus", revalidate);
    return () => { alive.current = false; channel?.close(); window.removeEventListener("focus", revalidate); };
  }, [client]);
  const open = (kind, id) => action(async () => {
    if (dirty && !confirm("Discard unsaved edits and reopen the current account version?")) return;
    const res = await client.ownedRequest("GET", kind, id);
    client.assertActive();
    if (!alive.current) return;
    setSelected({ ...res.item, kind });
    setChanges(Object.fromEntries(fields[kind].map(key => [key, res.item[key] ?? ""])));
    setDirty(false);
  });
  const present = selected && rows.some(item => item.id === selected.id && item.kind === selected.kind);
  return <section className="space-y-4 border-t pt-6">
    <h2 className="text-xl font-semibold">Existing account records</h2>
    <p className="text-sm text-muted-foreground">Includes earlier account-owned gratitude, reflections, letters, maps, challenge progress and boundary scripts. Shared device data is never included.</p>
    {error && <p role="alert">{error}</p>}
    <Button disabled={busy} variant="outline" onClick={() => action(refresh)}>{busy ? "Loading account records…" : "Refresh existing records"}</Button>
    {!busy && !error && !rows.length && <p>No existing account records were returned.</p>}
    <ul className="space-y-2">{rows.map(item => <li key={`${item.kind}:${item.id}`}>
      <button className="underline text-left" onClick={() => open(item.kind, item.id)}>
        {item.kind} · {item.created_at ? new Date(item.created_at).toLocaleString() : item.id}
      </button>
    </li>)}</ul>
    {present && <div className="space-y-3 border rounded-lg p-4">
      <h3 className="font-semibold">{selected.kind} · {selected.id}</h3>
      {fields[selected.kind].map(field => <label className="block space-y-1" key={field}>
        <span>{field.replaceAll("_", " ")}</span>
        <Textarea rows={field === "text" || field === "response" ? 12 : 3} value={changes[field] || ""}
          onChange={event => { setChanges(previous => ({ ...previous, [field]: event.target.value })); setDirty(true); }} />
      </label>)}
      <div className="flex gap-3 flex-wrap">
        <Button disabled={busy || !dirty} onClick={() => action(async () => {
          const res = await client.ownedRequest("PATCH", selected.kind, selected.id, { expectedVersion: selected.version, changes });
          if (!alive.current) return;
          setSelected({ ...res.item, kind: selected.kind }); setDirty(false);
          await refresh();
        })}>Confirm account edit</Button>
        <Button disabled={busy} variant="outline" onClick={() => open(selected.kind, selected.id)}>Reopen latest full version</Button>
        <Button disabled={busy} variant="destructive" onClick={() => {
          if (confirm("Delete this account-owned record?")) void action(async () => {
            await client.ownedRequest("DELETE", selected.kind, selected.id, { expectedVersion: selected.version });
            if (!alive.current) return;
            setSelected(null); setChanges({}); setDirty(false); await refresh();
          });
        }}>Delete account record</Button>
      </div>
    </div>}
  </section>;
}
