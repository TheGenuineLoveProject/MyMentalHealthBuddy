import { Router } from "express";
import { sql } from "drizzle-orm";
import db from "../db/client.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { ensureHealthConsentColumns } from "../healthConsent.mjs";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  await ensureHealthConsentColumns();
  const rows = await db.execute(sql`SELECT health_data_consent_at, last_ai_notice_at FROM users WHERE id = ${req.dbUserId} LIMIT 1`);
  const row = rows.rows?.[0] || {};
  res.json({
    ok: true,
    healthDataConsent: Boolean(row.health_data_consent_at),
    healthDataConsentAt: row.health_data_consent_at || null,
    lastAiNoticeAt: row.last_ai_notice_at || null,
  });
});

router.post("/withdraw", requireAuth, async (req, res) => {
  await ensureHealthConsentColumns();
  await db.execute(sql`UPDATE users SET health_data_consent_at = NULL, updated_at = NOW() WHERE id = ${req.dbUserId}`);
  res.json({ ok: true, healthDataConsent: false });
});

router.post("/grant", requireAuth, async (req, res) => {
  if (req.body?.healthDataConsent !== true) {
    return res.status(400).json({ ok: false, error: "Confirm health data consent to turn it back on." });
  }
  await ensureHealthConsentColumns();
  await db.execute(sql`UPDATE users SET health_data_consent_at = NOW(), updated_at = NOW() WHERE id = ${req.dbUserId}`);
  res.json({ ok: true, healthDataConsent: true });
});

router.post("/ai-notice", requireAuth, async (req, res) => {
  await ensureHealthConsentColumns();
  await db.execute(sql`UPDATE users SET last_ai_notice_at = NOW(), updated_at = NOW() WHERE id = ${req.dbUserId}`);
  res.json({ ok: true });
});

export default router;
