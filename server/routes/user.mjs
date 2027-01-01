import express from "express";
// Use the JWT auth middleware (sets req.dbUserId = decoded.id) instead of
// the Replit-OAuth/Passport one — JWT-signup users have no Passport session,
// so the Replit middleware crashed with "req.isAuthenticated is not a function"
// and stranded the dashboard at "Loading…". The JWT middleware is what every
// other authenticated route in this app already uses (ai.mjs, journal.mjs,
// audit-logs.mjs, leads.mjs, etc.) and it sets exactly the req.dbUserId field
// every handler in this file reads.
import { requireAuth as isAuthenticated } from "../middleware/auth.mjs";
import { requireEducationalAck } from "../educationalAck.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";
import { db } from "../db/connection.mjs";
import { journals, moods, aiMessages, therapySessions, dailyQuests, dailyReflections, communityAffirmations } from "../../shared/schema.mjs";
import { eq, and, gte, desc, count, sql } from "drizzle-orm";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function timeAgo(date) {
  const now = new Date();
  const diff = now - new Date(date);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(date).toLocaleDateString();
}

async function calculateStreak(userId) {
  try {
    const recentMoods = await db
      .select({ date: sql`DATE(${moods.createdAt})` })
      .from(moods)
      .where(eq(moods.userId, userId))
      .orderBy(desc(moods.createdAt))
      .limit(60);

    const recentJournals = await db
      .select({ date: sql`DATE(${journals.createdAt})` })
      .from(journals)
      .where(eq(journals.userId, userId))
      .orderBy(desc(journals.createdAt))
      .limit(60);

    const recentReflections = await db
      .select({ date: sql`DATE(${dailyReflections.createdAt})` })
      .from(dailyReflections)
      .where(eq(dailyReflections.userId, String(userId)))
      .orderBy(desc(dailyReflections.createdAt))
      .limit(60);

    const allDates = new Set();
    recentMoods.forEach(r => allDates.add(r.date?.toISOString?.()?.split("T")[0] || String(r.date)));
    recentJournals.forEach(r => allDates.add(r.date?.toISOString?.()?.split("T")[0] || String(r.date)));
    recentReflections.forEach(r => allDates.add(r.date?.toISOString?.()?.split("T")[0] || String(r.date)));

    if (allDates.size === 0) return 0;

    const sorted = [...allDates].sort().reverse();
    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

    if (sorted[0] !== today && sorted[0] !== yesterday) return 0;

    let streak = 1;
    for (let i = 1; i < sorted.length; i++) {
      const prev = new Date(sorted[i - 1]);
      const curr = new Date(sorted[i]);
      const diffDays = Math.round((prev - curr) / 86400000);
      if (diffDays === 1) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  } catch (err) {
    logger.error("Error calculating streak:", { ...safeAiRouteError(err, "USER_FAILED_1") });
    return 0;
  }
}

router.get("/stats", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const [moodCountResult, journalCountResult, sessionCountResult, reflectionCountResult] = await Promise.all([
      db.select({ count: count() }).from(moods).where(eq(moods.userId, userId)),
      db.select({ count: count() }).from(journals).where(eq(journals.userId, userId)),
      db.select({ count: count() }).from(therapySessions).where(eq(therapySessions.userId, userId)),
      db.select({ count: count() }).from(dailyReflections).where(eq(dailyReflections.userId, String(userId))),
    ]);

    let affirmationCountResult = [{ count: 0 }];
    try {
      affirmationCountResult = await db.select({ count: count() }).from(communityAffirmations).where(sql`${communityAffirmations.userId}::text = ${String(userId)}`);
    } catch (_e) { /* userId may not be valid UUID — gracefully return 0 */ }

    const totalMoods = Number(moodCountResult[0]?.count || 0);
    const totalJournals = Number(journalCountResult[0]?.count || 0);
    const totalSessions = Number(sessionCountResult[0]?.count || 0);
    const totalReflections = Number(reflectionCountResult[0]?.count || 0);
    const totalAffirmations = Number(affirmationCountResult[0]?.count || 0);
    const totalActivities = totalMoods + totalJournals + totalSessions + totalReflections + totalAffirmations;

    const streak = await calculateStreak(userId);

    const now = new Date();
    const monthAgo = new Date(now);
    monthAgo.setMonth(monthAgo.getMonth() - 1);

    const [recentMoodsCount, recentJournalsCount] = await Promise.all([
      db.select({ count: count() }).from(moods).where(and(eq(moods.userId, userId), gte(moods.createdAt, monthAgo))),
      db.select({ count: count() }).from(journals).where(and(eq(journals.userId, userId), gte(journals.createdAt, monthAgo)))
    ]);

    const monthlyActivity = Number(recentMoodsCount[0]?.count || 0) + Number(recentJournalsCount[0]?.count || 0);
    const growthScore = Math.min(100, Math.round((monthlyActivity / 30) * 100));

    const xp = (totalJournals * 15) + (totalMoods * 10) + (totalSessions * 25) + (totalReflections * 20) + (totalAffirmations * 10);
    const level = Math.max(1, Math.floor(xp / 200) + 1);

    return res.json({
      streak: streak === 0 ? "Start today!" : streak === 1 ? "1 day" : `${streak} days`,
      streakCount: streak,
      sessions: String(totalSessions),
      insights: String(totalJournals),
      growthScore: `${growthScore}%`,
      xp,
      level,
      totalMoods,
      totalJournals,
      totalSessions,
      totalReflections,
      totalAffirmations,
      totalActivities
    });
  } catch (error) {
    logger.error("Error fetching user stats:", { ...safeAiRouteError(error, "USER_FAILED_2") });
    return res.status(500).json({ message: "Failed to fetch user stats" });
  }
});

