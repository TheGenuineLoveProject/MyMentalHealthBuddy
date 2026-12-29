import { safeGet, safeSet, safeRemove } from "../storage/safeStorage";
import { readAccountText, writeAccountText, removeAccountDocument } from "../accountDocument";

const privateKeys = new Set(["glp_email_digest", "glp_safety_prefs", "glp_ai_personality", "glp_notification_prefs"]);

export function getPreference(key: string, fallback = null) {
  if (privateKeys.has(key)) return readAccountText(key) ?? fallback;
  return safeGet(key, fallback);
}

export function setPreference(key: string, value: unknown) {
  if (privateKeys.has(key)) return writeAccountText(key, JSON.stringify(value));
  try {
    return safeSet(key, JSON.stringify(value));
  } catch {
    return false;
  }
}

export function getJsonPreference(key: string, fallback = {}) {
  try {
    const raw = privateKeys.has(key) ? readAccountText(key) : safeGet(key);

    if (!raw) return fallback;

    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function removePreference(key: string) {
  if (privateKeys.has(key)) return removeAccountDocument(key);
  return safeRemove(key);
}
