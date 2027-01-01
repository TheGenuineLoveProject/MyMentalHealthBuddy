export function memoryPayloadHasUserContent(payload) {
  const state = payload?.state && typeof payload.state === "object" ? payload.state : payload;
  if (!state || typeof state !== "object") return false;
  const entries = state.entries;
  if (entries && typeof entries === "object" && Object.keys(entries).length > 0) return true;
  const consentState = state.consent?.state;
  return Boolean(consentState && consentState !== "unset");
}

export function shouldPersistMemoryPayload(payload, existingPayload) {
  if (memoryPayloadHasUserContent(payload)) return true;
  // A reset clears entries and returns consent to unset. Persist that empty
  // document when the account already has saved memory, otherwise reload
  // would restore the previous record.
  return memoryPayloadHasUserContent(existingPayload);
}
