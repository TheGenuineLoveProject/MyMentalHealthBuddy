import fs from "node:fs";
import path from "node:path";
import { lt } from "drizzle-orm";
import { db } from "../db/connection.mjs";
import { aiMessages, analyticsEvents } from "../../shared/schema.mjs";
import { logger } from "../utils/logger.mjs";

const CHAT_RETENTION_DAYS = 90;
const ANALYTICS_RETENTION_DAYS = 365;
const INTERVAL_MS = 6 * 60 * 60 * 1000;

export async function purgeExpiredChatHistory(now = new Date()) {
  const cutoff = new Date(now.getTime() - CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const result = await db.delete(aiMessages).where(lt(aiMessages.createdAt, cutoff));
  return result;
}

export async function purgeExpiredAnalytics(now = new Date()) {
  const cutoff = new Date(now.getTime() - ANALYTICS_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const result = await db.delete(analyticsEvents).where(lt(analyticsEvents.createdAt, cutoff));
  return result;
}

function purgeExpiredMemoryFiles(now = new Date()) {
  const cutoff = now.getTime() - CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const dirs = ["data/memory", "data/memory-summary", "data/memory-profile"];
  for (const dir of dirs) {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs)) {
      const file = path.join(abs, name);
      try {
        const stat = fs.statSync(file);
        if (stat.isFile() && stat.mtimeMs < cutoff) fs.unlinkSync(file);
      } catch (err) {
        logger.warn("Memory retention skip", { file, error: err?.message });
      }
    }
  }
}

export async function runRetentionJobs() {
  try {
    await purgeExpiredChatHistory();
    await purgeExpiredAnalytics();
    purgeExpiredMemoryFiles();
    logger.info("Retention jobs completed", {
      chatDays: CHAT_RETENTION_DAYS,
      analyticsDays: ANALYTICS_RETENTION_DAYS,
    });
  } catch (err) {
    logger.warn("Retention jobs skipped", { error: err?.message || String(err) });
  }
}

export function startRetentionJobs() {
  setImmediate(() => {
    runRetentionJobs().catch(() => {});
  });
  const timer = setInterval(() => {
    runRetentionJobs().catch(() => {});
  }, INTERVAL_MS);
  timer.unref?.();
  return timer;
}