router.get("/activity", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const [recentMoods, recentJournals, recentSessions] = await Promise.all([
      db.select({
        id: moods.id,
        rating: moods.rating,
        emotion: moods.emotion,
        createdAt: moods.createdAt
      })
        .from(moods)
        .where(eq(moods.userId, userId))
        .orderBy(desc(moods.createdAt))
        .limit(5),

      db.select({
        id: journals.id,
        title: journals.title,
        createdAt: journals.createdAt
      })
        .from(journals)
        .where(eq(journals.userId, userId))
        .orderBy(desc(journals.createdAt))
        .limit(5),

      db.select({
        id: therapySessions.id,
        flowType: therapySessions.flowType,
        createdAt: therapySessions.createdAt
      })
        .from(therapySessions)
        .where(eq(therapySessions.userId, userId))
        .orderBy(desc(therapySessions.createdAt))
        .limit(5)
    ]);

    const activities = [];

    recentMoods.forEach(m => {
      activities.push({
        type: "mood",
        title: m.emotion ? `Mood: ${m.emotion}` : `Mood Check-in (${m.rating})`,
        time: timeAgo(m.createdAt),
        xp: 10,
        color: "blush",
        createdAt: m.createdAt
      });
    });

    recentJournals.forEach(j => {
      activities.push({
        type: "journal",
        title: j.title || "Journal Entry",
        time: timeAgo(j.createdAt),
        xp: 15,
        color: "sage",
        createdAt: j.createdAt
      });
    });

    recentSessions.forEach(s => {
      const flowLabel = s.flowType === "general" ? "AI wellness companion chat" : `AI Session: ${s.flowType}`;
      activities.push({
        type: "chat",
        title: flowLabel,
        time: timeAgo(s.createdAt),
        xp: 25,
        color: "gold",
        createdAt: s.createdAt
      });
    });

    activities.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const topActivities = activities.slice(0, 8).map(({ createdAt, ...rest }) => rest);

    return res.json({ activities: topActivities });
  } catch (error) {
    logger.error("Error fetching user activity:", { ...safeAiRouteError(error, "USER_FAILED_3") });
    return res.status(500).json({ message: "Failed to fetch activity" });
  }
});

const CHAT_QUEST_TITLE = "Chat with your AI wellness companion";
const QUEST_TEMPLATES = [
  { questType: "journal", title: "Write a journal entry", description: "Take a few minutes to reflect on your day and write your thoughts.", xp: 15 },
  { questType: "mood", title: "Log your mood", description: "Check in with how you're feeling right now.", xp: 10 },
  { questType: "gratitude", title: "Practice gratitude", description: "Write down three things you're grateful for today.", xp: 10 },
  { questType: "reflection", title: "Self-compassion check-in", description: "Pause and offer yourself some kindness with a reflection.", xp: 10 },
  { questType: "chat", title: CHAT_QUEST_TITLE, description: "Explore your thoughts in a gentle AI-guided conversation.", xp: 25 },
  { questType: "mindfulness", title: "5-minute mindful pause", description: "Take five minutes of quiet stillness or deep breathing.", xp: 10 },
  { questType: "affirmation", title: "Share an affirmation", description: "Post an encouraging affirmation to the community wall.", xp: 10 },
  { questType: "wisdom", title: "Read daily wisdom", description: "Visit the wisdom page and reflect on today's insight.", xp: 10 }
];

