// Single support address for MyMentalHealthBuddy.
// Override with SUPPORT_EMAIL (server) or VITE_SUPPORT_EMAIL (client build).
export const DEFAULT_SUPPORT_EMAIL = "positivetalkspace@gmail.com";

export function resolveSupportEmail(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed || DEFAULT_SUPPORT_EMAIL;
}
