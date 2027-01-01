import { TEXT_AYUDA_HREF, crisis988Href, isAyudaTextTarget } from "@/lib/crisisReplyLinks.mjs";

const LINK_RE = /(988lifeline\.org|sms:741741\?&body=HOME|sms:988\?&body=AYUDA|tel:988|sms:988|tel:911|838255|741741|\b988\b|\b911\b|\/crisis)/g;

const HREF = {
  "988lifeline.org": "https://988lifeline.org",
  "sms:741741?&body=HOME": "sms:741741?&body=HOME",
  "sms:988?&body=AYUDA": TEXT_AYUDA_HREF,
  "tel:988": "tel:988",
  "sms:988": "sms:988",
  "tel:911": "tel:911",
  838255: "sms:838255",
  741741: "sms:741741?&body=HOME",
  988: "tel:988",
  911: "tel:911",
  "/crisis": "/crisis",
};

const LABEL = {
  "988lifeline.org": "Chat at 988lifeline.org, Suicide and Crisis Lifeline",
  "sms:741741?&body=HOME": "Text HOME to 741741, Crisis Text Line",
  "sms:988?&body=AYUDA": "Text AYUDA to 988, Suicide and Crisis Lifeline",
  "tel:988": "Call 988, Suicide and Crisis Lifeline",
  "sms:988": "Text 988, Suicide and Crisis Lifeline",
  "tel:911": "Call 911 for immediate danger",
  838255: "Text 838255, Veterans Crisis Line",
  741741: "Text HOME to 741741, Crisis Text Line",
  988: "Call 988, Suicide and Crisis Lifeline",
  911: "Call 911 for immediate danger",
  "/crisis": "Open crisis resources",
};

export default function CrisisReplyText({ text }) {
  const value = String(text || "");
  const parts = value.split(LINK_RE);
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((part, index) => {
        const previous = parts[index - 1] || "";
        const ayudaText = part === "988" && isAyudaTextTarget(previous);
        const href = part === "988" ? crisis988Href(previous) : HREF[part];
        const label = ayudaText
          ? "Text AYUDA to 988, Suicide and Crisis Lifeline"
          : LABEL[part];
        if (!href) return <span key={index}>{part}</span>;
        const external = href.startsWith("http");
        return (
          <a
            key={index}
            href={href}
            aria-label={label}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            style={{ display: "inline-flex", alignItems: "center", minHeight: "44px", minWidth: "44px" }}
          >
            {part}
          </a>
        );
      })}
    </p>
  );
}
