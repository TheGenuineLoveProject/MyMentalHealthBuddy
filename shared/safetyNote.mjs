import { DEFAULT_SUPPORT_EMAIL } from "./supportEmail.mjs";

export const SAFETY_NOTE_HEADING = "A note from the MyMentalHealthBuddy team";

export function safetyNoteText(email = DEFAULT_SUPPORT_EMAIL) {
  return `A note from the MyMentalHealthBuddy team. We will never ask for your password, a login code, or payment in a direct message, email, or text. If someone asks, don't share it, because it isn't us. To check whether a message really came from us, don't use its links. Go to our website yourself, or email us at ${email}. Thank you for being part of our community.`;
}

export function safetyNoteShortText(email = DEFAULT_SUPPORT_EMAIL) {
  return `We will never ask for your password, a login code, or payment in a message. If someone asks, it isn't us. Email ${email}.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function contactSafetyHtml(email = DEFAULT_SUPPORT_EMAIL) {
  const safe = escapeHtml(email);
  const text = escapeHtml(safetyNoteText(email)).replace(
    escapeHtml(email),
    `<a href="mailto:${safe}">${safe}</a>`,
  );
  return `<noscript data-contact-safety><section aria-label="${SAFETY_NOTE_HEADING}"><h2>${SAFETY_NOTE_HEADING}</h2><p>${text}</p></section></noscript>`;
}

export function injectContactSafetyHtml(html, email = DEFAULT_SUPPORT_EMAIL) {
  const source = String(html || "");
  if (source.includes("data-contact-safety")) return source;
  const block = contactSafetyHtml(email);
  if (source.includes("</body>")) return source.replace("</body>", `${block}\n</body>`);
  return `${source}${block}`;
}
