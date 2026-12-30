import { useState, useSyncExternalStore } from "react";
import { useOptionalPrivateHistoryClient } from "../../context/PrivateHistoryContext";
import { accountKind, readAccountDocument, writeAccountDocument } from "../../lib/accountDocument";
import { toolHistoryResources } from "../../lib/toolHistoryResources";
import { WISDOM_TRADITIONS } from "../../lib/atlas/philosophicalAtlas";
import { COGNITIVE_BIASES } from "../../lib/metacognition/metacognitionStudio";
const idle = () => 0;
const subscribeIdle = () => () => {};

export default function ToolDraftStatus({ scope }) {
  const client = useOptionalPrivateHistoryClient();
  useSyncExternalStore(client?.subscribe || subscribeIdle, client?.snapshot || idle, idle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resource = toolHistoryResources[scope];
  const records = client?.ready && resource ? readAccountDocument(resource.key, []) : [];
  function replace(field, value) {
    const action = client.draftActions.find(([key]) => key === `${scope}/${field}`)?.[1];
    action?.replace?.(value);
  }
  function open(entry) {
    if (!window.confirm("Replace this tool's open entry with the full confirmed account entry? Copy any needed working text first.")) return;
    if (resource.field) replace(resource.field, entry);
    if (resource.list) replace(resource.list, records);
    if (scope === "DialecticalInquiry") {
      replace("editingId", entry.id);
      replace("editingRevision", entry.__accountHistoryRevision);
      replace("currentPhase", "thesis");
      replace("topic", entry.topic);
      replace("responses", {thesis: entry.thesis, antithesis: entry.antithesis, synthesis: entry.synthesis, integration: entry.integration});
      replace("isComplete", false);
    }
    if (scope === "PhilosophicalAtlas") {
      replace("selectedTradition", WISDOM_TRADITIONS.find(item => item.id === entry.traditionId) || null);
      replace("currentQuestionIndex", 0);
      replace("currentResponse", entry.reflections?.find(item => item.questionIndex === 0)?.response || "");
    }
    if (scope === "MetaCognitionStudio") {
      replace("editingId", entry.id);
      replace("editingRevision", entry.__accountHistoryRevision);
      replace("mode", entry.type);
      replace("topic", entry.topic);
      if (entry.type === "bias-check") {
        replace("selectedBiases", COGNITIVE_BIASES.filter(item => item.id in entry.responses));
        replace("biasResponses", entry.responses);
      } else if (entry.type === "assumption-audit") {
        replace("assumptionStatement", entry.topic);
        replace("assumptionEvidence", entry.responses.evidence || "");
        replace("assumptionCounter", entry.responses.counterEvidence || "");
        replace("assumptionConfidence", Number(entry.responses.confidence ?? 50));
      } else { replace("abstractionResponses", entry.responses); replace("currentAbstractionLevel", 0); }
    }
  }
  async function remove(entry) {
    if (busy || !window.confirm("Delete this full account entry? Any unsaved working fields remain available for copying.")) return;
    setBusy(true); setError("");
    try {
      const remaining = records.filter(item => item.id !== entry.id);
      await writeAccountDocument(resource.key, remaining);
      if (resource.list) replace(resource.list, remaining);
      // Clear selection only after acknowledgement, never erase ancillary text.
      const selected = client.draftActions.find(([key]) => key === `${scope}/${resource.field}`)?.[1].current?.();
      if (resource.field && selected?.id === entry.id) replace(resource.field, null);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function run(reopen) {
    if (!client || busy) return;
    if (reopen && !window.confirm("Replace this tool's working fields with their full account versions? Copy any needed text first.")) return;
    setBusy(true); setError("");
    try {
      for (const [key, action] of client.draftActions) if (key.startsWith(`${scope}/`)) {
        await (reopen ? action.reopen() : action.confirm());
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (!client) {
    return <aside className="my-3 rounded-lg border border-amber-300/50 p-3 text-sm" aria-label="Private working fields">
      <p>Practice is available this visit. <a className="underline" href="/login">Sign in</a> to save it to your account.</p>
    </aside>;
  }
  return <aside className="my-3 rounded-lg border border-amber-300/50 p-3 text-sm" aria-label="Private working fields">
    <p>Working fields belong only to this account. Pending drafts are not completed history.</p>
    {error && <p role="alert">{error}</p>}
    <div className="mt-2 flex flex-wrap gap-4">
      <button type="button" className="underline" disabled={busy} onClick={() => run(false)}>Confirm working fields</button>
      <button type="button" className="underline" disabled={busy} onClick={() => run(true)}>Reopen full working fields</button>
      <a className="underline" href="/account/private-history">Review account history and pending versions</a>
    </div>
    {resource && <details className="mt-3">
      <summary className="cursor-pointer">Full confirmed account entries ({records.length})</summary>
      {!client?.ready && <p>Account history is unavailable. This is not an empty-history result.</p>}
      {client?.ready && !records.length && <p>No confirmed entries in this account yet. Working fields and pending versions remain separate.</p>}
      {records.map(entry => <details key={entry.id} className="my-2 rounded border p-2">
        <summary className="cursor-pointer">{entry.topic || entry.question || entry.focus || entry.intent || entry.theme || entry.name || entry.identity || entry.id}</summary>
        <pre className="my-2 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(entry, null, 2)}</pre>
        {resource.field || resource.fields ? <button type="button" className="mr-4 underline" onClick={() => open(entry)}>Reopen full entry in this tool</button> : null}
        <button type="button" className="underline" disabled={busy} onClick={() => remove(entry)}>Delete full entry</button>
      </details>)}
      <p className="mt-2">Another tab's updates appear here after account refresh. Open working text is never overwritten automatically; stale saves require explicit review.</p>
    </details>}
  </aside>;
}
