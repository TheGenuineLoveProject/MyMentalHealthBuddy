import express from "express";
import { db } from "../db/connection.mjs";
import { valuesEntries, boundaryScripts, movementLogs, coherenceEntries, reflections } from "../../shared/schema.mjs";
import { eq, and, desc } from "drizzle-orm";
import { success, badRequest, failWithCode } from "../utils/response.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { logger } from "../utils/logger.mjs";
import { insertOwnedRetry } from "../db/ownedRetry.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";

const router = express.Router();

/* =====================================================
 * VALUES ENTRIES
 * =====================================================
 */

router.get("/values", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(valuesEntries)
      .where(eq(valuesEntries.userId, req.dbUserId))
      .orderBy(desc(valuesEntries.createdAt))
      .limit(20);
    
    return success(res, entries);
  } catch (error) {
    logger.error("Failed to fetch values entries:", error);
    return badRequest(res, "Failed to fetch values entries");
  }
});

router.post("/values", requireAuth, async (req, res) => {
  try {
    const { coreValues, reflections, priorityRanking } = req.body;
    
    const [entry] = await db
      .insert(valuesEntries)
      .values({
        userId: req.dbUserId,
        coreValues: typeof coreValues === "string" ? coreValues : JSON.stringify(coreValues),
        reflections,
        priorityRanking: typeof priorityRanking === "string" ? priorityRanking : JSON.stringify(priorityRanking),
      })
      .returning();
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    logger.error("Failed to save values entry:", error);
    return badRequest(res, "Failed to save values entry");
  }
});

/* =====================================================
 * BOUNDARY SCRIPTS
 * =====================================================
 */

router.get("/boundaries", requireAuth, async (req, res) => {
  try {
    const scripts = await db
      .select()
      .from(boundaryScripts)
      .where(eq(boundaryScripts.userId, req.dbUserId))
      .orderBy(desc(boundaryScripts.createdAt))
      .limit(50);
    
    return success(res, scripts);
  } catch (error) {
    logger.error("Failed to fetch boundary scripts:", error);
    return badRequest(res, "Failed to fetch boundary scripts");
  }
});

router.post("/boundaries", requireAuth, async (req, res) => {
  try {
    const { situation, boundaryType, script, softVersion, practiceNotes } = req.body;
    
    const [entry] = await db
      .insert(boundaryScripts)
      .values({
        userId: req.dbUserId,
        situation,
        boundaryType,
        script,
        softVersion,
        practiceNotes,
      })
      .returning();
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    logger.error("Failed to save boundary script:", error);
    return badRequest(res, "Failed to save boundary script");
  }
});

router.patch("/boundaries/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const allowed = ["situation", "boundaryType", "script", "softVersion", "practiceNotes"];
    const body = req.body;
    if (!body || Array.isArray(body) || typeof body !== "object" ||
        !Object.keys(body).length ||
        Object.entries(body).some(([key, value]) =>
          !allowed.includes(key) || (value !== null && typeof value !== "string"))) {
      return badRequest(res, "Only boundary content fields may be updated");
    }
    const updates = Object.fromEntries(Object.entries(body));

    // SECURITY FIX (Apr-26 Round 3 architect review): also filter by userId so
    // a caller can never modify another user's boundary script (IDOR fix).
    const [script] = await db
      .update(boundaryScripts)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(boundaryScripts.id, id), eq(boundaryScripts.userId, req.dbUserId)))
      .returning();

    if (!script) {
      return failWithCode(res, 404, "Script not found");
    }
    return success(res, script);
  } catch (error) {
    logger.error("Failed to update boundary script:", error);
    return badRequest(res, "Failed to update boundary script");
  }
});

router.delete("/boundaries/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    // SECURITY FIX (Apr-26 Round 3 architect review): also filter by userId so
    // a caller can never delete another user's boundary script (IDOR fix).
    // Use returning() so we can detect ownership-mismatch and return a clear 404.
    const deleted = await db
      .delete(boundaryScripts)
      .where(and(eq(boundaryScripts.id, id), eq(boundaryScripts.userId, req.dbUserId)))
      .returning({ id: boundaryScripts.id });
    if (!deleted.length) {
      return failWithCode(res, 404, "Script not found");
    }
    return success(res, { message: "Script deleted" });
  } catch (error) {
    logger.error("Failed to delete boundary script:", error);
    return badRequest(res, "Failed to delete boundary script");
  }
});

/* =====================================================
 * MOVEMENT LOGS
 * =====================================================
 */

