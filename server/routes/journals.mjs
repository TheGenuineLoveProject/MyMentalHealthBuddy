// server/routes/journals.mjs
// Plural alias used by stats/insights consumers (useUserStats, JournalInsights)
// that expect a BARE ARRAY of the signed-in user's journal entries (newest first),
// unlike /api/journal which wraps entries in { ok, data }. Both read the same DB
// `journals` table, so the two views stay consistent.
import { Router } from "express";
import { verifySessionToken, sessionError } from "../services/sessionBoundary.mjs";
import { getUserJournals, mapJournalEntry } from "../db/helpers.mjs";
import { logger } from "../utils/logger.mjs";
import { JWT_SECRET as ACCESS_SECRET } from "../config/secrets.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = Router();

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ ok: false, message: "Unauthorized." });

    const payload = await verifySessionToken(token);
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        !Object.hasOwn(payload, "id") || typeof payload.id !== "string" ||
        payload.id.trim().length === 0) {
      return res.status(401).json({ ok: false, message: "Unauthorized." });
    }
    req.user = payload;
    req.dbUserId = payload.id;
    return next();
  } catch (authErr) {
    return sessionError(res, authErr);
  }
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const rows = await getUserJournals({ userId: req.dbUserId });
    return res.status(200).json(rows.map(mapJournalEntry));
  } catch (err) {
    logger.error("Failed to list journals", { ...safeAiRouteError(err, "JOURNALS_FAILED_1") });
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, message: "Something went wrong" });
    }
  }
});

export default router;
