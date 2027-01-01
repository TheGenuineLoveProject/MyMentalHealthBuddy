// server/routes/mood.mjs

import express from "express";
import { randomUUID } from "crypto";
import { db } from "../db/connection.mjs";
import { moods } from "../../shared/schema.mjs";
import { eq, sql, and } from "drizzle-orm";
import { success, badRequest } from "../utils/response.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { createMoodSchema, updateMoodSchema, validateBody } from "../validation/schemas.mjs";
import { logger } from "../utils/logger.mjs";
import { increment } from "../utils/metrics.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";
import { requireHealthDataConsent } from "../healthConsent.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();

// Health check (no auth needed)
router.get("/ping", (_req, res) => {
  return success(res, { route: "mood" }, "Mood route is healthy.");
});

/**
 * GET /api/mood
 * List the authenticated user's saved moods, newest first.
 */
router.get("/", requireAuth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const rows = await db
      .select()
      .from(moods)
      .where(eq(moods.userId, req.dbUserId))
      .orderBy(sql`${moods.createdAt} DESC`);

    return res.json({ ok: true, data: rows });
  } catch (err) {
    logger.error("Failed to list mood entries", { ...safeAiRouteError(err, "MOOD_FAILED_1"), requestId: req.requestId });
    return res.status(500).json({
      ok: false,
      message: "Unexpected error when loading mood entries.",
    });
  }
});

// Apply auth middleware to protected routes
router.use(requireAuth);

/**
 * POST /api/mood
 * Body: { rating, emotion?, content?, score?, energyLevel?, sleepQuality?, activities?, triggers?, weather?, location? }
 * User ID comes from JWT token
 */
router.post("/", requireHealthDataConsent, validateBody(createMoodSchema), async (req, res) => {
  try {
    const userId = req.dbUserId;
    const {
      rating,
      emotion,
      content,
      score,
      energyLevel,
      sleepQuality,
      activities,
      triggers,
      weather,
      location,
    } = req.validatedBody;

    const [row] = await db
      .insert(moods)
      .values({
        id: randomUUID(),
        userId,
        rating: String(rating),
        emotion: emotion || null,
        content: content || null,
        score: score || rating,
        energyLevel: energyLevel || null,
        sleepQuality: sleepQuality || null,
        activities: Array.isArray(activities) ? activities.join(",") : activities || null,
        triggers: triggers || null,
        weather: weather || null,
        location: location || null,
        createdAt: new Date(),
      })
      .returning();

    increment("mood_log_created", { plan: "unknown" });
    return res.status(200).json(withCrisisFlag({ ok: true, data: row, message: "Mood entry created." }, emotion, content, activities, triggers));
  } catch (err) {
    logger.error("Failed to create mood entry", { ...safeAiRouteError(err, "MOOD_FAILED_2"), requestId: req.requestId });
    return res.status(500).json({
      ok: false,
      message: "Unexpected error when creating mood entry.",
    });
  }
});


/**
 * GET /api/mood/stats
 * Get mood statistics for authenticated user
 */
router.get("/stats", async (req, res) => {
  try {
    const userId = req.dbUserId;

    const rows = await db
      .select()
      .from(moods)
      .where(eq(moods.userId, userId))
      .orderBy(sql`${moods.createdAt} DESC`);

    if (rows.length === 0) {
      return success(res, {
        totalEntries: 0,
        averageRating: null,
        trend: "neutral",
        last7Days: [],
      }, "No mood data yet.");
    }

    const totalEntries = rows.length;
    const averageRating = Math.round(
      (rows.reduce((sum, r) => sum + Number(r.rating), 0) / totalEntries) * 10
    ) / 10;

    const last7 = rows.slice(0, 7);
    let trend = "neutral";
    if (last7.length >= 2) {
      const recent = last7.slice(0, 3).reduce((s, r) => s + Number(r.rating), 0) / Math.min(3, last7.length);
      const older = last7.slice(-3).reduce((s, r) => s + Number(r.rating), 0) / Math.min(3, last7.length);
      if (recent > older + 0.5) trend = "improving";
      else if (recent < older - 0.5) trend = "declining";
    }

    return success(res, {
      totalEntries,
      averageRating,
      trend,
      last7Days: last7.map((m) => ({
        rating: Number(m.rating),
        emotion: m.emotion,
        createdAt: m.createdAt,
      })),
    }, "Mood stats loaded.");
  } catch (err) {
    logger.error("Failed to get mood stats", { ...safeAiRouteError(err, "MOOD_FAILED_3"), requestId: req.requestId });
    return res.status(500).json({
      ok: false,
      message: "Unexpected error when loading mood stats.",
    });
  }
});

/**
 * PUT /api/mood/:id
 * Update a mood entry
 */
router.put("/:id", requireHealthDataConsent, validateBody(updateMoodSchema), async (req, res) => {
  try {
    const userId = req.dbUserId;
    const { id } = req.params;
    const updates = req.validatedBody;

    const existing = await db
      .select()
      .from(moods)
      .where(eq(moods.id, id));

    if (existing.length === 0 || existing[0].userId !== userId) {
      return badRequest(res, "Mood entry not found or access denied.");
    }

    if (updates.activities) {
      updates.activities = Array.isArray(updates.activities) 
        ? updates.activities.join(",") 
        : updates.activities;
    }

    if (updates.rating !== undefined) {
      updates.rating = String(updates.rating);
    }

    const [updated] = await db
      .update(moods)
      .set(updates)
      .where(and(eq(moods.id, id), eq(moods.userId, userId)))
      .returning();

    return success(res, updated, "Mood entry updated.");
  } catch (err) {
    logger.error("Failed to update mood entry", { ...safeAiRouteError(err, "MOOD_FAILED_4"), requestId: req.requestId });
    return res.status(500).json({
      ok: false,
      message: "Unexpected error when updating mood entry.",
    });
  }
});

/**
 * DELETE /api/mood/:id
 * Delete a mood entry
 */
router.delete("/:id", async (req, res) => {
  try {
    const userId = req.dbUserId;
    const { id } = req.params;

    // Check ownership
    const existing = await db
      .select()
      .from(moods)
      .where(eq(moods.id, id));

    if (existing.length === 0 || existing[0].userId !== userId) {
      return badRequest(res, "Mood entry not found or access denied.");
    }

    await db.delete(moods).where(and(eq(moods.id, id), eq(moods.userId, userId)));

    return success(res, { id }, "Mood entry deleted.");
  } catch (err) {
    logger.error("Failed to delete mood entry", { ...safeAiRouteError(err, "MOOD_FAILED_5"), requestId: req.requestId });
    return res.status(500).json({
      ok: false,
      message: "Unexpected error when deleting mood entry.",
    });
  }
});

export default router;
