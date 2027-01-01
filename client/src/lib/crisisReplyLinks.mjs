export const TEXT_AYUDA_HREF = "sms:988?&body=AYUDA";

const HREF = new Map([
  ["988lifeline.org", "https://988lifeline.org"],
  ["sms:741741?&body=HOME", "sms:741741?&body=HOME"],
  ["sms:988?&body=AYUDA", TEXT_AYUDA_HREF],
  ["tel:988", "tel:988"],
  ["sms:988", "sms:988"],
  ["tel:911", "tel:911"],
  ["838255", "sms:838255"],
  ["741741", "sms:741741?&body=HOME"],
  ["988", "tel:988"],
  ["911", "tel:911"],
  ["/crisis", "/crisis"],
]);

const LABEL = new Map([
  ["988lifeline.org", "Chat at 988lifeline.org, Suicide and Crisis Lifeline"],
  ["sms:741741?&body=HOME", "Text HOME to 741741, Crisis Text Line"],
  ["sms:988?&body=AYUDA", "Text AYUDA to 988, Suicide and Crisis Lifeline"],
  ["tel:988", "Call 988, Suicide and Crisis Lifeline"],
  ["sms:988", "Text 988, Suicide and Crisis Lifeline"],
  ["tel:911", "Call 911 for immediate danger"],
  ["838255", "Text 838255, Veterans Crisis Line"],
  ["741741", "Text HOME to 741741, Crisis Text Line"],
  ["988", "Call 988, Suicide and Crisis Lifeline"],
  ["911", "Call 911 for immediate danger"],
  ["/crisis", "Open crisis resources"],
]);

// Only the exact copy phrase "AYUDA al" turns the following 988 into a text.
// Lowercase "ayuda al" is ordinary Spanish and stays a call link.
export function isAyudaTextTarget(previous = "") {
  return /(?:^|[^\p{L}])AYUDA\s+al\s*$/u.test(String(previous || ""));
}

export function crisis988Href(previous = "") {
  return isAyudaTextTarget(previous) ? TEXT_AYUDA_HREF : "tel:988";
}

export function crisisReplyLink(part, previous = "") {
  if (part === "988") {
    const ayudaText = isAyudaTextTarget(previous);
    return {
      href: ayudaText ? TEXT_AYUDA_HREF : "tel:988",
      label: ayudaText
        ? "Text AYUDA to 988, Suicide and Crisis Lifeline"
        : "Call 988, Suicide and Crisis Lifeline",
    };
  }
  if (!HREF.has(part)) return null;
  return { href: HREF.get(part), label: LABEL.get(part) };
}
