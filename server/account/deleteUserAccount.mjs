import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { db, pool } from "../db/connection.mjs";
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

const USER_CONTENT_TABLES = [
  ["journals", "user_id"],
  ["moods", "user_id"],
  ["reflections", "user_id"],
  ["daily_reflections", "user_id"],
  ["states", "user_id"],
  ["ai_messages", "user_id"],
  ["account_conversation_state", "user_id"],
  ["private_history_items", "user_id"],
  ["private_history_operations", "user_id"],
  ["gratitude_entries", "user_id"],
  ["tool_sessions", "user_id"],
];

async function tableExists(table) {
  const result = await pool.query(`SELECT to_regclass($1) AS name`, [`public.${table}`]);
  return Boolean(result.rows[0]?.name);
}

async function deleteWhere(table, column, value) {
  if (!(await tableExists(table))) return;
  await pool.query(`DELETE FROM ${table} WHERE ${column} = $1`, [value]);
}

export async function purgeUserContent(userId, email) {
  for (const [table, column] of USER_CONTENT_TABLES) {
    await deleteWhere(table, column, userId);
  }
  if (email) await deleteWhere("newsletter_subscribers", "email", email);
}

export async function remainingUserContent(userId, email) {
  const leftovers = [];
  for (const [table, column] of USER_CONTENT_TABLES) {
    if (!(await tableExists(table))) continue;
    const result = await pool.query(`SELECT 1 FROM ${table} WHERE ${column} = $1 LIMIT 1`, [userId]);
    if (result.rowCount > 0) leftovers.push(table);
  }
  if (email && (await tableExists("newsletter_subscribers"))) {
    const result = await pool.query(`SELECT 1 FROM newsletter_subscribers WHERE email = $1 LIMIT 1`, [email]);
    if (result.rowCount > 0) leftovers.push("newsletter_subscribers");
  }
  if (await tableExists("users")) {
    const result = await pool.query(
      `SELECT 1 FROM users WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (result.rowCount > 0) leftovers.push("users");
  }
  return leftovers;
}

export async function deleteUserAccount(userId) {
  const userRows = await db
    .select({
      id: users.id,
      email: users.email,
      stripeCustomerId: users.stripeCustomerId,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (userRows.length === 0) {
    await purgeUserContent(userId, null);
    return { deleted: false, userId };
  }

  await cancelStripeSubscriptions(userRows[0].stripeCustomerId);

  for (const entry of DELETE_TABLES) {
    await safeDelete(entry.table, entry.column, userId);
  }

  await safeDelete(userPreferences, "userId", userId);

  // These tables require a user id, so delete the user's rows instead of nulling them.
  await safeDelete(sharedReflections, "userId", userId);
  await safeDelete(blogComments, "userId", userId);
  try {
    await db
      .update(communityAffirmations)
      .set({ userId: null })
      .where(eq(communityAffirmations.userId, userId));
  } catch (err) {
    logger.warn("Account deletion skipped table", { table: "community_affirmations", error: err?.message });
  }

  for (const entry of ANONYMIZE_TABLES) {
    if (["sharedReflections", "blogComments", "communityAffirmations", "blogPosts", "socialPosts", "digitalProducts"].includes(entry.key)) {
      continue;
    }
  }

  deleteUserMemoryFiles(userId);
  await purgeUserContent(userId, userRows[0].email);
  await db.delete(users).where(eq(users.id, userId));
  const leftovers = await remainingUserContent(userId, userRows[0].email);
  if (leftovers.length > 0) {
    throw new Error(`Account deletion left user content in ${leftovers.join(", ")}`);
  }
  return { deleted: true, userId };
}
