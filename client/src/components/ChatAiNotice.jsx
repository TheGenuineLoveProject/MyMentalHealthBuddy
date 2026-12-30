import { useEffect, useState } from "react";

const NOTICE = "Lumi is an AI, not a person or therapist.";
const SESSION_KEY = "mmhb:chat-session-started";
const LAST_SEEN_KEY = "mmhb:chat-last-seen";
const NOTICE_AT_KEY = "mmhb:chat-notice-at";
const THREE_HOURS = 3 * 60 * 60 * 1000;
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function shouldShow(now, serverNoticeAt) {
  const started = Number(sessionStorage.getItem(SESSION_KEY) || 0);
  const lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
  const noticeAt = Number(localStorage.getItem(NOTICE_AT_KEY) || 0);
  const serverAt = serverNoticeAt ? Date.parse(serverNoticeAt) : 0;
  const latestNotice = Math.max(noticeAt, Number.isFinite(serverAt) ? serverAt : 0);
  const newSession = !started;
  const continuousLongEnough = started && now - started >= THREE_HOURS && (!latestNotice || now - latestNotice >= THREE_HOURS);
  const repeatDue = latestNotice && now - latestNotice >= THREE_HOURS;
  const awayLongEnough = lastSeen && now - lastSeen >= SEVEN_DAYS;
  return newSession || continuousLongEnough || repeatDue || awayLongEnough;
}

export default function ChatAiNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const now = Date.now();
      let serverNoticeAt = null;
      try {
        const token = localStorage.getItem("mmhb_token");
        if (token) {
          const response = await fetch("/api/health-consent", { headers: { Authorization: `Bearer ${token}` } });
          if (response.ok) {
            const data = await response.json();
            serverNoticeAt = data?.lastAiNoticeAt || null;
          }
        }
      } catch {
        // The local timer still decides when the server check is unavailable.
      }
      if (cancelled) return;
      const show = shouldShow(now, serverNoticeAt);
      setVisible(show);
      if (show) {
        localStorage.setItem(NOTICE_AT_KEY, String(now));
        sessionStorage.setItem(SESSION_KEY, sessionStorage.getItem(SESSION_KEY) || String(now));
        try {
          const token = localStorage.getItem("mmhb_token");
          if (token) {
            fetch("/api/health-consent/ai-notice", {
              method: "POST",
              headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
              body: "{}",
            }).catch(() => {});
          }
        } catch {
          // Recording the notice time must not hide the notice.
        }
      } else if (!sessionStorage.getItem(SESSION_KEY)) {
        sessionStorage.setItem(SESSION_KEY, String(now));
      }
      localStorage.setItem(LAST_SEEN_KEY, String(now));
    }
    refresh();
    const timer = window.setInterval(refresh, 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  if (!visible) return null;
  return (
    <p className="mx-auto max-w-3xl px-4 pt-3 text-sm font-medium" role="status" data-testid="chat-ai-notice">
      {NOTICE}
    </p>
  );
}
