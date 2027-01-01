import { EDUCATIONAL_NOTICE_VERSION } from "../../../shared/educationalNotice.mjs";

let cached = null;
let pending = null;

export function markEducationalAck(acknowledged) {
  cached = acknowledged === true;
  pending = null;
}

export function resetEducationalAckCache() {
  cached = null;
  pending = null;
}

export async function hasEducationalAck({ fetcher = fetch } = {}) {
  if (cached === true) return true;
  if (cached === false) return false;
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetcher("/api/educational-ack", {
          credentials: "include",
          cache: "no-store",
        });
        const data = await response.json().catch(() => null);
        cached = response.ok && data?.acknowledged === true && data?.noticeVersion === EDUCATIONAL_NOTICE_VERSION;
        return cached;
      } catch {
        cached = false;
        return false;
      } finally {
        pending = null;
      }
    })();
  }
  return pending;
}
