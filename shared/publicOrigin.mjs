export const DEFAULT_PUBLIC_HOST = "www.mymentalhealthbuddy.com";

export function publicOrigin() {
  const configured = String(process.env.CANONICAL_HOST || "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  return `https://${configured || DEFAULT_PUBLIC_HOST}`;
}
