// Account-owned JSON documents. Never reads/imports/deletes legacy device data.
export class PrivateHistoryError extends Error {
  constructor(message, code, item = null) { super(message); this.code = code; this.item = item; }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

export function createPrivateHistoryClient({ owner, generation, currentGeneration, request, storage, notify = () => {} }) {
  const items = new Map();
  // Independent keys avoid two tabs replacing each other's operation ledger.
  // Multiple operations for the same kind remain distinct and reviewable.
  const pending = new Map();
  const unreadable = new Map();
  const listeners = new Set();
  const draftWarnings = new Map();
  const draftActions = new Map();
  const prefix = `private-history:pending:v1:${owner}:`;
  let active = true;
  let ready = false;
  let storageWarning = null;
  let error = null;
  let version = 0;
  const assertActive = () => {
    if (!active || generation !== currentGeneration()) throw new PrivateHistoryError("The account session changed. Sign in again before continuing.", "SESSION_CHANGED");
  };
  const emit = () => { version++; listeners.forEach(fn => fn()); };
  const validKind = kind => {
    if (!/^[a-zA-Z0-9_:./-]{1,200}$/.test(kind)) throw new Error("Invalid private-history kind.");
  };
  const keyFor = op => `${prefix}${op.body.operationId}`;
  const restoredBackground = op => op.background === true;
  function persist(op) {
    assertActive();
    try {
      storage.setItem(keyFor(op), JSON.stringify({ kind: op.kind, method: op.method, body: op.body, targetId: op.targetId, conflict: op.conflict, createdAt: op.createdAt, blockedBy: op.blockedBy, background: op.background === true ? true : op.background === false ? false : undefined }));
      op.persisted = true;
    } catch {
      storageWarning ||= new PrivateHistoryError("Pending work could not be retained on this device. Keep this page open and copy your text before leaving.", "PENDING_STORAGE_DENIED");
      emit();
      throw storageWarning;
    }
  }
  function loadPending() {
    assertActive();
    const seen = new Set();
    try {
      for (const key of storage.listKeys(prefix)) {
        if (!key.startsWith(prefix)) continue;
        let raw = null;
        seen.add(key.slice(prefix.length));
        try {
          raw = storage.getItem(key);
          if (raw === null) { seen.delete(key.slice(prefix.length)); continue; }
          const op = JSON.parse(raw);
          validKind(op.kind);
          if (!uuid.test(op.body?.operationId || "") || key !== keyFor(op) ||
              !["PUT", "DELETE"].includes(op.method) ||
              !Number.isSafeInteger(op.body.expectedRevision) || op.body.expectedRevision < 0 ||
              (op.method === "PUT" && !Object.hasOwn(op.body, "payload"))) throw new Error("Invalid pending operation.");
          unreadable.delete(key);
          if (!pending.has(op.body.operationId)) pending.set(op.body.operationId, { ...op, persisted: true, background: restoredBackground(op) });
          else if (op.conflict) pending.get(op.body.operationId).conflict = op.conflict;
        } catch {
          unreadable.set(key, raw);
          storageWarning = new PrivateHistoryError("Some owner-bound pending drafts could not be read. Their original bytes were preserved for manual recovery.", "PENDING_STORAGE_CORRUPT");
        }
      }
      for (const [id, op] of pending) if (op.persisted && !seen.has(id)) pending.delete(id);
      for (const key of unreadable.keys()) if (!seen.has(key.slice(prefix.length))) unreadable.delete(key);
      // A blockedBy pointer to a missing operation cannot be reviewed or retried
      // as a pair. Clear it so the remaining receipt is independently retryable.
      for (const op of pending.values()) {
        if (op.blockedBy && !pending.has(op.blockedBy)) {
          op.blockedBy = undefined;
          op.recoveredOrphan = true;
          try { persist(op); } catch { /* in-memory pending work remains reviewable */ }
        }
      }
    } catch {
      storageWarning = new PrivateHistoryError("Some pending drafts could not be read. Original device bytes were preserved; do not close an unsaved editor.", "PENDING_STORAGE_CORRUPT");
    }
    emit();
  }
  function validate(item, kind) {
    if (item === null) return null;
    if (!item || item.user_id !== owner || !uuid.test(item.id || "") || item.tool_kind !== kind ||
        !Object.hasOwn(item, "payload") || !Number.isSafeInteger(item.revision) || item.revision < 1 ||
        !(item.deleted_at === null || typeof item.deleted_at === "string")) {
      throw new PrivateHistoryError("Account history returned an invalid receipt.", "INVALID_RECEIPT");
    }
    return item;
  }
  function validateReceipt(result, op) {
    if (result?.ok !== true || result.operationId !== op.body.operationId) throw new PrivateHistoryError("Save was not confirmed.", "INVALID_RECEIPT");
    const item = validate(result.item, op.kind);
    if (!item || item.revision !== op.body.expectedRevision + 1 ||
        (op.targetId && item.id !== op.targetId) ||
        (op.method === "DELETE" ? (!item.deleted_at || item.payload !== null) :
          (item.deleted_at !== null || canonical(item.payload) !== canonical(op.body.payload)))) {
      throw new PrivateHistoryError("Account receipt did not confirm the exact full document. Keep your text and retry.", "INVALID_RECEIPT");
    }
    return item;
  }
  async function io(method, path, body) {
    assertActive();
    const result = await request(method, path, body);
    assertActive();
    return result;
  }
  const url = kind => `/api/private-history/${encodeURIComponent(kind)}`;
  const accept = item => {
    if (item && item.revision >= (items.get(item.tool_kind)?.revision || 0)) items.set(item.tool_kind, item);
  };
  async function refresh() {
    assertActive();
    const next = [];
    let offset = 0;
    do {
      const res = await io("GET", `/api/private-history?offset=${offset}`);
      if (res?.ok !== true || !Array.isArray(res.items)) throw new Error("History could not be loaded.");
      for (const item of res.items) next.push(validate(item, item.tool_kind));
      if (res.nextOffset !== null && (!Number.isSafeInteger(res.nextOffset) || res.nextOffset <= offset)) throw new Error("Invalid history pagination.");
      offset = res.nextOffset;
    } while (offset !== null);
    assertActive();
    next.forEach(accept); // never roll a newer acknowledged write backwards
    loadPending();
    ready = true;
    error = null; // storageWarning deliberately survives a successful account GET
    emit();
  }
  async function read(kind) {
    validKind(kind);
    const res = await io("GET", url(kind));
    if (res?.ok !== true) throw new Error("History could not be reopened.");
    const item = validate(res.item, kind);
    if (item) accept(item);
    else if (!items.has(kind)) items.set(kind, null);
    emit();
    return item;
  }
  function selectOperation(kind, operationId) {
    const matches = [...pending.values()].filter(op => op.kind === kind && (!operationId || op.body.operationId === operationId));
    if (matches.length !== 1) throw new PrivateHistoryError(matches.length ? "Multiple pending versions exist. Select the exact operation in private history." : "There is no pending operation to retry.", "PENDING_OPERATION");
    return matches[0];
  }
  async function retry(kind, operationId) {
    assertActive();
    const op = selectOperation(kind, operationId);
    if (op.blockedBy && pending.has(op.blockedBy)) throw new PrivateHistoryError("An earlier version of this document is still pending. Review both complete versions before discarding or retrying either.", "PENDING_OPERATION");
    if (op.conflict) throw new PrivateHistoryError("Review the latest account version before saving again.", "REVISION_CONFLICT", op.conflict);
    if (!op.persisted) persist(op);
    try {
      const res = await io(op.method, url(kind), op.body);
      const item = validateReceipt(res, op);
      accept(item);
      pending.delete(op.body.operationId);
      error = null;
      try { storage.removeItem(keyFor(op)); }
      catch {
        storageWarning = new PrivateHistoryError("Account save is confirmed, but its pending device receipt could not be removed. A later exact retry is safe.", "PENDING_CLEANUP_DENIED");
      }
      emit();
      notify({ owner, kind });
      return item;
    } catch (err) {
      assertActive();
      if (err.code === "REVISION_CONFLICT" || err.code === "OPERATION_CONFLICT") {
        if (err.item) validate(err.item, kind);
        op.conflict = err.item || { unavailable: true };
        try { persist(op); } catch { /* in-memory full payload remains editable */ }
      }
      // Background companion writes blocked by the educational notice are not
      // user-entered text. Drop the pending receipt so reload does not revive a banner.
      if (err.code === "EDUCATIONAL_ACK_REQUIRED" && op.background === true) {
        pending.delete(op.body.operationId);
        try { storage.removeItem(keyFor(op)); } catch { /* device cleanup is best-effort */ }
        if (error?.code === "EDUCATIONAL_ACK_REQUIRED") error = null;
        emit();
        throw err;
      }
      error = err;
      emit();
      throw err;
    }
  }
  function dropPendingOperation(op) {
    pending.delete(op.body.operationId);
    try { storage.removeItem(keyFor(op)); } catch { /* device cleanup is best-effort */ }
  }
  function supersedeBackgroundPriors(kind) {
    const priors = [...pending.values()].filter(op => op.kind === kind);
    const stale = priors.filter(op => op.background === true);
    if (!stale.length) return priors;
    for (const prior of stale) dropPendingOperation(prior);
    const remaining = [...pending.values()].filter(op => op.kind === kind);
    for (const op of remaining) {
      if (op.blockedBy && !pending.has(op.blockedBy)) {
        op.blockedBy = remaining.filter(other => other.body.operationId !== op.body.operationId).at(-1)?.body.operationId;
        try { persist(op); } catch { /* in-memory pending work remains reviewable */ }
      }
    }
    return remaining;
  }
  async function write(kind, payload, method = "PUT", expectedRevision, options) {
    assertActive();
    validKind(kind);
    loadPending();
    let priors = [...pending.values()].filter(op => op.kind === kind);
    // Recover receipts whose predecessor disappeared. Retry only when exactly
    // one orphan remains, so two recovered drafts cannot race the same revision.
    const recovered = [];
    for (const op of priors) {
      if (op.blockedBy && !pending.has(op.blockedBy)) {
        op.blockedBy = undefined;
        op.recoveredOrphan = true;
        try { persist(op); } catch { /* in-memory pending work remains reviewable */ }
      }
      if (op.recoveredOrphan) recovered.push(op);
    }
    if (recovered.length === 1 && !recovered[0].conflict && ready) {
      try { await retry(kind, recovered[0].body.operationId); }
      catch { /* leave the receipt pending for the save banner */ }
    }
    priors = [...pending.values()].filter(op => op.kind === kind);
    if (priors.length) {
      const exact = priors.filter(op => op.method === method && canonical(op.body.payload) === canonical(payload));
      if (exact.length === 1) return retry(kind, exact[0].body.operationId);
      // A newer write replaces stale blocked background versions of the same
      // document so they cannot silently stall later memory changes.
      priors = supersedeBackgroundPriors(kind);
    }
    const body = { operationId: crypto.randomUUID(), expectedRevision: expectedRevision ?? (items.get(kind)?.revision || 0) };
    if (method === "PUT") body.payload = JSON.parse(JSON.stringify(payload));
    if (new TextEncoder().encode(JSON.stringify(body)).length > 511000) throw new PrivateHistoryError("This document is too large. Nothing was truncated; keep or export your text.", "TOO_LARGE");
    const op = {
      kind, method, body, targetId: items.get(kind)?.id || null, persisted: false,
      createdAt: Date.now(), blockedBy: priors.at(-1)?.body.operationId,
      background: options?.background === true,
    };
    pending.set(body.operationId, op);
    emit();
    persist(op);
    if (op.blockedBy) {
      error = new PrivateHistoryError("Your changed text is retained as a separate unconfirmed version. Review both pending versions; no automatic overwrite was attempted.", "PENDING_OPERATION");
      emit(); throw error;
    }
    if (!ready) {
      error = new PrivateHistoryError("Your full text is retained only as owner-bound pending work, not a saved account record. Account history must be loaded before this operation can be confirmed.", "ACCOUNT_UNAVAILABLE");
      emit(); throw error;
    }
    return retry(kind, body.operationId);
  }
  return {
    owner,
    assertActive,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get draftWarnings() { return [...draftWarnings.entries()]; },
    get draftActions() { return [...draftActions.entries()]; },
    registerDraft(kind, actions) { draftActions.set(kind, actions); return () => draftActions.delete(kind); },
    draftWarning(kind, message) {
      assertActive();
      if (draftWarnings.get(kind) === message) return;
      if (message) draftWarnings.set(kind, message); else draftWarnings.delete(kind);
      emit();
    },
    snapshot: () => version,
    get ready() { return ready; },
    get error() { return error || storageWarning; },
    get pending() {
      return [...pending.values()].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map(op => [op.kind, op]);
    },
    get unreadablePending() { assertActive(); return [...unreadable].map(([key, raw]) => ({ key, raw })); },
    get items() { assertActive(); return [...items.values()].filter(Boolean); },
    revision(kind) { assertActive(); return items.get(kind)?.revision || 0; },
    peek(kind) { assertActive(); const item = items.get(kind); return item && !item.deleted_at ? item.payload : null; },
    refresh, read, write, retry,
    announce(kind) { assertActive(); notify({ owner, kind }); },
    async ownedRequest(method, kind, id = null, body = undefined, offset = 0) {
      if (!["gratitude", "daily", "grief-letter", "weekly-reflection", "meaning-map", "challenge-progress", "boundaries"].includes(kind)) throw new Error("Invalid owned-history kind.");
      const path = `/api/owned-history/${kind}${id ? `/${encodeURIComponent(id)}` : `?offset=${offset}`}`;
      const result = await io(method, path, body);
      if (result?.ok !== true) throw new Error("Account history was not confirmed.");
      if (method === "DELETE") {
        if (result.id !== id) throw new Error("Account deletion was not confirmed.");
      } else {
        const rows = id ? [result.item] : result.items;
        if (!Array.isArray(rows) || rows.some(row => !row || row.user_id !== owner || !uuid.test(row.id) || typeof row.version !== "string" || (id && row.id !== id))) {
          throw new PrivateHistoryError("Invalid owned-history receipt.", "INVALID_RECEIPT");
        }
        if (method === "PATCH" && Object.entries(body.changes).some(([key, value]) => result.item[key] !== value)) throw new Error("The exact edited content was not confirmed.");
      }
      if (method !== "GET") notify({ owner, kind: `owned:${kind}` });
      return result;
    },
    remove: kind => write(kind, undefined, "DELETE"),
    async initialize() { loadPending(); await refresh(); },
    discardPending(kind, operationId) {
      assertActive();
      const op = selectOperation(kind, operationId);
      // Remove only this exact operation. Never erase another tab's pending work.
      storage.removeItem(keyFor(op));
      pending.delete(op.body.operationId);
      error = null;
      emit();
    },
    dispose() { active = false; items.clear(); pending.clear(); unreadable.clear(); draftWarnings.clear(); draftActions.clear(); ready = false; emit(); listeners.clear(); },
  };
}

let runtime = null;
export function setPrivateHistoryRuntime(client) { runtime = client; }
export function workingPrivateHistoryRuntime() {
  if (!runtime) throw new PrivateHistoryError("Sign in to retain private account history. This practice is available this visit only.", "SIGNED_OUT");
  runtime.assertActive();
  return runtime;
}
export function privateHistoryRuntime() {
  if (!runtime?.ready) throw new PrivateHistoryError("Sign in and load account history before saving.", "NOT_READY");
  runtime.assertActive();
  return runtime;
}
