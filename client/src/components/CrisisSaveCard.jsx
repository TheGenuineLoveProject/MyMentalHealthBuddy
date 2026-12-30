import { useEffect, useState } from "react";
import { CRISIS_SAVE_EVENT, crisisSaveMessage } from "@/lib/crisisSaveNotice";
import CrisisNotice from "@/components/CrisisNotice.jsx";

export default function CrisisSaveCard() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const show = (event) => {
      setSaved(event?.detail?.saved !== false);
      setOpen(true);
    };
    window.addEventListener(CRISIS_SAVE_EVENT, show);
    return () => window.removeEventListener(CRISIS_SAVE_EVENT, show);
  }, []);

  if (!open) return null;

  return (
    <aside
      role="alertdialog"
      aria-labelledby="crisis-save-title"
      data-testid="crisis-save-card"
      style={{
        position: "fixed",
        right: "1rem",
        bottom: "1rem",
        zIndex: 80,
        maxWidth: "22rem",
        padding: "1rem 1.1rem",
        border: "1px solid #cfd8d4",
        borderRadius: "12px",
        background: "#f7faf8",
        color: "#1f2a25",
        boxShadow: "0 8px 24px rgba(31, 42, 37, 0.12)",
      }}
    >
      <h2 id="crisis-save-title" style={{ margin: "0 0 0.5rem", fontSize: "1.05rem" }}>
        You are not alone.
      </h2>
      <p style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>
        {crisisSaveMessage(saved)} If you need support right now, these resources are free and confidential.
      </p>
      <CrisisNotice />
      <ul style={{ margin: "0 0 0.75rem", paddingLeft: "1.1rem" }}>
        <li><a href="tel:988">Call 988</a></li>
        <li><a href="sms:988">Text 988</a></li>
        <li><a href="sms:741741?&body=HOME">Text HOME to 741741</a></li>
        <li><a href="tel:911">Call 911</a></li>
        <li><a href="/crisis">Crisis resources</a></li>
      </ul>
      <button type="button" onClick={() => setOpen(false)}>Close</button>
    </aside>
  );
}