function pickDailyQuests(userId, date) {
  const seed = `${userId}-${date}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    const char = seed.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  const shuffled = [...QUEST_TEMPLATES].sort((a, b) => {
    const ha = ((hash * 31 + a.questType.charCodeAt(0)) | 0) % 100;
    const hb = ((hash * 31 + b.questType.charCodeAt(0)) | 0) % 100;
    return ha - hb;
  });
  return shuffled.slice(0, 4);
}

router.get("/tasks", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const today = new Date();
    const todayStart = startOfDay(today);
    const todayEnd = endOfDay(today);

    let todaysQuests = await db
      .select()
      .from(dailyQuests)
      .where(and(
        eq(dailyQuests.userId, userId),
        gte(dailyQuests.createdAt, todayStart)
      ));

    if (todaysQuests.length === 0) {
      const dateStr = today.toISOString().split("T")[0];
      const templates = pickDailyQuests(userId, dateStr);

      const inserts = templates.map(t => ({
        userId,
        questType: t.questType,
        title: t.title,
        description: t.description,
        targetCount: 1,
        currentCount: 0,
        xpReward: t.xp,
        isCompleted: 0,
        expiresAt: todayEnd,
      }));

      todaysQuests = await db.insert(dailyQuests).values(inserts).returning();
    }

    const tasks = todaysQuests.map(q => ({
      id: q.id,
      task: q.questType === "chat" ? CHAT_QUEST_TITLE : q.title,
      description: q.description,
      questType: q.questType,
      done: q.isCompleted === 1,
      xp: q.xpReward
    }));

    return res.json({ tasks });
  } catch (error) {
    logger.error("Error fetching user tasks:", { ...safeAiRouteError(error, "USER_FAILED_4") });
    return res.status(500).json({ message: "Failed to fetch tasks" });
  }
});

router.post("/tasks/:taskId/complete", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const { taskId } = req.params;
    if (!taskId) return res.status(400).json({ message: "Task ID required" });

    const [quest] = await db
      .select()
      .from(dailyQuests)
      .where(and(
        eq(dailyQuests.id, taskId),
        eq(dailyQuests.userId, userId)
      ));

    if (!quest) {
      return res.status(404).json({ message: "Task not found" });
    }

    if (quest.isCompleted === 1) {
      return res.json({ message: "Already completed", xpEarned: 0 });
    }

    const [updated] = await db
      .update(dailyQuests)
      .set({ isCompleted: 1, currentCount: quest.targetCount })
      .where(eq(dailyQuests.id, taskId))
      .returning();

    return res.json({
      message: "Quest completed! Great job.",
      xpEarned: updated.xpReward,
      task: {
        id: updated.id,
        task: updated.title,
        done: true,
        xp: updated.xpReward
      }
    });
  } catch (error) {
    logger.error("Error completing task:", { ...safeAiRouteError(error, "USER_FAILED_5") });
    return res.status(500).json({ message: "Failed to complete task" });
  }
});

/* ================= DAILY REFLECTIONS ================= */

router.get("/reflection/today", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const today = new Date();
    const todayStart = startOfDay(today);
    const todayEnd = endOfDay(today);

    const [reflection] = await db
      .select()
      .from(dailyReflections)
      .where(
        and(
          eq(dailyReflections.userId, String(userId)),
          gte(dailyReflections.createdAt, todayStart),
        )
      )
      .orderBy(desc(dailyReflections.createdAt))
      .limit(1);

    res.json({ reflection: reflection || null, hasReflectedToday: !!reflection });
  } catch (error) {
    logger.error("Error fetching today's reflection:", { ...safeAiRouteError(error, "USER_FAILED_6") });
    res.status(500).json({ message: "Failed to fetch reflection" });
  }
});

router.get("/reflections", isAuthenticated, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const limit = Math.min(parseInt(req.query.limit) || 30, 100);

    const reflections = await db
      .select()
      .from(dailyReflections)
      .where(eq(dailyReflections.userId, String(userId)))
      .orderBy(desc(dailyReflections.createdAt))
      .limit(limit);

    res.json({ reflections });
  } catch (error) {
    logger.error("Error fetching reflections:", { ...safeAiRouteError(error, "USER_FAILED_7") });
    res.status(500).json({ message: "Failed to fetch reflections" });
  }
});

router.post("/reflection", isAuthenticated, requireEducationalAck, async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) return res.status(401).json({ message: "Not authenticated" });

    const { content, mood, gratitude, intention, sharedToCommunity } = req.body;

    if (!content || typeof content !== "string" || content.trim().length < 5) {
      return res.status(400).json({ ok: false, message: "Reflection must be at least 5 characters" });
    }

    if (content.length > 2000) {
      return res.status(400).json({ ok: false, message: "Reflection must be under 2000 characters" });
    }

    const today = new Date();
    const todayStart = startOfDay(today);

    const [existing] = await db
      .select({ id: dailyReflections.id })
      .from(dailyReflections)
      .where(
        and(
          eq(dailyReflections.userId, String(userId)),
          gte(dailyReflections.createdAt, todayStart),
        )
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(dailyReflections)
        .set({
          content: content.trim(),
          mood: mood || null,
          gratitude: gratitude?.trim() || null,
          intention: intention?.trim() || null,
          sharedToCommunity: sharedToCommunity || false,
        })
        .where(eq(dailyReflections.id, existing.id))
        .returning();

      return res.json(withCrisisFlag({ ok: true, reflection: updated, updated: true }, content, mood, gratitude, intention));
    }

    const [reflection] = await db
      .insert(dailyReflections)
      .values({
        userId: String(userId),
        content: content.trim(),
        mood: mood || null,
        gratitude: gratitude?.trim() || null,
        intention: intention?.trim() || null,
        sharedToCommunity: sharedToCommunity || false,
      })
      .returning();

    if (sharedToCommunity && content.trim().length >= 3) {
      try {
        await db.insert(communityAffirmations).values({
          userId: null,
          content: content.trim().slice(0, 280),
          isAnonymous: true,
        });
      } catch (shareErr) {
        logger.error("Auto-share to community failed (non-blocking):", { ...safeAiRouteError(shareErr, "USER_SHARE_FAILED") });
      }
    }

    res.json(withCrisisFlag({ ok: true, reflection, created: true }, content, mood, gratitude, intention));
  } catch (error) {
    logger.error("Error saving reflection:", { ...safeAiRouteError(error, "USER_FAILED_8") });
    res.status(500).json({ ok: false, message: "Failed to save reflection" });
  }
});


const VISIT_KIND = "account:mmhb_visit_count";

function visitCountFromPayload(payload) {
  if (typeof payload === "number" && Number.isSafeInteger(payload) && payload >= 0) return payload;
  if (payload && typeof payload === "object" && Number.isSafeInteger(payload.count) && payload.count >= 0) {
    return payload.count;
  }
  return 0;
}

router.get("/visit-count", isAuthenticated, async (req, res) => {
  try {
    const { pool } = await import("../db/connection.mjs");
    const { rows } = await pool.query(
      "SELECT payload FROM private_history_items WHERE user_id=$1 AND tool_kind=$2 AND deleted_at IS NULL",
      [req.dbUserId, VISIT_KIND],
    );
    return res.json({ ok: true, count: visitCountFromPayload(rows[0]?.payload) });
  } catch (error) {
    logger.warn("Visit count read unavailable", { ...safeAiRouteError(error, "USER_FAILED_9") });
    return res.json({ ok: true, count: 0, persisted: false });
  }
});

router.post("/visit-count", isAuthenticated, async (req, res) => {
  try {
    const { pool } = await import("../db/connection.mjs");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`visit-count:${req.dbUserId}`]);
      const current = await client.query(
        "SELECT id, payload, revision FROM private_history_items WHERE user_id=$1 AND tool_kind=$2 FOR UPDATE",
        [req.dbUserId, VISIT_KIND],
      );
      const next = Math.min(visitCountFromPayload(current.rows[0]?.payload) + 1, Number.MAX_SAFE_INTEGER);
      const payload = JSON.stringify({ count: next });
      if (current.rows[0]) {
        await client.query(
          "UPDATE private_history_items SET payload=$3, revision=revision+1, updated_at=now(), deleted_at=NULL WHERE user_id=$1 AND tool_kind=$2",
          [req.dbUserId, VISIT_KIND, payload],
        );
      } else {
        await client.query(
          "INSERT INTO private_history_items(user_id,tool_kind,payload) VALUES($1,$2,$3)",
          [req.dbUserId, VISIT_KIND, payload],
        );
      }
      await client.query("COMMIT");
      return res.json({ ok: true, count: next });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.warn("Visit count save unavailable", { ...safeAiRouteError(error, "USER_FAILED_10") });
    return res.status(503).json({ ok: false, error: "Visit count unavailable", persisted: false });
  }
});

// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "user", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
