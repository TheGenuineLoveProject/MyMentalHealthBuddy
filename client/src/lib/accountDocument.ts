import { privateHistoryRuntime, workingPrivateHistoryRuntime } from "./privateHistoryClient";
import { releaseAcknowledgedEntries } from "./retainedEntry";

// Explicit compatibility names for *account* documents. Never a device-storage
// adapter and never a migration: the old keys are neither read nor changed.
const kinds: Record<string, string> = {
  glp_saved_reflections: "reflections:saved",
  glp_guided_journaling: "journaling:guided",
  glp_daily_ritual: "ritual:daily",
  glp_insight_cards: "insights:cards",
  glp_wisdom_practices: "wisdom:practices",
  glp_knowledge_synthesis: "knowledge:synthesis",
  glp_beliefs: "beliefs:map",
  glp_silence_entries: "silence:entries",
  glp_state_history: "state:history",
};
export function accountKind(key: string) { return kinds[key] || `account:${key}`; }
export function acknowledgeAccountEntry(entry: object, receipt: { revision: number }) {
  Object.assign(entry, { __accountHistoryRevision: receipt.revision });
}
const versionField = "__accountHistoryRevision";
const readBaselines = new WeakMap<object, Map<string, number>>();
function baselines(client: object) {
  let versions = readBaselines.get(client);
  if (!versions) { versions = new Map(); readBaselines.set(client, versions); }
  return versions;
}
export function prepare(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prepare);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => key !== versionField).map(([key, item]) => [key, prepare(item)]));
  return value;
}
function oldestRevision(value: unknown, fallback: number): number {
  if (Array.isArray(value)) return value.reduce((revision, item) => Math.min(revision, oldestRevision(item, fallback)), fallback);
  if (value && typeof value === "object") {
    const revision = (value as Record<string, unknown>)[versionField];
    if (typeof revision === "number") return revision;
  }
  return fallback;
}
export function readAccountDocument<T>(key: string, fallback: T): T {
  let client;
  try { client = workingPrivateHistoryRuntime(); }
  catch (err) {
    if ((err as {code?: string}).code !== "SIGNED_OUT") throw err;
    // ToolDraftStatus and the provider identify guest defaults as this-visit
    // practice state. No guest default is represented as loaded private history.
    return fallback;
  }
  if (!client.ready) {
    // The provider also exposes its unavailable banner. Defaults are explicitly
    // this-visit practice state, never claimed as an empty account history.
    queueMicrotask(() => client.draftWarning(accountKind(key), "Account history is unavailable. These practice defaults are not saved history."));
    return fallback;
  }
  const value = structuredClone(client.peek(accountKind(key)) ?? fallback);
  const versions = baselines(client);
  if (!versions.has(key)) versions.set(key, client.revision(accountKind(key)));
  // Entry provenance survives field-draft serialization and object spreads.
  // It is never submitted as private content, and never silently rebased.
  if (Array.isArray(value)) value.forEach(item => {
    if (item && typeof item === "object" && typeof item.id === "string")
      item[versionField] = client.revision(accountKind(key));
  });
  else if (value && typeof value === "object") Object.assign(value, { [versionField]: client.revision(accountKind(key)) });
  return value;
}
export async function writeAccountDocument(key: string, value: unknown) {
  const client = workingPrivateHistoryRuntime();
  const payload = prepare(value);
  const existing = client.items.find(item => item.tool_kind === accountKind(key) && !item.deleted_at);
  const marked = Array.isArray(value) ? value.some(item => item && typeof item === "object" && versionField in item) : value && typeof value === "object" && versionField in value;
  const expected = oldestRevision(value, marked ? client.revision(accountKind(key)) : (baselines(client).get(key) ?? client.revision(accountKind(key))));
  const receipt = existing && JSON.stringify(existing.payload) === JSON.stringify(payload)
    ? existing : await client.write(accountKind(key), payload, "PUT", expected);
  if (Array.isArray(value)) value.forEach(item => {
    if (item && typeof item === "object") item[versionField] = receipt.revision;
  });
  else if (value && typeof value === "object") Object.assign(value, { [versionField]: receipt.revision });
  baselines(client).set(key, receipt.revision);
  try { releaseAcknowledgedEntries(key, value); }
  catch { client.draftWarning(accountKind(key), "Account confirmed. Retained entry identity could not be released on this device; reopen before starting another entry."); }
  return receipt;
}

// Explicit account-only string compatibility for older practice helpers.
// This is not a Storage implementation and never accesses a legacy key.
export function readAccountText(key: string): string | null {
  const value = readAccountDocument<unknown>(key, null);
  return value === null ? null : typeof value === "string" ? value : JSON.stringify(value);
}
export async function writeAccountText(key: string, text: string) {
  let value: unknown;
  try { value = JSON.parse(text); } catch { value = text; }
  return writeAccountDocument(key, value);
}
export async function removeAccountDocument(key: string) {
  return privateHistoryRuntime().remove(accountKind(key));
}
