import { useEffect, useRef, useState } from "react";
import CrisisNotice from "@/components/CrisisNotice.jsx";

const STEPS = [
  "Pause.",
  "Breathe in slowly.",
  "Breathe out gently.",
];

export default function TenSecondPractice({ open, onClose }) {
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setSecondsLeft(10);
    setPaused(false);
    closeRef.current?.focus();
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open || paused || secondsLeft <= 0) return undefined;
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [open, paused, secondsLeft]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const step = secondsLeft > 6 ? STEPS[0] : secondsLeft > 3 ? STEPS[1] : STEPS[2];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ten-second-title"
      data-testid="dialog-ten-second-practice"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(26, 58, 42, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 80,
        padding: "1rem",
      }}
    >
      <div
        style={{
          background: "#faf9f6",
          color: "#1a3a2a",
          borderRadius: "1.25rem",
          padding: "1.5rem",
          maxWidth: "24rem",
          width: "100%",
        }}
      >
        <h2 id="ten-second-title" style={{ marginTop: 0 }}>10-second calming practice</h2>
        <p>This is a short pause. You can stop anytime. Education, not therapy.</p>
        <p data-testid="text-ten-second-step" style={{ fontSize: "1.25rem", fontWeight: 600 }}>{step}</p>
        <p aria-live="polite" data-testid="text-ten-second-count">
          {secondsLeft > 0 ? `${secondsLeft} seconds left` : "Practice complete."}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "1rem" }}>
          <button type="button" onClick={() => setPaused((value) => !value)} data-testid="button-ten-second-pause">
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" ref={closeRef} onClick={onClose} data-testid="button-ten-second-close">
            Stop
          </button>
        </div>
        <div style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
          <CrisisNotice />
        </div>
      </div>
    </div>
  );
}
