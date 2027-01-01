export const TEXT_AYUDA_HREF = "sms:988?&body=AYUDA";

// Only the Spanish keyword instruction turns the following 988 into a text.
// A nearby "ayuda" in ordinary help wording must leave 988 as a call.
export function isAyudaTextTarget(previous = "") {
  return /(?:^|[^\p{L}])AYUDA\s+al\s*$/iu.test(String(previous || ""));
}

export function crisis988Href(previous = "") {
  return isAyudaTextTarget(previous) ? TEXT_AYUDA_HREF : "tel:988";
}
