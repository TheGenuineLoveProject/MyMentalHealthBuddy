export const CALL_988_HREF = "tel:988";
export const TEXT_988_HREF = "sms:988";
export const TEXT_HOME_HREF = "sms:741741?&body=HOME";

export function showsCrisisCtas(text: string) {
  const value = String(text || "");
  return value.includes("988") && value.includes("741741");
}
