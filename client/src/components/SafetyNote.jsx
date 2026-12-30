import { SUPPORT_EMAIL } from "@/config/supportEmail";
import { SAFETY_NOTE_HEADING, safetyNoteShortText, safetyNoteText } from "@shared/safetyNote.mjs";

export default function SafetyNote({ short = false }) {
  const email = SUPPORT_EMAIL;
  return (
    <section
      aria-labelledby={short ? undefined : "safety-note-heading"}
      aria-label={short ? SAFETY_NOTE_HEADING : undefined}
      data-testid={short ? "safety-note-short" : "safety-note"}
      style={{
        width: "100%",
        maxWidth: "40rem",
        margin: "1.25rem auto",
        padding: "0.9rem 1rem",
        boxSizing: "border-box",
        overflowWrap: "anywhere",
        color: "#1f2a25",
        background: "#f7faf8",
        border: "1px solid #c5d1cb",
        borderRadius: "0.75rem",
        lineHeight: 1.55,
        fontSize: "0.95rem",
      }}
    >
      {short ? (
        <p style={{ margin: 0 }}>
          {safetyNoteShortText(email).split(email)[0]}
          <a
            href={`mailto:${email}`}
            style={{ color: "#0f4c45", textDecoration: "underline" }}
          >
            {email}
          </a>
          {safetyNoteShortText(email).split(email)[1]}
        </p>
      ) : (
        <>
          <h2 id="safety-note-heading" style={{ margin: "0 0 0.5rem", fontSize: "1rem", lineHeight: 1.4, color: "#1f2a25", overflowWrap: "normal", wordBreak: "normal" }}>
            {SAFETY_NOTE_HEADING}
          </h2>
          <p style={{ margin: 0 }}>
            {safetyNoteText(email).split(email)[0]}
            <a
              href={`mailto:${email}`}
              style={{ color: "#0f4c45", textDecoration: "underline" }}
            >
              {email}
            </a>
            {safetyNoteText(email).split(email)[1]}
          </p>
        </>
      )}
    </section>
  );
}
