import { crisisReplyLink } from "@/lib/crisisReplyLinks.mjs";

const LINK_RE = /(988lifeline\.org|sms:741741\?&body=HOME|sms:988\?&body=AYUDA|tel:988|sms:988|tel:911|838255|741741|\b988\b|\b911\b|\/crisis)/g;

export default function CrisisReplyText({ text }) {
  const value = String(text || "");
  const parts = value.split(LINK_RE);
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((part, index) => {
        const previous = parts[index - 1] || "";
        const link = crisisReplyLink(part, previous);
        if (!link) return <span key={index}>{part}</span>;
        const external = link.href.startsWith("http");
        return (
          <a
            key={index}
            href={link.href}
            aria-label={link.label}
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
