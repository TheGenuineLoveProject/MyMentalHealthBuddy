import crypto from "node:crypto";

function secret() {
  const value = process.env.JWT_SECRET || process.env.SESSION_SECRET || "";
  if (value.length < 16) throw new Error("Unsubscribe signing secret is not configured");
  return value;
}

function unsubscribeKey() {
  return crypto.createHmac("sha256", secret()).update("unsubscribe-v1").digest();
}

export function signUnsubscribeToken(userId) {
  const payload = Buffer.from(JSON.stringify({
    v: 1,
    uid: String(userId),
    purpose: "email-unsubscribe",
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", unsubscribeKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readUnsubscribeToken(token) {
  const raw = String(token || "");
  const parts = raw.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", unsubscribeKey()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (data?.v !== 1 || data?.purpose !== "email-unsubscribe" || !data.uid) return null;
    return String(data.uid);
  } catch {
    return null;
  }
}

export function unsubscribeUrl(userId, origin = "https://www.mymentalhealthbuddy.com") {
  return `${origin.replace(/\/$/, "")}/email-unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(userId))}`;
}

export function unsubscribeApiUrl(userId, origin = "https://www.mymentalhealthbuddy.com") {
  return `${origin.replace(/\/$/, "")}/api/email/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(userId))}`;
}

export function unsubscribeHeaders(userId) {
  return {
    "List-Unsubscribe": `<${unsubscribeApiUrl(userId)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function redactUnsubscribeTokens(value) {
  return String(value || "").replace(/([?&]token=)[^&]*/gi, "$1redacted");
}
