const LINK_RE = /(tel:988|sms:988|sms:741741\?&body=HOME|tel:911|\/crisis)/g;

export default function CrisisReplyText({ text }) {
  const value = String(text || "");
  const parts = value.split(LINK_RE);
  return (
    <p className="text-sm leading-relaxed whitespace-pre-wrap">
      {parts.map((part, index) => {
        if (part === "/crisis") {
          return <a key={index} href="/crisis">/crisis</a>;
        }
        if (part === "tel:988" || part === "sms:988" || part === "sms:741741?&body=HOME" || part === "tel:911") {
          return <a key={index} href={part}>{part}</a>;
        }
        return <span key={index}>{part}</span>;
      })}
    </p>
  );
}
