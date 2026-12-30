import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "../db/connection.mjs";
import { logger } from "../utils/logger.mjs";
import {
  DELETE_TABLES,
  ANONYMIZE_TABLES,
} from "./userOwnedDataRegistry.mjs";
import {
  users,
  userPreferences,
  sharedReflections,
  blogComments,
  communityAffirmations,
} from "../../shared/schema.mjs";

function safeUserFileId(userId) {
  return String(userId || "anonymous")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 100) || "anonymous";
}

function deleteUserMemoryFiles(userId) {
  const safeId = safeUserFileId(userId);
  const files = [
    path.resolve("data/memory", `${safeId}.json`),
    path.resolve("data/memory-summary", `${safeId}.txt`),
    path.resolve("data/memory-profile", `${safeId}.json`),
  ];
  for (const file of files) {
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch (err) {
      logger.warn("Account memory file delete failed", { file, error: err?.message });
      throw err;
    }
  }
}

async function cancelStripeSubscriptions(stripeCustomerId) {
  if (!stripeCustomerId || !process.env.STRIPE_SECRET_KEY) return;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });
  const subscriptions = await stripe.subscriptions.list({
    customer: stripeCustomerId,
    status: "all",
    limit: 100,
  });
  for (const subscription of subscriptions.data) {
    if (["active", "trialing", "past_due", "unpaid"].includes(subscription.status)) {
      await stripe.subscriptions.cancel(subscription.id);
    }
  }
}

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

export async function deleteUserAccount(userId) {
  const userRows = await db
    .select({
      id: users.id,
      stripeCustomerId: users.stripeCustomerId,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (userRows.length === 0) {
    return { deleted: false, userId };
  }

  await cancelStripeSubscriptions(userRows[0].stripeCustomerId);

  for (const entry of DELETE_TABLES) {
    await safeDelete(entry.table, entry.column, userId);
  }

  await safeDelete(userPreferences, "userId", userId);

  // These tables require a user id, so delete the user's rows instead of nulling them.
  await db.delete(sharedReflections).where(eq(sharedReflections.userId, userId));
  await db.delete(blogComments).where(eq(blogComments.userId, userId));
  await db
    .update(communityAffirmations)
    .set({ userId: null })
    .where(eq(communityAffirmations.userId, userId));

  for (const entry of ANONYMIZE_TABLES) {
    if (["sharedReflections", "blogComments", "communityAffirmations", "blogPosts", "socialPosts", "digitalProducts"].includes(entry.key)) {
      continue;
    }
  }

  deleteUserMemoryFiles(userId);
  await db.delete(users).where(eq(users.id, userId));
  return { deleted: true, userId };
}
