import express from "express";
import { db } from "../db/connection.mjs";
import { userProgress, dailyQuests, toolSessions } from "../../shared/schema.mjs";
import { eq, and, gte, sql } from "drizzle-orm";
import { authGuard } from "../middleware/auth.mjs";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";

import {
  isPreviousUtcDay,
  isSameUtcDay,
  withUserProgressLock,
} from "../services/userProgressLock.mjs";

const router = express.Router();

const XP_PER_LEVEL = 500;
const BASE_TOOL_XP = 25;

const QUEST_TEMPLATES = [
  { type: "breathing", title: "Breathe Deep", description: "Complete 1 breathing exercise", target: 1, xp: 50 },
  { type: "meditation", title: "Inner Peace", description: "Complete a meditation session", target: 1, xp: 75 },
  { type: "journal", title: "Express Yourself", description: "Write a journal entry", target: 1, xp: 50 },
  { type: "mood", title: "Check In", description: "Log your mood", target: 1, xp: 40 },
  { type: "any_tool", title: "Wellness Explorer", description: "Use any 3 wellness tools", target: 3, xp: 100 },
  { type: "streak", title: "Consistency King", description: "Maintain your streak today", target: 1, xp: 60 },
];

router.use(authGuard);

function calculateLevel(totalXp) {
  let level = 1;
  let xpNeeded = XP_PER_LEVEL;
  let accumulatedXp = 0;
  
  while (accumulatedXp + xpNeeded <= totalXp) {
    accumulatedXp += xpNeeded;
    level++;
    xpNeeded = XP_PER_LEVEL * level;
  }
  
  return level;
}

router.get("/progress", async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    const progress = await withUserProgressLock(
      userId,
      async (tx) => {
        const [existing] = await tx
          .select()
          .from(userProgress)
          .where(eq(userProgress.userId, userId))
          .limit(1);

        if (existing) {
          return existing;
        }

        const [created] = await tx
          .insert(userProgress)
          .values({
            userId,
            totalXp: 0,
            level: 1,
            currentStreak: 0,
            longestStreak: 0,
            toolsUsedToday: 0,
            totalToolsUsed: 0,
            totalSessionMinutes: 0,
          })
          .returning();

        return created;
      },
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [todayStats] = await db
      .select({
        toolsUsed: sql`count(*)`,
        xpEarned: sql`coalesce(sum(${toolSessions.xpEarned}), 0)`,
      })
      .from(toolSessions)
      .where(and(
        eq(toolSessions.userId, userId),
        gte(toolSessions.completedAt, today)
      ));

    res.json({
      ...progress,
      todayStats: {
        toolsUsed: Number(todayStats?.toolsUsed || 0),
        xpEarned: Number(todayStats?.xpEarned || 0),
      },
    });
  } catch (error) {
    logger.error("Error fetching progress", { ...safeAiRouteError(error, "GAMIFICATION_FAILED_1"), userId: req.dbUserId });
    res.status(500).json({ ok: false, error: "Failed to fetch progress" });
  }
});

router.post("/record-session", async (req, res) => {
  try {
    const userId = req.dbUserId;
    const {
      toolName,
      durationSeconds = 60,
      metadata,
    } = req.body;

    if (!userId || !toolName) {
      return res.status(400).json({
        ok: false,
        error: "Missing required fields",
      });
    }

    const normalizedDuration = Number(durationSeconds);

    if (
      !Number.isFinite(normalizedDuration) ||
      !Number.isInteger(normalizedDuration) ||
      normalizedDuration < 0 ||
      normalizedDuration > 86_400
    ) {
      return res.status(400).json({
        ok: false,
        error:
          "durationSeconds must be a whole number from 0 to 86400",
      });
    }

    if (
      typeof toolName !== "string" ||
      toolName.trim().length === 0 ||
      toolName.trim().length > 100
    ) {
      return res.status(400).json({
        ok: false,
        error: "toolName must be between 1 and 100 characters",
      });
    }

    const normalizedToolName = toolName.trim();

    const timeBonus =
      Math.floor(normalizedDuration / 60) * 5;

    const xpEarned = BASE_TOOL_XP + timeBonus;
    const sessionMinutes = Math.ceil(normalizedDuration / 60);

    const result = await withUserProgressLock(
      userId,
      async (tx) => {
        const now = new Date();

        await tx.insert(toolSessions).values({
          userId,
          toolName: normalizedToolName,
          durationSeconds: normalizedDuration,
          xpEarned,
          metadata: metadata || null,
        });

        const [progress] = await tx
          .select()
          .from(userProgress)
          .where(eq(userProgress.userId, userId))
          .limit(1);

        if (!progress) {
          const [created] = await tx
            .insert(userProgress)
            .values({
              userId,
              totalXp: xpEarned,
              level: 1,
              currentStreak: 1,
              longestStreak: 1,
              toolsUsedToday: 1,
              totalToolsUsed: 1,
              totalSessionMinutes: sessionMinutes,
              lastActivityDate: now,
            })
            .returning();

          return {
            ok: true,
            xpEarned,
            newTotalXp: created.totalXp,
            leveledUp: false,
            newLevel: created.level,
            currentStreak: created.currentStreak,
          };
        }

        const newTotalXp =
          (progress.totalXp || 0) + xpEarned;

        const newLevel = calculateLevel(newTotalXp);
        const leveledUp = newLevel > progress.level;
        const sameDay = isSameUtcDay(
          progress.lastActivityDate,
          now,
        );

        let newStreak = progress.currentStreak || 0;

        if (!sameDay) {
          newStreak = isPreviousUtcDay(
            progress.lastActivityDate,
            now,
          )
            ? newStreak + 1
            : 1;
        }

        const nextToolsToday = sameDay
          ? (progress.toolsUsedToday || 0) + 1
          : 1;

        const [updated] = await tx
          .update(userProgress)
          .set({
            totalXp: newTotalXp,
            level: newLevel,
            currentStreak: newStreak,
            longestStreak: Math.max(
              progress.longestStreak || 0,
              newStreak,
            ),
            toolsUsedToday: nextToolsToday,
            totalToolsUsed:
              (progress.totalToolsUsed || 0) + 1,
            totalSessionMinutes:
              (progress.totalSessionMinutes || 0) +
              sessionMinutes,
            lastActivityDate: now,
            updatedAt: now,
          })
          .where(eq(userProgress.userId, userId))
          .returning();

        return {
          ok: true,
          xpEarned,
          newTotalXp: updated.totalXp,
          leveledUp,
          newLevel: updated.level,
          currentStreak: updated.currentStreak,
        };
      },
    );

    return res.json(result);
  } catch (error) {
    logger.error("Error recording session", {
      ...safeAiRouteError(error, "GAMIFICATION_FAILED_2"),
      userId: req.dbUserId,
    });

    return res.status(500).json({
      ok: false,
      error: "Failed to record session",
    });
  }
});

