/**
 * Phase 16 — Reflective Memory Layer
 *
 * Zustand store with audit trail. Hosts MUST NOT call store mutators
 * directly — use `memoryRouter.{writeMemory, resetMemory, setConsent}`
 * for the audited public path. The barrel does not re-export raw mutators.
 */

import { create } from "zustand";
import { persist, createJSONStorage, type StateStorage } from "zustand/middleware";
import type { PrivateHistoryClient } from "../../lib/privateHistoryClient";
import { hasEducationalAck, onEducationalAckConfirmed } from "../../lib/educationalAckStatus.js";
import { shouldPersistMemoryPayload } from "../../lib/lumiMemoryPersist.js";
import { equalJson } from "../../lib/equalJson.js";
import {
  ALLOWED_MEMORY_FIELDS,
  type AllowedMemoryField,
  type MemoryValueShape,
} from "./allowedMemoryFields";
import {
  INITIAL_CONSENT,
  type ConsentRecord,
} from "../safety/memoryConsentRules";
import {
  isExpired,
  expiresAtFor,
} from "../safety/memoryRetentionRules";

/**
 * No-op storage used when `window` is unavailable (SSR / non-browser contexts).
 * Keeps `createJSONStorage` type-safe (the factory must return a StateStorage,
 * never `undefined`) while persisting nothing outside the browser.
 */
const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

let accountMemory: PrivateHistoryClient | null = null;
let resettingOwner = false;
let writeQueue: Promise<unknown> = Promise.resolve();
let deferredRaw: string | null = null;
let deferredClient: PrivateHistoryClient | null = null;
let deferredEpoch = 0;
let persistEpoch = 0;
let persistQueue: Promise<unknown> = Promise.resolve();
const accountStorage: StateStorage = {
  async getItem() {
    const client = accountMemory;
    if (!client?.ready) return null;
    const item = await client.read("lumi:memory");
    if (client !== accountMemory) return null;
    return item && !item.deleted_at ? JSON.stringify(item.payload) : null;
  },
  async setItem(_key, raw) {
    // Bind the snapshot to the account that produced it, and serialize
    // persist writes so a reset cannot race an earlier content write.
    const client = accountMemory;
    const epoch = ++persistEpoch;
    const run = persistQueue.catch(() => {}).then(() => persistMemory(raw, client, epoch));
    persistQueue = run;
    await run;
  },
  async removeItem() {
    const client = accountMemory;
    if (!resettingOwner && client?.ready) await client.remove("lumi:memory");
  },
};

function persistStillCurrent(client: PrivateHistoryClient | null, epoch: number) {
  return Boolean(client) && client === accountMemory && epoch === persistEpoch && !resettingOwner;
}

async function persistMemory(raw: string, client: PrivateHistoryClient | null, epoch: number) {
  if (!client || !persistStillCurrent(client, epoch) || !client.ready) return;
  const payload = JSON.parse(raw);
  let existing = null;
  try { existing = client.peek("lumi:memory"); } catch { existing = null; }
  // Persist rehydrates on every sign-in and writes the current store back.
  // Skip that background write when the user has not entered memory content,
  // unless this write is clearing a previously saved account document.
  if (!shouldPersistMemoryPayload(payload, existing)) {
    // A reset can arrive while an earlier content write is still deferred.
    // Drop that deferred payload so acknowledgement cannot restore it.
    deferredRaw = null;
    deferredClient = null;
    deferredEpoch = 0;
    return;
  }
  if (!(await hasEducationalAck())) {
    if (!persistStillCurrent(client, epoch)) return;
    deferredRaw = raw;
    deferredClient = client;
    deferredEpoch = epoch;
    // Acknowledgement can complete while this check is in flight. Recheck
    // before leaving the latest memory deferred with no later flush.
    if (!(await hasEducationalAck())) return;
  }
  if (!persistStillCurrent(client, epoch)) return;
  deferredRaw = null;
  deferredClient = null;
  deferredEpoch = 0;
  const unchanged = existing != null && equalJson(existing, payload);
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    if (!persistStillCurrent(client, epoch)) return;
    // Rehydrate rewrites of an already saved document stay in the background.
    // A changed memory document is user content and must surface if it fails.
    await client.write("lumi:memory", payload, "PUT", undefined, { background: unchanged });
  });
  // The account client exposes failed/unconfirmed writes in the global
  // private-history status. Never fall back to the legacy device key.
  await writeQueue.catch(() => {});
}

/** A single memory entry with retention metadata. */
export type MemoryEntry<F extends AllowedMemoryField = AllowedMemoryField> = {
  field: F;
  value: MemoryValueShape[F];
  /** ms-since-epoch when this entry was written. */
  writtenAtMs: number;
  /** ms-since-epoch when this entry expires. */
  expiresAtMs: number;
};

/** Audit entry — logged on every state-changing operation. */
export type AuditEntry = {
  id: string;
  /** ms-since-epoch. */
  atMs: number;
  kind:
    | "write"
    | "reset"
    | "consent_granted"
    | "consent_declined"
    | "consent_revoked"
    | "auto_pruned"
    | "rejected_unknown_field"
    | "rejected_invalid_value"
    | "rejected_forbidden_content"
    | "rejected_no_consent";
  field?: AllowedMemoryField | string;
  reasonHint?: string;
};

/** Audit log itself is capped — never grows unbounded. */
export const MAX_AUDIT_ENTRIES = 200;

export type MemoryState = {
  consent: ConsentRecord;
  /** field-keyed map of live entries. Pruned on read. */
  entries: Partial<Record<AllowedMemoryField, MemoryEntry>>;
  audit: ReadonlyArray<AuditEntry>;
};

