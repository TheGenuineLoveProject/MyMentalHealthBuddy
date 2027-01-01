import {
  CALL_911_HREF,
  CHAT_988_HREF,
  CRISIS_LINES,
  TEXT_HOME_HREF,
  TEXT_VETERANS_HREF,
} from "@shared/crisisCopy.mjs";
import { crisis988Href, isAyudaTextTarget } from "@/lib/crisisReplyLinks.mjs";

const TAP = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: "44px",
  minWidth: "44px",
  padding: "0 0.2rem",
  textDecoration: "underline",
};

const TOKEN_RE = /(988lifeline\.org|838255|741741|\b988\b|\b911\b)/g;

function CrisisCopyLine({ text }) {
  const parts = String(text).split(TOKEN_RE);
  return (
    <p style={{ margin: 0, lineHeight: 1.5 }}>
      {parts.map((part, index) => {
        if (part === "988lifeline.org") {
          return (
            <a
              key={index}
              href={CHAT_988_HREF}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat at 988lifeline.org, Suicide and Crisis Lifeline"
              style={TAP}
            >
              988lifeline.org
            </a>
          );
        }
        if (part === "838255") {
          return (
            <a
              key={index}
              href={TEXT_VETERANS_HREF}
              aria-label="Text 838255, Veterans Crisis Line"
              style={TAP}
            >
              838255
            </a>
          );
        }
        if (part === "741741") {
          return (
            <a
              key={index}
              href={TEXT_HOME_HREF}
              aria-label="Text HOME to 741741, Crisis Text Line"
              style={TAP}
            >
              741741
            </a>
          );
        }
        if (part === "988") {
          const previous = parts[index - 1] || "";
          const ayudaText = isAyudaTextTarget(previous);
          return (
            <a
              key={index}
              href={crisis988Href(previous)}
              aria-label={ayudaText
                ? "Text AYUDA to 988, Suicide and Crisis Lifeline"
                : "Call 988, Suicide and Crisis Lifeline"}
              style={TAP}
            >
              988
            </a>
          );
        }
        if (part === "911") {
          return (
            <a
              key={index}
              href={CALL_911_HREF}
              aria-label="Call 911 for immediate danger"
              style={TAP}
            >
              911
            </a>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </p>
  );
}

export default function CrisisCopyBlock({ className = "" }) {
  return (
    <section
      className={className}
      data-testid="crisis-copy-block"
      aria-label="Crisis resources"
      style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}
    >
      {CRISIS_LINES.map((line) => (
        <CrisisCopyLine key={line} text={line} />
      ))}
    </section>
  );
}