router.get("/movement", requireAuth, async (req, res) => {
  try {
    const logs = await db
      .select()
      .from(movementLogs)
      .where(eq(movementLogs.userId, req.dbUserId))
      .orderBy(desc(movementLogs.createdAt))
      .limit(50);
    
    return success(res, logs);
  } catch (error) {
    logger.error("Failed to fetch movement logs:", error);
    return badRequest(res, "Failed to fetch movement logs");
  }
});

router.post("/movement", requireAuth, async (req, res) => {
  try {
    const { movementType, durationSeconds, energyBefore, energyAfter, notes } = req.body;
    
    const [log] = await db
      .insert(movementLogs)
      .values({
        userId: req.dbUserId,
        movementType,
        durationSeconds,
        energyBefore,
        energyAfter,
        notes,
      })
      .returning();
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: log }, req.body));
  } catch (error) {
    logger.error("Failed to save movement log:", error);
    return badRequest(res, "Failed to save movement log");
  }
});

/* =====================================================
 * COHERENCE ENTRIES
 * =====================================================
 */

router.get("/coherence", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(coherenceEntries)
      .where(eq(coherenceEntries.userId, req.dbUserId))
      .orderBy(desc(coherenceEntries.createdAt))
      .limit(20);
    
    return success(res, entries);
  } catch (error) {
    logger.error("Failed to fetch coherence entries:", error);
    return badRequest(res, "Failed to fetch coherence entries");
  }
});

router.post("/coherence", requireAuth, async (req, res) => {
  try {
    const { alignmentLevel, bodyState, mindState, heartState, integrationNotes } = req.body;
    
    const [entry] = await db
      .insert(coherenceEntries)
      .values({
        userId: req.dbUserId,
        alignmentLevel,
        bodyState,
        mindState,
        heartState,
        integrationNotes,
      })
      .returning();
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    logger.error("Failed to save coherence entry:", error);
    return badRequest(res, "Failed to save coherence entry");
  }
});

/* =====================================================
 * MEANING MAP
 * =====================================================
 */

router.get("/meaning-map", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(reflections)
      .where(and(eq(reflections.userId, req.dbUserId), eq(reflections.mode, "meaning-map")))
      .orderBy(desc(reflections.createdAt))
      .limit(10);
    
    return success(res, entries);
  } catch (error) {
    logger.error("Failed to fetch meaning map entries:", error);
    return badRequest(res, "Failed to fetch meaning map entries");
  }
});

router.get("/meaning-map/latest", requireAuth, async (req, res) => {
  try {
    const [entry] = await db
      .select()
      .from(reflections)
      .where(and(eq(reflections.userId, req.dbUserId), eq(reflections.mode, "meaning-map")))
      .orderBy(desc(reflections.createdAt))
      .limit(1);
    
    return success(res, entry || null);
  } catch (error) {
    logger.error("Failed to fetch latest meaning map:", error);
    return badRequest(res, "Failed to fetch meaning map");
  }
});

router.post("/meaning-map", requireAuth, async (req, res) => {
  try {
    const { id, answers, coreValues, meaningStatement } = req.body;
    if ((meaningStatement !== undefined && typeof meaningStatement !== "string") ||
        (answers !== undefined && (!answers || typeof answers !== "object" || Array.isArray(answers))) ||
        (coreValues !== undefined && (!Array.isArray(coreValues) || coreValues.some(v => typeof v !== "string")))) {
      return badRequest(res, "Invalid meaning map");
    }
    
    const entry = await insertOwnedRetry(db, reflections, id, {
        userId: req.dbUserId,
        text: meaningStatement || "",
        mode: "meaning-map",
        tags: JSON.stringify(coreValues || []),
        stateSnapshot: JSON.stringify({ answers: answers || {} }),
      });
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    if (error.status) return failWithCode(res, error.status, error.message);
    logger.error("Failed to save meaning map:", error);
    return badRequest(res, "Failed to save meaning map");
  }
});

/* =====================================================
 * GRIEF LETTER
 * =====================================================
 */

router.get("/grief-letter", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(reflections)
      .where(and(eq(reflections.userId, req.dbUserId), eq(reflections.mode, "grief-letter")))
      .orderBy(desc(reflections.createdAt))
      .limit(20);
    
    return success(res, entries);
  } catch (error) {
    logger.error("Failed to fetch grief letters:", error);
    return badRequest(res, "Failed to fetch grief letters");
  }
});