export type MemoryActions = {
  /** INTERNAL — see file header. */
  _setConsent: (next: ConsentRecord) => void;
  /** INTERNAL — see file header. */
  _putEntry: <F extends AllowedMemoryField>(field: F, value: MemoryValueShape[F], nowMs: number) => void;
  /** INTERNAL — see file header. */
  _appendAudit: (entry: AuditEntry) => void;
  /** INTERNAL — see file header. */
  _pruneExpired: (nowMs: number) => void;
  /** Public — wipes ALL memory + audit. Sole permitted from-host write API. */
  reset: () => void;
};

const initialState: MemoryState = {
  consent: INITIAL_CONSENT,
  entries: {},
  audit: [],
};

let auditSeq = 0;
function nextAuditId(): string {
  auditSeq += 1;
  return `audit-${Date.now().toString(36)}-${auditSeq}`;
}

export function makeAuditEntry(kind: AuditEntry["kind"], opts: { field?: string; reasonHint?: string } = {}): AuditEntry {
  return {
    id: nextAuditId(),
    atMs: Date.now(),
    kind,
    field: opts.field,
    reasonHint: opts.reasonHint,
  };
}

// v5.8.80: persist consent + entries (NOT audit — audit is ephemeral
// diagnostic, would grow unbounded across reloads and bloat localStorage).
// Without this, `lastSessionAt` evaporates on every reload and the entire
// continuity contract (30-day retention, welcome-back tiering, consent
// durability) is meaningless. Architect-flagged primary functional gap
// in P6 Path B v5.8.80 review.
export const useMemoryStore = create<MemoryState & MemoryActions>()(
  persist(
    (set) => ({
  ...initialState,

  _setConsent(next) {
    set((s) => {
      // Revocation wipes the store atomically with the state change.
      if (next.state === "revoked" || next.state === "declined") {
        return { ...s, consent: next, entries: {} };
      }
      return { ...s, consent: next };
    });
  },

  _putEntry(field, value, nowMs) {
    set((s) => ({
      ...s,
      entries: {
        ...s.entries,
        [field]: {
          field,
          value,
          writtenAtMs: nowMs,
          expiresAtMs: expiresAtFor(field, nowMs),
        } as MemoryEntry,
      },
    }));
  },

  _appendAudit(entry) {
    set((s) => {
      const next = [...s.audit, entry];
      if (next.length > MAX_AUDIT_ENTRIES) {
        next.splice(0, next.length - MAX_AUDIT_ENTRIES);
      }
      return { ...s, audit: next };
    });
  },

  _pruneExpired(nowMs) {
    set((s) => {
      let changed = false;
      const next: Partial<Record<AllowedMemoryField, MemoryEntry>> = {};
      for (const f of ALLOWED_MEMORY_FIELDS) {
        const e = s.entries[f];
        if (!e) continue;
        if (isExpired(e.expiresAtMs, nowMs)) {
          changed = true;
          continue;
        }
        next[f] = e;
      }
      if (!changed) return s;
      return { ...s, entries: next };
    });
  },

  reset() {
    set(() => ({ ...initialState, audit: [makeAuditEntry("reset")] }));
  },
}),
    {
      name: "mmhb-lumi-memory-v1",
      storage: createJSONStorage(() => typeof window !== "undefined" ? accountStorage : noopStorage),
      skipHydration: true,
      
      // Persist consent + entries only. Audit stays in-memory: it's
      // diagnostic, capped at MAX_AUDIT_ENTRIES per session, and persisting
      // it would (a) bloat localStorage and (b) leak rejection metadata
      // (e.g. forbidden-pattern category hints) across reloads.
      partialize: (s) => ({ consent: s.consent, entries: s.entries }),
      version: 1,
    },
  ),
);

function flushDeferredMemoryWrite() {
  if (!deferredRaw || deferredClient !== accountMemory) {
    deferredRaw = null;
    deferredClient = null;
    deferredEpoch = 0;
    return;
  }
  // A newer persist may already have advanced persistEpoch. Leave the
  // deferred snapshot in place so that newer job can save or replace it.
  if (deferredEpoch !== persistEpoch) return;
  const raw = deferredRaw;
  deferredRaw = null;
  deferredClient = null;
  deferredEpoch = 0;
  void accountStorage.setItem("mmhb-lumi-memory-v1", raw);
}

onEducationalAckConfirmed(flushDeferredMemoryWrite);

export function bindMemoryAccount(client: PrivateHistoryClient | null) {
  persistEpoch += 1;
  accountMemory = client;
  deferredRaw = null;
  deferredClient = null;
  deferredEpoch = 0;
  resettingOwner = true;
  useMemoryStore.setState({ ...initialState, entries: {}, audit: [] });
  resettingOwner = false;
  if (client?.ready) void useMemoryStore.persist.rehydrate();
}

// ─── Selectors (INTERNAL — module-private) ──────────────────────────────────
// External callers MUST use the read-only hooks exported from
// `runtime/memoryHooks.ts` (re-exported from the barrel). These selectors
// are intentionally not re-exported from `index.ts` so the raw store
// (which carries mutators) is unreachable from outside the module.

export function selectConsent(s: MemoryState): ConsentRecord {
  return s.consent;
}

export function selectRawEntries(s: MemoryState): Partial<Record<AllowedMemoryField, MemoryEntry>> {
  return s.entries;
}

export function selectAudit(s: MemoryState): ReadonlyArray<AuditEntry> {
  return s.audit;
}
