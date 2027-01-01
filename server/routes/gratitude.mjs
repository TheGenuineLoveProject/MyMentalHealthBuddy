import express from "express";
import { db } from "../db/client.mjs";
import { gratitudeEntries, moods, journals } from "../../shared/schema.mjs";
import { eq, desc, gte, and } from "drizzle-orm";
import { logger } from "../utils/logger.mjs";
import { insertOwnedRetry } from "../db/ownedRetry.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();
router.use(requireAuth, (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

router.get("/", async (req, res) => {
  if (!req.dbUserId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const entries = await db
      .select()
      .from(gratitudeEntries)
      .where(eq(gratitudeEntries.userId, req.dbUserId))
      .orderBy(desc(gratitudeEntries.createdAt))
      .limit(50);

    res.json(entries);
  } catch (error) {
    logger.error("Error fetching gratitude entries:", { ...safeAiRouteError(error, "GRATITUDE_FAILED_1") });
    res.status(500).json({ error: "Failed to fetch entries" });
  }
});

router.get("/today", async (req, res) => {
  if (!req.dbUserId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const entries = await db
      .select()
      .from(gratitudeEntries)
      .where(
        and(
          eq(gratitudeEntries.userId, req.dbUserId),
          gte(gratitudeEntries.createdAt, today)
        )
      );

    res.json({ 
      hasEntryToday: entries.length > 0,
      entries 
    });
  } catch (error) {
    logger.error("Error checking today's entry:", { ...safeAiRouteError(error, "GRATITUDE_FAILED_2") });
    res.status(500).json({ error: "Failed to check today's entry" });
  }
});

router.post("/", async (req, res) => {
  if (!req.dbUserId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { id, prompt, response } = req.body;

  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 10000 ||
      typeof response !== "string" || !response.trim() || response.length > 100000) {
    return res.status(400).json({ error: "Prompt and response are required" });
  }

  try {
    const entry = await insertOwnedRetry(db, gratitudeEntries, id, {
        userId: req.dbUserId,
        prompt,
        response,
      });

    res.status(201).json(withCrisisFlag(entry, prompt, response));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    logger.error("Error saving gratitude entry:", { ...safeAiRouteError(error, "GRATITUDE_FAILED_4") });
    res.status(500).json({ error: "Failed to save entry" });
  }
});

router.get("/weekly-summary", async (req, res) => {
  if (!req.dbUserId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const [weeklyGratitude, weeklyMoods, weeklyJournals] = await Promise.all([
      db.select()
        .from(gratitudeEntries)
        .where(
          and(
            eq(gratitudeEntries.userId, req.dbUserId),
            gte(gratitudeEntries.createdAt, weekAgo)
          )
        ),
      db.select()
        .from(moods)
        .where(
          and(
            eq(moods.userId, req.dbUserId),
            gte(moods.createdAt, weekAgo)
          )
        ),
      db.select()
        .from(journals)
        .where(
          and(
            eq(journals.userId, req.dbUserId),
            gte(journals.createdAt, weekAgo)
          )
        )
    ]);

    const emotionCounts = {};
    weeklyMoods.forEach(m => {
      const emotion = m.emotion || "neutral";
      emotionCounts[emotion] = (emotionCounts[emotion] || 0) + 1;
    });

    const dominantEmotion = Object.entries(emotionCounts)
      .sort(([, a], [, b]) => b - a)[0]?.[0] || "balanced";

    const avgMoodScore = weeklyMoods.length > 0
      ? weeklyMoods.reduce((sum, m) => sum + (m.score || 5), 0) / weeklyMoods.length
      : null;

    res.json({
      gratitudeCount: weeklyGratitude.length,
      moodEntryCount: weeklyMoods.length,
      journalCount: weeklyJournals.length,
      dominantEmotion,
      averageMoodScore: avgMoodScore ? Math.round(avgMoodScore * 10) / 10 : null,
      emotionBreakdown: emotionCounts,
      gratitudeThemes: extractThemes(weeklyGratitude),
      journalThemes: extractJournalThemes(weeklyJournals)
    });
  } catch (error) {
    logger.error("Error generating weekly summary:", { ...safeAiRouteError(error, "GRATITUDE_FAILED_5") });
    res.status(500).json({ error: "Failed to generate summary" });
  }
});

function extractThemes(gratitudeEntries) {
  const themes = {
    relationships: 0,
    health: 0,
    nature: 0,
    growth: 0,
    moments: 0,
    self: 0
  };

  const keywords = {
    relationships: ["family", "friend", "love", "partner", "child", "parent", "support", "connection", "people"],
    health: ["health", "body", "energy", "sleep", "exercise", "strength", "alive", "breathing"],
    nature: ["nature", "sun", "weather", "outside", "garden", "tree", "flower", "sky", "walk"],
    growth: ["learn", "grow", "improve", "achieve", "goal", "progress", "better", "skill"],
    moments: ["today", "moment", "day", "morning", "evening", "time", "memory"],
    self: ["myself", "me", "my", "i am", "proud", "grateful for me", "self"]
  };

  gratitudeEntries.forEach(entry => {
    const text = entry.response.toLowerCase();
    Object.entries(keywords).forEach(([theme, words]) => {
      if (words.some(w => text.includes(w))) {
        themes[theme]++;
      }
    });
  });

  return Object.entries(themes)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([theme]) => theme);
}

function extractJournalThemes(journals) {
  const allText = journals.map(j => j.text || "").join(" ").toLowerCase();
  const themes = [];

  if (allText.includes("heal") || allText.includes("recover") || allText.includes("process")) {
    themes.push("healing");
  }
  if (allText.includes("relationship") || allText.includes("connect") || allText.includes("love")) {
    themes.push("relationships");
  }
  if (allText.includes("work") || allText.includes("career") || allText.includes("job")) {
    themes.push("work-life");
  }
  if (allText.includes("anxious") || allText.includes("stress") || allText.includes("worry")) {
    themes.push("managing-anxiety");
  }
  if (allText.includes("hope") || allText.includes("future") || allText.includes("dream")) {
    themes.push("hope");
  }

  return themes.slice(0, 3);
}

export default router;
