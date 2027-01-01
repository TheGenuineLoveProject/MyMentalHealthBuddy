import { EDUCATIONAL_NOTICE_VERSION } from "../../../shared/educationalNotice.mjs";
import { readSessionItem } from "./browserSession";

let cached = null;
let cachedFor = null;
let pending = null;
let onAcknowledged = null;

function sessionKey() {
  try {
    const raw = readSessionItem("mmhb_user");
    const user = raw ? JSON.parse(raw) : null;
    if (user?.id) return `user:${user.id}`;
  } catch { /* fall through to token/guest */ }
  return readSessionItem("mmhb_token") ? "signed-in" : "guest";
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
  // Do not keep a negative cache. Another tab can acknowledge the notice,
  // and this tab must pick that up on the next memory write.
  if (!pending) {
    const requestFor = sessionKey();
    const request = (async () => {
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
        if (sessionKey() !== requestFor) {
          if (pending === request) pending = null;
          return hasEducationalAck({ fetcher });
        }
        const acknowledged = data?.acknowledged === true && data?.noticeVersion === EDUCATIONAL_NOTICE_VERSION;
        // A request that started before acknowledgement must not overwrite a
        // later confirmed acknowledgement with a stale negative response.
        if (cacheMatchesSession() && cached === true) return true;
        cached = acknowledged;
        cachedFor = requestFor;
        if (cached && onAcknowledged) onAcknowledged();
        return cached;
      } catch {
        return false;
      } finally {
        if (pending === request) pending = null;
      }
    })();
    pending = request;
  }
  return pending;
}
