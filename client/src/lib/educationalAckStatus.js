import { EDUCATIONAL_NOTICE_VERSION } from "../../../shared/educationalNotice.mjs";
import { readSessionItem } from "./browserSession";

let cached = null;
let cachedFor = null;
let pending = null;
let onAcknowledged = null;

function sessionKey() {
  return readSessionItem("mmhb_token") || "guest";
}

function cacheMatchesSession() {
  return cachedFor === sessionKey();
}

export function onEducationalAckConfirmed(listener) {
  onAcknowledged = typeof listener === "function" ? listener : null;
}

export function markEducationalAck(acknowledged) {
  cached = acknowledged === true;
  cachedFor = sessionKey();
  pending = null;
  if (cached && onAcknowledged) onAcknowledged();
}

export function resetEducationalAckCache() {
  cached = null;
  cachedFor = null;
  pending = null;
}

export async function hasEducationalAck({ fetcher = fetch } = {}) {
  if (cacheMatchesSession() && cached === true) return true;
  if (cacheMatchesSession() && cached === false) return false;
  if (!pending) {
    const requestFor = sessionKey();
    pending = (async () => {
      try {
        const headers = {};
        const token = readSessionItem("mmhb_token");
        if (token) headers.Authorization = `Bearer ${token}`;
        const response = await fetcher("/api/educational-ack", {
          credentials: "include",
          cache: "no-store",
          headers,
        });
        if (!response.ok) return false;
        const data = await response.json().catch(() => null);
        if (sessionKey() !== requestFor) return false;
        cached = data?.acknowledged === true && data?.noticeVersion === EDUCATIONAL_NOTICE_VERSION;
        cachedFor = requestFor;
        if (cached && onAcknowledged) onAcknowledged();
        return cached;
      } catch {
        return false;
      } finally {
        pending = null;
      }
    })();
  }
  return pending;
}
