import { eq } from "drizzle-orm";
import { db } from "../db/connection.mjs";
import { logger } from "../utils/logger.mjs";
import {
  DELETE_TABLES,
  ANONYMIZE_TABLES,
} from "./userOwnedDataRegistry.mjs";
import { users, userPreferences } from "../../shared/schema.mjs";

async function safeDelete(table, column, userId) {
  try {
    await db.delete(table).where(eq(table[column], userId));
  } catch (err) {
    logger.warn("Account deletion skipped table", {
      table: table?.[Symbol.for("drizzle:Name")] || "unknown",
      error: err?.message,
    });
  }
}

async function safeAnonymize(entry, userId) {
  try {
    if (entry.key === "blogPosts" || entry.key === "socialPosts" || entry.key === "digitalProducts") {
      return;
    }
    await db
      .update(entry.table)
      .set({ [entry.column]: null })
      .where(eq(entry.table[entry.column], userId));
  } catch (err) {
    logger.warn("Account anonymize skipped table", {
      key: entry.key,
      error: err?.message,
    });
  }
}

export async function deleteUserAccount(userId) {
  for (const entry of DELETE_TABLES) {
    await safeDelete(entry.table, entry.column, userId);
  }

  await safeDelete(userPreferences, "userId", userId);

  for (const entry of ANONYMIZE_TABLES) {
    await safeAnonymize(entry, userId);
  }

  await db.delete(users).where(eq(users.id, userId));
  return { deleted: true, userId };
}
