/**
 * Email API Routes
 * Handles email operations for The Genuine Love Project
 */

import express from 'express';
import { logger } from '../utils/logger.mjs';
import { 
  sendWelcomeEmail, 
  sendChallengeReminder, 
  sendMilestoneEmail,
  testEmailConnection 
} from '../services/email.mjs';
import { requireAuth, requireAdmin } from '../middleware/auth.mjs';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.mjs';
import { userPreferences } from '../../shared/schema.mjs';
import { readUnsubscribeToken } from '../services/emailUnsubscribe.mjs';
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();

function unsubscribeUnavailable(res) {
  return res.status(503).json({ error: "Unsubscribe is temporarily unavailable. Please try again later." });
}

async function previewUnsubscribe(req, res) {
  try {
    const token = typeof req.query?.token === "string" ? req.query.token : "";
    const userId = readUnsubscribeToken(token);
    if (!userId) return res.status(400).json({ error: "Invalid unsubscribe link." });
    return res.redirect(302, `/email-unsubscribe?token=${encodeURIComponent(token)}`);
  } catch (error) {
    logger.error("Email unsubscribe preview failed", { ...safeAiRouteError(error, "EMAIL_FAILED_1") });
    return unsubscribeUnavailable(res);
  }
}

async function unsubscribeOptionalEmail(req, res) {
  try {
    const userId = readUnsubscribeToken(req.query?.token || req.body?.token);
    if (!userId) return res.status(400).json({ error: "Invalid unsubscribe link." });
    const rows = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const current = rows.find((row) => row?.preferences && typeof row.preferences === "object")?.preferences || {};
    const preferences = {
      ...current,
      marketingEmails: false,
      emailDigest: { ...(current.emailDigest || {}), digestEnabled: false },
    };
    if (rows.length) {
      await db.update(userPreferences).set({ preferences, updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
    } else {
      await db.insert(userPreferences).values({ userId, preferences });
      await db.update(userPreferences).set({ preferences, updatedAt: new Date() }).where(eq(userPreferences.userId, userId));
    }
    return res.json({ ok: true, unsubscribed: true });
  } catch (error) {
    logger.error("Email unsubscribe failed", { ...safeAiRouteError(error, "EMAIL_FAILED_2") });
    if (/signing secret is not configured/i.test(error?.message || "")) return unsubscribeUnavailable(res);
    return res.status(500).json({ error: "Could not update email preferences." });
  }
}

router.get("/unsubscribe", previewUnsubscribe);
router.post("/unsubscribe", express.urlencoded({ extended: false, limit: "16kb" }), unsubscribeOptionalEmail);

router.get('/health', async (req, res) => {
  try {
    const status = await testEmailConnection();
    res.json({
      service: 'email',
      status: status.connected ? 'connected' : 'disconnected',
      fromEmail: status.fromEmail || null,
      error: status.error || null
    });
  } catch (error) {
    logger.error("Email health check failed", { ...safeAiRouteError(error, "EMAIL_FAILED_3") });
    res.status(500).json({
      service: 'email',
      status: 'error',
      error: error.message
    });
  }
});

router.post('/welcome', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { email, name } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    
    const result = await sendWelcomeEmail(email, name);
    
    if (result.success) {
      res.json({ message: 'Welcome email sent', id: result.id });
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    logger.error("Welcome email failed", { ...safeAiRouteError(error, "EMAIL_FAILED_5") });
    res.status(500).json({ error: "Failed to send welcome email" });
  }
});

router.post('/challenge-reminder', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { email, name, day } = req.body;
    
    if (!email || !day) {
      return res.status(400).json({ error: 'Email and day are required' });
    }
    
    const result = await sendChallengeReminder(email, name, day);
    
    if (result.skipped && result.success) {
      res.json({ message: 'Optional emails are off', skipped: true });
    } else if (result.success) {
      res.json({ message: 'Challenge reminder sent', id: result.id });
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    logger.error("Challenge reminder email failed", { ...safeAiRouteError(error, "EMAIL_FAILED_6") });
    res.status(500).json({ error: "Failed to send challenge reminder" });
  }
});

router.post('/milestone', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { email, name, milestone } = req.body;
    
    if (!email || !milestone) {
      return res.status(400).json({ error: 'Email and milestone are required' });
    }
    
    const result = await sendMilestoneEmail(email, name, milestone);
    
    if (result.skipped && result.success) {
      res.json({ message: 'Optional emails are off', skipped: true });
    } else if (result.success) {
      res.json({ message: 'Milestone email sent', id: result.id });
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    logger.error("Milestone email failed", { ...safeAiRouteError(error, "EMAIL_FAILED_7") });
    res.status(500).json({ error: "Failed to send milestone email" });
  }
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "email", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
