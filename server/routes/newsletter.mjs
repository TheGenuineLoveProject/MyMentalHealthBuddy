import { Router } from 'express';
import { z } from 'zod';
import { eq } from "drizzle-orm";
import { db } from "../db/connection.mjs";
import { leads } from "../db/schema.mjs";
import { analyticsEvents, newsletterSubscribers } from "../../shared/schema.mjs";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = Router();

const rateLimitStore = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 5;

function rateLimit(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateLimitStore.get(ip);

  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(ip, { windowStart: now, count: 1 });
    return next();
  }

  entry.count++;
  if (entry.count > RATE_LIMIT_MAX) {
    return res.status(429).json({
      ok: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again in a moment.'
      }
    });
  }

  return next();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS * 5) {
      rateLimitStore.delete(key);
    }
  }
}, RATE_LIMIT_WINDOW_MS * 5).unref();

const subscribeSchema = z.object({
  email: z.string().email('Invalid email address'),
  consent: z.literal(true),
});

router.post('/subscribe', rateLimit, async (req, res) => {
  try {
    const { mailingConfigured } = await import("./leads.mjs");
    if (!mailingConfigured()) {
      return res.status(503).json({ ok: false, error: { code: "UNAVAILABLE", message: "Email signup is not available." } });
    }
    const parsed = subscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: { code: "CONSENT_REQUIRED", message: "Please agree to receive updates." } });
    }
    const { email } = parsed.data;
    
    logger.info("[Newsletter] Subscription request", { email: `${email.substring(0, 3)}***@***` });

    const normalizedEmail = email.toLowerCase().trim();

    const existing = await db
      .select({ id: leads.id })
      .from(leads)
      .where(eq(leads.email, normalizedEmail))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(leads).values({
        email: normalizedEmail,
        source: req.body.source || "newsletter-subscribe",
        consent: true,
        interests: JSON.stringify([]),
      });
    }

    const crypto = await import("crypto");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS confirm_token varchar(64)`);
    await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS confirm_sent_at timestamp`);
    await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS unsubscribe_token varchar(64)`);
    await db.execute(sql`ALTER TABLE leads ADD COLUMN IF NOT EXISTS status varchar(20) DEFAULT 'pending'`);
    const confirmToken = crypto.randomBytes(24).toString("hex");
    const unsubscribeToken = crypto.randomBytes(24).toString("hex");
    await db.execute(sql`
      UPDATE leads
      SET consent = true,
          confirm_token = ${confirmToken},
          confirm_sent_at = NOW(),
          unsubscribe_token = ${unsubscribeToken},
          status = 'pending',
          updated_at = NOW()
      WHERE email = ${normalizedEmail}
    `);
    const { sendTransactionalEmail } = await import("../utils/email.mjs");
    const origin = (process.env.APP_BASE_URL || "https://mymentalhealthbuddy.com").replace(/\/$/, "");
    try {
      await sendTransactionalEmail({
        to: normalizedEmail,
        subject: "Confirm your Healing Library Starter Guide",
        html: `<p>Please confirm your email.</p><p><a href="${origin}/api/leads/confirm?token=${confirmToken}">Confirm subscription</a></p><p>${process.env.MAILING_ADDRESS}</p>`,
      });
    } catch (error) {
      logger.warn("[Newsletter] Confirmation email was not sent", { ...safeAiRouteError(error, "NEWSLETTER_FAILED_1") });
    }

    db.insert(analyticsEvents).values({
      eventName: "newsletter_signup_success",
      eventCategory: "newsletter",
      path: req.body.source || "/newsletter",
      meta: {},
      privacyLevel: "minimal",
    }).catch(() => {});

    res.json({ 
      ok: true, 
      message: 'Check your email to confirm your subscription.' 
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.issues[0]?.message || 'Invalid input'
        }
      });
    }
    
    logger.error("[Newsletter] Error", { ...safeAiRouteError(error, "NEWSLETTER_FAILED_2") });
    res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to process subscription'
      }
    });
  }
});

router.post('/unsubscribe', rateLimit, async (req, res) => {
  try {
    const { email } = subscribeSchema.parse(req.body);

    logger.info("[Newsletter] Unsubscribe request", { email: `${email.substring(0, 3)}***@***` });

    const normalizedEmail = email.toLowerCase().trim();

    const existing = await db
      .select({ id: leads.id })
      .from(leads)
      .where(eq(leads.email, normalizedEmail))
      .limit(1);

    if (existing.length === 0) {
      return res.json({
        ok: true,
        message: 'If this email was subscribed, it has been removed. Thank you.'
      });
    }

    await db.delete(leads).where(eq(leads.email, normalizedEmail));

    try {
      await db.update(newsletterSubscribers)
        .set({ status: "unsubscribed" })
        .where(eq(newsletterSubscribers.email, normalizedEmail));
    } catch {}

    db.insert(analyticsEvents).values({
      eventName: "newsletter_unsubscribe",
      eventCategory: "newsletter",
      path: "/newsletter/unsubscribe",
      meta: {},
      privacyLevel: "minimal",
    }).catch(() => {});

    res.json({
      ok: true,
      message: 'You have been unsubscribed. We respect your choice. Take care.'
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.issues[0]?.message || 'Invalid input'
        }
      });
    }

    logger.error("[Newsletter] Unsubscribe error", { ...safeAiRouteError(error, "NEWSLETTER_FAILED_3") });
    res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to process request'
      }
    });
  }
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "newsletter", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