router.get("/quests", async (req, res) => {
  try {
    const userId = req.dbUserId;
    if (!userId) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let quests = await db
      .select()
      .from(dailyQuests)
      .where(and(
        eq(dailyQuests.userId, userId),
        gte(dailyQuests.expiresAt, today)
      ));

    if (quests.length === 0) {
      const selectedQuests = QUEST_TEMPLATES
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);

      const newQuests = await Promise.all(
        selectedQuests.map(async (template) => {
          const [quest] = await db
            .insert(dailyQuests)
            .values({
              userId,
              questType: template.type,
              title: template.title,
              description: template.description,
              targetCount: template.target,
              currentCount: 0,
              xpReward: template.xp,
              isCompleted: 0,
              expiresAt: tomorrow,
            })
            .returning();
          return quest;
        })
      );

      quests = newQuests;
    }

    res.json({ ok: true, quests });
  } catch (error) {
    logger.error("Error fetching quests", { ...safeAiRouteError(error, "GAMIFICATION_FAILED_3"), userId: req.dbUserId });
    res.status(500).json({ ok: false, error: "Failed to fetch quests" });
  }
});

router.post("/complete-quest", async (req, res) => {
  try {
    const userId = req.dbUserId;
    const { questId } = req.body || {};

    if (!userId || !questId) {
      return res.status(400).json({
        ok: false,
        error: "Missing required fields",
      });
    }

    const result = await withUserProgressLock(
      userId,
      async (tx) => {
        const [quest] = await tx
          .select()
          .from(dailyQuests)
          .where(and(
            eq(dailyQuests.id, questId),
            eq(dailyQuests.userId, userId),
          ))
          .limit(1);

        if (!quest) {
          return {
            status: 404,
            body: {
              ok: false,
              error: "Quest not found",
            },
          };
        }

        if (quest.isCompleted) {
          return {
            status: 200,
            body: {
              ok: true,
              alreadyCompleted: true,
              xpReward: 0,
              message: "Quest already completed",
            },
          };
        }

        const [completedQuest] = await tx
          .update(dailyQuests)
          .set({
            currentCount: quest.targetCount,
            isCompleted: 1,
          })
          .where(and(
            eq(dailyQuests.id, questId),
            eq(dailyQuests.userId, userId),
            eq(dailyQuests.isCompleted, 0),
          ))
          .returning();

        if (!completedQuest) {
          return {
            status: 200,
            body: {
              ok: true,
              alreadyCompleted: true,
              xpReward: 0,
              message: "Quest already completed",
            },
          };
        }

        const [progress] = await tx
          .select()
          .from(userProgress)
          .where(eq(userProgress.userId, userId))
          .limit(1);

        let newTotalXp = quest.xpReward;
        let newLevel = calculateLevel(newTotalXp);

        if (progress) {
          newTotalXp =
            (progress.totalXp || 0) + quest.xpReward;

          newLevel = calculateLevel(newTotalXp);

          await tx
            .update(userProgress)
            .set({
              totalXp: newTotalXp,
              level: newLevel,
              updatedAt: new Date(),
            })
            .where(eq(userProgress.userId, userId));
        } else {
          await tx
            .insert(userProgress)
            .values({
              userId,
              totalXp: newTotalXp,
              level: newLevel,
              currentStreak: 0,
              longestStreak: 0,
              toolsUsedToday: 0,
              totalToolsUsed: 0,
              totalSessionMinutes: 0,
            });
        }

        return {
          status: 200,
          body: {
            ok: true,
            xpReward: quest.xpReward,
            newTotalXp,
            newLevel,
          },
        };
      },
    );

    return res.status(result.status).json(result.body);
  } catch (error) {
    logger.error("Error completing quest", {
      ...safeAiRouteError(error, "GAMIFICATION_FAILED_4"),
      userId: req.dbUserId,
    });

    return res.status(500).json({
      ok: false,
      error: "Failed to complete quest",
    });
  }
});

router.get("/leaderboard", async (req, res) => {
  try {
    const leaderboard = await db
      .select({
        level: userProgress.level,
        totalXp: userProgress.totalXp,
        currentStreak: userProgress.currentStreak,
      })
      .from(userProgress)
      .orderBy(sql`${userProgress.totalXp} DESC`)
      .limit(10);

    res.json({ ok: true, leaderboard });
  } catch (error) {
    logger.error("Error fetching leaderboard", { ...safeAiRouteError(error, "GAMIFICATION_FAILED_5") });
    res.status(500).json({ ok: false, error: "Failed to fetch leaderboard" });
  }
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "gamification", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
