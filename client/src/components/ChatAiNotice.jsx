import { useEffect, useState } from "react";

const NOTICE = "Lumi is an AI, not a person or therapist.";
const SESSION_KEY = "mmhb:chat-session-started";
const LAST_SEEN_KEY = "mmhb:chat-last-seen";
const THREE_HOURS = 3 * 60 * 60 * 1000;
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

export default function ChatAiNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const now = Date.now();
    const started = Number(sessionStorage.getItem(SESSION_KEY) || 0);
    const lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
    const newSession = !started;
    const continuousLongEnough = started && now - started >= THREE_HOURS;
    const awayLongEnough = lastSeen && now - lastSeen >= SEVEN_DAYS;
    if (newSession || continuousLongEnough || awayLongEnough) setVisible(true);
    if (newSession || continuousLongEnough) sessionStorage.setItem(SESSION_KEY, String(now));
    localStorage.setItem(LAST_SEEN_KEY, String(now));
  }, []);

  if (!visible) return null;
  return (
    <p className="mx-auto max-w-3xl px-4 pt-3 text-sm font-medium" role="status" data-testid="chat-ai-notice">
      {NOTICE}
    </p>
  );
}
