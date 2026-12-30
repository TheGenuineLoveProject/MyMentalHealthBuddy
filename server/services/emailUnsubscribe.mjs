import crypto from "node:crypto";

function secret() {
  const value = process.env.JWT_SECRET || process.env.SESSION_SECRET || "";
  if (value.length < 16) throw new Error("Unsubscribe signing secret is not configured");
  return value;
}

export function signUnsubscribeToken(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: String(userId), purpose: "email-unsubscribe" })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readUnsubscribeToken(token) {
  const raw = String(token || "");
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (data?.purpose !== "email-unsubscribe" || !data.uid) return null;
    return String(data.uid);
  } catch {
    return null;
  }
}

export function unsubscribeUrl(userId, origin = "https://www.mymentalhealthbuddy.com") {
  return `${origin.replace(/\/$/, "")}/email-unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(userId))}`;
}
