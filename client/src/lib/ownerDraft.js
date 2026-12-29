// New, explicitly owner-bound working bytes only. Never inspect legacy keys.
let writerId;
function writer() {
  if (typeof window === "undefined") return "test";
  if (writerId) return writerId;
  const key = "private-history:editor-writer:v2";
  // Duplicated tabs clone sessionStorage. A fresh document navigation gets a
  // new writer; only reload/back-forward restores this tab's existing writer.
  const navigation = window.performance?.getEntriesByType?.("navigation")?.[0]?.type;
  let id = ["reload", "back_forward"].includes(navigation) ? window.sessionStorage.getItem(key) : null;
  if (!id) { id = crypto.randomUUID(); window.sessionStorage.setItem(key, id); }
  writerId = id;
  return writerId;
}
export function draftKey(owner, kind) {
  return `private-history:editor:v2:${owner}:${encodeURIComponent(kind)}:${writer()}`;
}
function decode(raw, owner, kind) {
  const envelope = JSON.parse(raw);
  if (envelope.owner !== owner || envelope.kind !== kind ||
      !Number.isSafeInteger(envelope.revision) || !Object.hasOwn(envelope, "value")) {
    throw new Error("The account-bound working draft could not be read. Its original bytes were preserved.");
  }
  return envelope;
}
export function readOwnerDraft(storage, owner, kind, ownOnly = false) {
  const raw = storage.getItem(draftKey(owner, kind));
  if (raw !== null) return decode(raw, owner, kind);
  if (ownOnly) return null;
  // Only prior explicitly owner-bound editor envelopes are recoverable.
  // No unowned practice key is enumerated, imported, overwritten or removed.
  const prior = storage.getItem(`private-history:editor:v1:${owner}:${encodeURIComponent(kind)}`);
  if (prior !== null) return decode(prior, owner, kind);
  const versions = listOwnerDrafts(storage, owner).filter(item => item.kind === kind);
  if (versions.length > 1) throw new Error("Multiple account working versions exist. Choose the full version in account history before reopening this tool.");
  return versions[0] || null;
}
export function listOwnerDrafts(storage, owner) {
  const prefix = `private-history:editor:v2:${owner}:`;
  const versions = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const raw = storage.getItem(key);
    if (raw === null) continue;
    try {
      const parsed = JSON.parse(raw);
      const envelope = decode(raw, owner, parsed.kind);
      if (!key.startsWith(`${prefix}${encodeURIComponent(envelope.kind)}:`)) continue;
      versions.push({...envelope, key});
    } catch { versions.push({key, kind: "Unreadable owned working version", unreadable: true, raw}); }
  }
  return versions;
}
export function writeOwnerDraft(storage, owner, kind, value, revision) {
  storage.setItem(draftKey(owner, kind), JSON.stringify({ owner, kind, value, revision }));
}
