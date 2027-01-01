export const CRISIS_LINE =
  "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911.";
export const CRISIS_COUNSELOR_LINE =
  "Trained counselors listen and work with you. Most conversations are handled right there on the call, text or chat.";
export const CRISIS_TEXT_LINE =
  "Or text HOME to 741741 (Crisis Text Line).";
export const CRISIS_CHAT_LINE =
  "You can also chat at 988lifeline.org.";
export const CRISIS_SPANISH_LINE =
  "En español: llame al 988 y oprima 2, o envíe AYUDA al 988.";
export const CRISIS_VETERANS_LINE =
  "Veterans: call 988 and press 1, or text 838255.";
export const CRISIS_VETERANS_SPANISH_LINE =
  `${CRISIS_VETERANS_LINE} ${CRISIS_SPANISH_LINE}`;
export const CRISIS_OUTSIDE_US_LINE =
  "Outside the US? Call your local emergency number.";
export const CRISIS_APP_LINE =
  "MyMentalHealthBuddy is a self-help education app, not a crisis service.";
export const CRISIS_MORE_LINE = "More resources: /crisis";

export const CRISIS_LINES = [
  CRISIS_LINE,
  CRISIS_COUNSELOR_LINE,
  CRISIS_TEXT_LINE,
  CRISIS_CHAT_LINE,
  CRISIS_VETERANS_SPANISH_LINE,
  CRISIS_OUTSIDE_US_LINE,
  CRISIS_APP_LINE,
];

export const CRISIS_LINES_ES = [
  CRISIS_SPANISH_LINE,
  CRISIS_LINE,
  CRISIS_COUNSELOR_LINE,
  CRISIS_TEXT_LINE,
  CRISIS_CHAT_LINE,
  CRISIS_VETERANS_LINE,
  CRISIS_OUTSIDE_US_LINE,
  CRISIS_APP_LINE,
];

export const CRISIS_COPY = CRISIS_LINES.join(" ");
export const CRISIS_COPY_ES = CRISIS_LINES_ES.join(" ");

export const CALL_988_HREF = "tel:988";
export const TEXT_988_HREF = "sms:988";
export const TEXT_HOME_HREF = "sms:741741?&body=HOME";
export const TEXT_VETERANS_HREF = "sms:838255";
export const CALL_911_HREF = "tel:911";
export const CHAT_988_HREF = "https://988lifeline.org";

export const CRISIS_STRUCTURED_RESOURCES = {
  988: {
    call: CALL_988_HREF,
    text: TEXT_988_HREF,
    chat: CHAT_988_HREF,
  },
  911: {
    call: CALL_911_HREF,
  },
  741741: {
    text: TEXT_HOME_HREF,
    body: "HOME",
  },
  veterans: {
    call: CALL_988_HREF,
    press: "1",
    text: TEXT_VETERANS_HREF,
  },
  spanish: {
    call: CALL_988_HREF,
    press: "2",
    text: "AYUDA",
    textTo: "988",
  },
  outsideUS: {
    instruction: CRISIS_OUTSIDE_US_LINE,
  },
};

export function crisisLinesFor({ spanish = false } = {}) {
  return spanish ? [...CRISIS_LINES_ES] : [...CRISIS_LINES];
}

export function crisisCopyFor({ spanish = false } = {}) {
  return spanish ? CRISIS_COPY_ES : CRISIS_COPY;
}

export function crisisReplyFor({ spanish = false } = {}) {
  return `${crisisLinesFor({ spanish }).join("\n")}\n${CRISIS_MORE_LINE}`;
}

export function crisisEmailHtml() {
  return `${CRISIS_LINES.join("<br>")}<br>` +
    `<a href="${CALL_988_HREF}">Call 988</a> · ` +
    `<a href="${TEXT_988_HREF}">Text 988</a> · ` +
    `<a href="${TEXT_HOME_HREF}">Text HOME to 741741</a> · ` +
    `<a href="${CHAT_988_HREF}">Chat at 988lifeline.org</a> · ` +
    `<a href="${CALL_911_HREF}">Call 911</a>`;
}