router.post("/grief-letter", requireAuth, async (req, res) => {
  try {
    const { id, recipient, content } = req.body;
    
    if (typeof content !== "string" || content.trim().length < 10 || content.length > 100000 ||
        (recipient !== undefined && (typeof recipient !== "string" || recipient.length > 1000))) {
      return badRequest(res, "Letter content is required (at least 10 characters)");
    }
    
    const entry = await insertOwnedRetry(db, reflections, id, {
        userId: req.dbUserId,
        text: content,
        mode: "grief-letter",
        tags: recipient ? JSON.stringify({ recipient }) : null,
      });
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    if (error.status) return failWithCode(res, error.status, error.message);
    logger.error("Failed to save grief letter:", error);
    return badRequest(res, "Failed to save grief letter");
  }
});

router.delete("/grief-letter/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await db.delete(reflections)
      .where(and(
        eq(reflections.id, id),
        eq(reflections.userId, req.dbUserId),
        eq(reflections.mode, "grief-letter")
      ))
      .returning({ id: reflections.id });
    
    if (!deleted.length) {
      return failWithCode(res, 404, "Letter not found");
    }
    
    return success(res, { message: "Letter deleted" });
  } catch (error) {
    logger.error("Failed to delete grief letter:", error);
    return badRequest(res, "Failed to delete grief letter");
  }
});

/* =====================================================
 * WEEKLY REFLECTION
 * =====================================================
 */

router.get("/weekly-reflection", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(reflections)
      .where(and(eq(reflections.userId, req.dbUserId), eq(reflections.mode, "weekly-reflection")))
      .orderBy(desc(reflections.createdAt))
      .limit(12);
    
    return success(res, entries);
  } catch (error) {
    logger.error("Failed to fetch weekly reflections:", error);
    return badRequest(res, "Failed to fetch weekly reflections");
  }
});

router.post("/weekly-reflection", requireAuth, async (req, res) => {
  try {
    const { id, answers, weekRange } = req.body;
    
    if (!answers || typeof answers !== "object" || Array.isArray(answers) ||
        Object.keys(answers).length === 0 || Object.values(answers).some(v => typeof v !== "string") ||
        (weekRange !== undefined && typeof weekRange !== "string")) {
      return badRequest(res, "Reflection answers are required");
    }
    
    const entry = await insertOwnedRetry(db, reflections, id, {
        userId: req.dbUserId,
        text: JSON.stringify(answers),
        mode: "weekly-reflection",
        tags: weekRange ? JSON.stringify({ weekRange }) : null,
      });
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    if (error.status) return failWithCode(res, error.status, error.message);
    logger.error("Failed to save weekly reflection:", error);
    return badRequest(res, "Failed to save weekly reflection");
  }
});

/* =====================================================
 * CHALLENGE PROGRESS
 * =====================================================
 */

router.get("/challenge-progress", requireAuth, async (req, res) => {
  try {
    const entries = await db
      .select()
      .from(reflections)
      .where(and(
        eq(reflections.userId, req.dbUserId),
        eq(reflections.mode, "challenge-progress")
      ))
      .orderBy(desc(reflections.createdAt))
      .limit(1);
    
    if (entries.length > 0) {
      try {
        const progress = JSON.parse(entries[0].text);
        if (!progress || typeof progress !== "object" || Array.isArray(progress)) {
          throw new Error("Invalid stored progress");
        }
        return success(res, { progress });
      } catch (parseErr) {
        logger.warn("Stored challenge progress could not be read");
        return failWithCode(res, 500, "Saved progress could not be read; it has not been removed");
      }
    }
    
    return success(res, { progress: {} });
  } catch (error) {
    logger.error("Failed to fetch challenge progress:", error);
    return badRequest(res, "Failed to fetch challenge progress");
  }
});

router.post("/challenge-progress", requireAuth, async (req, res) => {
  try {
    const { id, progress } = req.body;
    
    if (!progress || typeof progress !== "object" || Array.isArray(progress)) {
      return badRequest(res, "Progress data is required");
    }
    
    const entry = await insertOwnedRetry(db, reflections, id, {
        userId: req.dbUserId,
        mode: "challenge-progress",
        text: JSON.stringify(progress),
      });
    
    return res.status(201).json(withCrisisFlag({ ok: true, data: entry }, req.body));
  } catch (error) {
    if (error.status) return failWithCode(res, error.status, error.message);
    logger.error("Failed to save challenge progress:", error);
    return badRequest(res, "Failed to save challenge progress");
  }
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "wellness-tools", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
