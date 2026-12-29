// Single support address for the public site. Keep in sync with shared/supportEmail.mjs.
export const DEFAULT_SUPPORT_EMAIL = "positivetalkspace@gmail.com";

const fromEnv = typeof import.meta !== "undefined"
  ? String(import.meta.env?.VITE_SUPPORT_EMAIL || "").trim()
  : "";

export const SUPPORT_EMAIL = fromEnv || DEFAULT_SUPPORT_EMAIL;
