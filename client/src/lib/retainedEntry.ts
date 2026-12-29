import { workingPrivateHistoryRuntime } from "./privateHistoryClient";
import { accountKind } from "./accountDocument";
import { readOwnerDraft, writeOwnerDraft } from "./ownerDraft";

const identityFields = new Set(["id", "timestamp", "createdAt", "updatedAt", "savedAt", "completedAt", "startedAt", "lastAccessedAt", "__accountHistoryRevision", "color"]);
function content(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(content);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => !identityFields.has(key)).map(([key, item]) => [key, content(item)]));
  return value;
}
function slot(key: string) { return `entry-attempt:${key}`; }
type Retained = { signature: string; entry: unknown };

// The form attempt survives a lost response and global retry. Only the original
// form's acknowledged call releases it, so its next explicit retry reuses IDs.
export function retainAccountEntry<T>(key: string, entry: T, existingOnly = false): T {
  const client = workingPrivateHistoryRuntime();
  client.assertActive();
  const signature = JSON.stringify(content(entry));
  const held = (readOwnerDraft(window.localStorage, client.owner, slot(key), true)?.value || []) as Retained[];
  const previous = held.find(item => item.signature === signature);
  if (previous) return Object.assign(entry as object, structuredClone(previous.entry)) as T;
  if (existingOnly && !held.some(item => (item.entry as {id?: string}).id === (entry as {id?: string}).id)) return entry;
  if (entry && typeof entry === "object") {
    const record = entry as Record<string, unknown>;
    const sameId = held.find(item => (item.entry as {id?: string}).id === record.id)?.entry as Record<string, unknown> | undefined;
    if (record.__accountHistoryRevision === undefined)
      record.__accountHistoryRevision = sameId?.__accountHistoryRevision ?? client.revision(key.includes(":") ? key : accountKind(key));
  }
  writeOwnerDraft(window.localStorage, client.owner, slot(key), [...held, { signature, entry }], 0);
  return entry;
}

export function releaseAcknowledgedEntries(key: string, value: unknown) {
  const client = workingPrivateHistoryRuntime();
  const held = (readOwnerDraft(window.localStorage, client.owner, slot(key), true)?.value || []) as Retained[];
  if (!held.length) return;
  const confirmedIds = new Set<string>();
  function collect(item: unknown) {
    if (Array.isArray(item)) item.forEach(collect);
    else if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      if (typeof record.id === "string") confirmedIds.add(record.id);
      Object.values(record).forEach(collect);
    }
  }
  collect(value);
  const remaining = held.filter(item => !confirmedIds.has((item.entry as {id?: string}).id || ""));
  writeOwnerDraft(window.localStorage, client.owner, slot(key), remaining, 0);
}
