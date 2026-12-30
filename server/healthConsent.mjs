import { sql } from "drizzle-orm";
import db from "./db/client.mjs";

export const HEALTH_CONSENT_REQUIRED =
  "Health data consent is off. You can turn it back on in Settings before saving journal, mood, or check-in entries. You can still export or delete existing data.";

export async function ensureHealthConsentColumns() {
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS health_data_consent_at timestamp`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_ai_notice_at timestamp`);
}

export async function hasHealthDataConsent(userId) {
  if (!userId) return false;
  await ensureHealthConsentColumns();
  const rows = await db.execute(sql`SELECT health_data_consent_at FROM users WHERE id = ${userId} LIMIT 1`);
  return Boolean(rows.rows?.[0]?.health_data_consent_at);
}

export async function chatHistoryMayPersist(userId) {
  if (!userId) return true;
  try {
    return await hasHealthDataConsent(userId);
  } catch {
    return false;
  }
}

export async function requireHealthDataConsent(req, res, next) {
  try {
    const userId = req.dbUserId || req.user?.id;
    if (!userId) return res.status(401).json({ ok: false, error: "Sign in required" });
    if (await hasHealthDataConsent(userId)) return next();
    return res.status(403).json({ ok: false, code: "HEALTH_CONSENT_REQUIRED", error: HEALTH_CONSENT_REQUIRED });
  } catch {
    return res.status(503).json({ ok: false, error: "Health data consent could not be checked. Please try again." });
  }
}
