export const CRISIS_LINE =
  "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911.";
export const CRISIS_TEXT_LINE =
  "Or text HOME to 741741 (Crisis Text Line).";
export const CRISIS_COPY = `${CRISIS_LINE} ${CRISIS_TEXT_LINE}`;

export const CALL_988_HREF = "tel:988";
export const TEXT_988_HREF = "sms:988";
export const TEXT_HOME_HREF = "sms:741741?&body=HOME";
export const CALL_911_HREF = "tel:911";

export function crisisEmailHtml() {
  return `${CRISIS_LINE}<br>${CRISIS_TEXT_LINE}<br>` +
    `<a href="${CALL_988_HREF}">Call 988</a> · ` +
    `<a href="${TEXT_988_HREF}">Text 988</a> · ` +
    `<a href="${TEXT_HOME_HREF}">Text HOME to 741741</a> · ` +
    `<a href="${CALL_911_HREF}">Call 911</a>`;
}
