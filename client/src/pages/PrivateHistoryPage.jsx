import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePrivateHistoryClient } from "../context/PrivateHistoryContext";
import { useUnsavedPrivateWarning } from "../hooks/usePrivateHistory";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import OwnedHistoryPanel from "../components/history/OwnedHistoryPanel";
import { listOwnerDrafts, writeOwnerDraft } from "../lib/ownerDraft";
import { useToolDraftState } from "../hooks/useToolDraftState";

export default function PrivateHistoryPage() {
  const client = usePrivateHistoryClient();
  useSyncExternalStore(client.subscribe, client.snapshot, client.snapshot);
  const [selected, setSelected] = useToolDraftState("PrivateHistoryPage/selected", null);
  const [text, setText] = useToolDraftState("PrivateHistoryPage/text", "");
  const [dirty, setDirty] = useToolDraftState("PrivateHistoryPage/dirty", false);
  const [draftNotice, setDraftNotice] = useState("");
  let editorVersions = [], versionError = "";
  try { editorVersions = listOwnerDrafts(window.localStorage, client.owner).filter(item => !item.kind.startsWith("entry-attempt:")); }
  catch { versionError = "Owned working versions could not be read. Their original bytes were left intact."; }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, [client]);
  const selectedItem = selected && client.items.find(item => item.id === selected.id && !item.deleted_at);
  useEffect(() => {
    if (selected && !selectedItem) setError("This entry is no longer confirmed in the account. Your open working text is retained; review before saving.");
  }, [selected, selectedItem]);
  useUnsavedPrivateWarning(dirty);
  const action = async fn => {
    setBusy(true); setError("");
    try { await fn(); client.assertActive(); }
    catch (err) { if (mounted.current && err.code !== "SESSION_CHANGED") setError(err.message); }
    finally { if (mounted.current) setBusy(false); }
  };
  const open = kind => action(async () => {
    if (dirty && !confirm("Discard the unconfirmed editor changes?")) return;
    const item = await client.read(kind);
    if (!mounted.current) return;
    if (!item || item.deleted_at) { setSelected(null); setText(""); return; }
    setSelected({ id: item.id, kind, revision: item.revision });
    setText(JSON.stringify(item.payload, null, 2)); setDirty(false);
  });
  const items = client.items.filter(item => !item.deleted_at);
  return <main className="container mx-auto max-w-4xl p-6 space-y-5">
    <h1 className="text-2xl font-semibold">Private account history</h1>
    <details className="rounded border p-4">
      <summary className="cursor-pointer">Full owner-bound working versions ({editorVersions.length})</summary>
      <p>These are working drafts, not completed history. Separate tabs retain separate versions. Selecting a version does not confirm an account save.</p>
      {(draftNotice || versionError) && <p role="status">{draftNotice || versionError}</p>}
      {editorVersions.map(version => <details key={version.key} className="my-2 border p-3">
        <summary>{version.kind}</summary>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words">{version.unreadable ? version.raw : JSON.stringify(version.value, null, 2)}</pre>
        {!version.unreadable && <button type="button" className="underline" onClick={() => {
          if (!confirm("Use this full working version on this tab? The other tab's bytes will remain unchanged.")) return;
          try {
            client.assertActive();
            writeOwnerDraft(window.localStorage, client.owner, version.kind, version.value, version.revision);
            setDraftNotice("Working version selected, not account-confirmed. Return to its original tool to reopen the full fields.");
          } catch (err) { setError(err.message); }
        }}>Use full working version on this tab</button>}
      </details>)}
    </details>
    <p className="text-muted-foreground">Full account documents and unconfirmed work. Shared legacy device data is preserved but is not shown or imported.</p>
    {error && <p role="alert">{error}</p>}
    <Button variant="outline" disabled={busy} onClick={() => action(() => client.refresh())}>Refresh account history</Button>
    <Button variant="outline" disabled={busy} onClick={() => action(async () => {
      await client.refresh();
      client.assertActive();
      const payload = {owner: client.owner, confirmedDocuments: client.items, unconfirmedOperations: client.pending, unconfirmedWorkingVersions: listOwnerDrafts(window.localStorage, client.owner)};
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"}));
      const link = document.createElement("a");
      link.href = url; link.download = "private-account-history.json"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    })}>Export full confirmed history and separate pending versions</Button>
    {client.unreadablePending.map(({ key, raw }) => <section className="border rounded-lg p-4 space-y-2" key={key}>
      <h2 className="font-semibold">Unreadable owner-bound pending draft</h2>
      <p>These bytes have not been deleted or imported. Copy any needed content before resolving this storage issue.</p>
      <pre className="whitespace-pre-wrap break-words">{raw ?? "Device storage did not permit reading this operation."}</pre>
    </section>)}
    {client.pending.map(([kind, op]) => <section className="border rounded-lg p-4 space-y-3" key={op.body.operationId}>
      <h2 className="font-semibold">{kind} — unconfirmed {op.method === "DELETE" ? "deletion" : "save"}</h2>
      <pre className="whitespace-pre-wrap break-words max-h-96 overflow-auto">{JSON.stringify(op.body.payload, null, 2)}</pre>
      {op.conflict && <p role="alert">Another version exists. Reopen and review it. Nothing will be overwritten automatically.</p>}
      {!op.conflict && <Button disabled={busy} onClick={() => action(() => client.retry(kind, op.body.operationId))}>Retry exact operation</Button>}
      <Button variant="outline" onClick={() => open(kind)}>Reopen latest account version</Button>
      <Button variant="outline" onClick={() => {
        if (confirm("Discard this pending operation? This does not delete the account version. Copy any needed text first.")) {
          action(async () => client.discardPending(kind, op.body.operationId));
        }
      }}>Discard pending operation after review</Button>
    </section>)}
    {!items.length && <section className="border rounded-lg p-6">No confirmed account documents yet. Your existing legacy device data has not been touched.</section>}
    <ul className="space-y-2">{items.map(item => <li key={item.id}><button className="underline text-left break-all" onClick={() => open(item.tool_kind)}>{item.tool_kind} · revision {item.revision}</button></li>)}</ul>
    {selected && selectedItem && <section className="space-y-4 border rounded-lg p-4">
      <h2 className="font-semibold">{selected.kind}</h2>
      <Textarea rows={18} value={text} onChange={e => { setText(e.target.value); setDirty(true); }} aria-label="Full history document JSON" />
      <p className="text-sm">JSON editor: all text and fields are retained. Invalid JSON is rejected, never truncated.</p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy || !dirty} onClick={() => action(async () => {
          const payload = JSON.parse(text);
          const receipt = await client.write(selected.kind, payload, "PUT", selected.revision);
          if (!mounted.current) return;
          setSelected({ ...selected, revision: receipt.revision });
          setDirty(false);
        })}>Save account document</Button>
        <Button variant="destructive" disabled={busy} onClick={() => {
          if (confirm("Delete this account document?")) action(async () => {
            await client.write(selected.kind, undefined, "DELETE", selected.revision);
            if (!mounted.current) return;
            setSelected(null); setText(""); setDirty(false);
          });
        }}>Delete account document</Button>
      </div>
    </section>}
    <OwnedHistoryPanel />
  </main>;
}
