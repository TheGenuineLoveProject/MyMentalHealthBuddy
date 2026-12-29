import type { AccountDraftState } from "../../hooks/useAccountDraft";

export default function AccountDraftStatus({ draft }: { draft: AccountDraftState }) {
  return <aside className="rounded-lg border p-3 space-y-2 text-sm" aria-live="polite">
    <p>{draft.confirmed ? "This full document matches your confirmed account history." :
      "Working draft — additions, edits and removals below are not saved account history until confirmation. Full pending versions can be reviewed in account history."}</p>
    {draft.error && <p role="alert">{draft.error}</p>}
    <div className="flex gap-3 flex-wrap">
      <button className="underline" disabled={draft.saving} onClick={() => { void draft.confirm(); }}>
        {draft.saving ? "Waiting for account confirmation…" : "Confirm full account draft"}
      </button>
      <button className="underline" disabled={draft.saving} onClick={() => { void draft.reopen(); }}>Reopen latest full account document</button>
      <a className="underline" href="/account/private-history">Review all pending versions</a>
    </div>
  </aside>;
}
