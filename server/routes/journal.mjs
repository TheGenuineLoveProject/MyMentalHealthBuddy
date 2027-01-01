// server/routes/journal.mjs
import { Router } from "express";
import { eq } from "drizzle-orm";
import { verifySessionToken, sessionError } from "../services/sessionBoundary.mjs";
import { db } from "../db/client.mjs";
import { anonymousReflections } from "../../shared/schema.mjs";
import {
  createJournalEntry,
  getUserJournals,
  getJournalById,
  updateJournalEntry,
  deleteJournalEntry,
  mapJournalEntry,
} from "../db/helpers.mjs";
import { increment } from "../utils/metrics.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";
import { requireHealthDataConsent } from "../healthConsent.mjs";
import { logger } from "../utils/logger.mjs";
import { JWT_SECRET as ACCESS_SECRET } from "../config/secrets.mjs";
import { communityShareValues, isExactCommunityShare } from "../utils/communityShare.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/**
 * POST /api/journal
 * body: { title, content, shareWithCommunity?, isAnonymous?, mood? }
 * Persists to the DB `journals` table. Returns: { ok:true, data:{...entry} }
 */
router.post("/", requireAuth, requireHealthDataConsent, async (req, res) => {
  try {
    const { id, title, content, shareWithCommunity, isAnonymous = true, mood = "neutral" } = req.body || {};
    if ((id !== undefined && !UUID_RE.test(id)) || typeof title !== "string" ||
        typeof content !== "string" || title.length > 255 || content.length > 100000 ||
        typeof mood !== "string" || mood.length > 50) {
      return res.status(400).json({ ok: false, message: "Invalid journal fields." });
    }

    if ((shareWithCommunity !== undefined && typeof shareWithCommunity !== "boolean") ||
        typeof isAnonymous !== "boolean") {
      return res.status(400).json({ ok: false, message: "Sharing preferences must be booleans." });
    }

    if (!title || String(title).trim().length === 0) {
      return res.status(400).json({ ok: false, message: "Title is required." });
    }
    if (content == null || String(content).trim().length === 0) {
      return res.status(400).json({ ok: false, message: "Content is required." });
    }

    const row = await createJournalEntry({
      id,
      userId: req.dbUserId,
      title: String(title),
      text: String(content),
      mood: mood || "neutral",
    });

    if (row.newlyCreated) increment("journal_entry_created", { plan: "unknown" });

    let communityShare = { requested: shareWithCommunity === true, confirmed: false, retryable: false };
    if (shareWithCommunity === true) {
      try {
        const displayName = isAnonymous ? null : (req.user?.name || req.user?.email?.split("@")[0] || null);
        const expectedShare = communityShareValues({
          userId: req.dbUserId, journalId: row.id, content, mood, displayName, isAnonymous,
        });
        const [inserted] = await db.insert(anonymousReflections).values(expectedShare).onConflictDoNothing().returning();
        const [confirmedShare] = inserted ? [inserted] : await db.select().from(anonymousReflections)
          .where(eq(anonymousReflections.id, expectedShare.id)).limit(1);
        if (!isExactCommunityShare(confirmedShare, expectedShare)) throw new Error("Community share identity conflict");
        communityShare = { requested: true, confirmed: true, retryable: false };
      } catch (err) {
        logger.error("Failed to share with community:", { ...safeAiRouteError(err, "JOURNAL_FAILED_1") });
        communityShare = { requested: true, confirmed: false, retryable: true };
      }
    }

    return res.status(200).json(withCrisisFlag({
      ok: true,
      data: mapJournalEntry(row),
      communityShare,
      partial: communityShare.requested && !communityShare.confirmed,
    }, title, content));
  } catch (err) {
    logger.error("Failed to create journal entry", { ...safeAiRouteError(err, "JOURNAL_FAILED_2") });
    if (!res.headersSent) {
      return res.status(err.status === 409 ? 409 : 500).json({ ok: false, message: err.status === 409 ? err.message : "Could not confirm saving. Keep your text and retry." });
    }
  }
});

/**
 * GET /api/journal
 * Returns: { ok:true, data:[...entries] } (newest first)
 */
router.get("/", requireAuth, async (req, res) => {
  try {
    const rows = await getUserJournals({ userId: req.dbUserId });
    return res.status(200).json({ ok: true, data: rows.map(mapJournalEntry) });
  } catch (err) {
    logger.error("Failed to list journal entries", { ...safeAiRouteError(err, "JOURNAL_FAILED_3") });
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, message: "Something went wrong" });
    }
  }
});

/**
 * GET /api/journal/:id
 * Returns single journal entry
 * - Invalid or non-existent id -> 400 (tests expect 400, NOT 404)
 */
router.get("/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    if (!UUID_RE.test(id || "")) {
      return res.status(400).json({ ok: false, message: "Invalid journal id." });
    }

    const row = await getJournalById({ id, userId: req.dbUserId });
    if (!row) {
      return res.status(400).json({ ok: false, message: "Journal entry not found." });
    }

    return res.status(200).json({ ok: true, data: mapJournalEntry(row) });
  } catch (err) {
    logger.error("Failed to get journal entry", { ...safeAiRouteError(err, "JOURNAL_FAILED_4") });
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, message: "Something went wrong" });
    }
  }
});

/**
 * PUT /api/journal/:id
 * - Invalid or non-existent id -> 400 (tests expect 400, NOT 404)
 * - If exists -> 200 with updated entry in data
 */
router.put("/:id", requireAuth, requireHealthDataConsent, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, mood } = req.body || {};

    if (!UUID_RE.test(id || "")) {
      return res.status(400).json({ ok: false, message: "Invalid journal id." });
    }

    const fields = {};
    if (title != null) {
      const t = String(title);
      if (t.trim().length === 0) {
        return res.status(400).json({ ok: false, message: "Title cannot be empty." });
      }
      fields.title = t;
    }
    if (content != null) fields.text = String(content);
    if (mood != null) fields.mood = String(mood);

    const row = await updateJournalEntry({ id, userId: req.dbUserId, ...fields });
    if (!row) {
      return res.status(400).json({ ok: false, message: "Journal entry not found." });
    }

    return res.status(200).json({ ok: true, data: mapJournalEntry(row) });
  } catch (err) {
    logger.error("Failed to update journal entry", { ...safeAiRouteError(err, "JOURNAL_FAILED_5") });
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, message: "Something went wrong" });
    }
  }
});

/**
 * DELETE /api/journal/:id
 * - Existing -> 200 {ok:true}
 * - Invalid or non-existent -> 400 (tests expect 400, NOT 404)
 */
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    if (!UUID_RE.test(id || "")) {
      return res.status(400).json({ ok: false, message: "Invalid journal id." });
    }

    const row = await deleteJournalEntry({ id, userId: req.dbUserId });
    if (!row) {
      return res.status(400).json({ ok: false, message: "Journal entry not found." });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    logger.error("Failed to delete journal entry", { ...safeAiRouteError(err, "JOURNAL_FAILED_6") });
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, message: "Something went wrong" });
    }
  }
});

export default router;
