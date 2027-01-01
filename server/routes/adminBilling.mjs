/**
 * Admin Billing Routes (P128)
 * Read-only billing information for admins
 */

import { Router } from 'express';
import { sql } from 'drizzle-orm';
import db from '../db/client.mjs';
import { logger } from '../utils/logger.mjs';
import { success, unauthorized, forbidden, serverError } from '../utils/responses.mjs';
import { requireAdmin } from '../middleware/auth.mjs';
import { boundedBillingRead, billingUnavailable } from '../utils/billingRead.mjs';
import { pool } from '../db/client.mjs';
import { sendPriceChangeNotice } from '../services/email.mjs';
import { notifySubscribersBeforePriceChange } from '../billing/priceChangeNotice.mjs';
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const read = query => boundedBillingRead(db, query);

const router = Router();

// Apply admin check to all routes
router.use(requireAdmin);
router.use(async (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    const result = await read(sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'subscriptions'
    `);
    const columns = new Set(result.rows.map(row => row.column_name));
    const required = ["id","user_id","tier","status","current_period_start",
      "current_period_end","cancel_at_period_end","created_at","updated_at"];
    if (required.some(name => !columns.has(name))) {
      return res.status(503).json({ok:false,code:"BILLING_SCHEMA_UNAVAILABLE",
        message:"Subscription reporting is unavailable: the local billing schema is incomplete. No revenue has been calculated."});
    }
    return next();
  } catch {
    return res.status(503).json({ok:false,code:"BILLING_DATA_UNAVAILABLE",
      message:"Subscription reporting is temporarily unavailable. Please retry."});
  }
});

// P128: Get billing overview stats
router.get('/overview', async (req, res) => {
  try {
    // Total subscriptions
    const totalResult = await read(sql`
      SELECT COUNT(*) as count FROM subscriptions
    `);
    const totalSubscriptions = parseInt(totalResult.rows?.[0]?.count || 0);

    // Active subscriptions
    const activeResult = await read(sql`
      SELECT COUNT(*) as count FROM subscriptions 
      WHERE status IN ('active', 'trialing')
    `);
    const activeSubscriptions = parseInt(activeResult.rows?.[0]?.count || 0);

    // Calculate MRR (simplified - just count active at assumed price)
    const mrrResult = await read(sql`
      SELECT tier, COUNT(*) as count FROM subscriptions 
      WHERE status = 'active'
      GROUP BY tier
    `);
    
    // Tier counts do not establish billed prices, discounts, currency or interval.
    const mrr = null;

    // Churn rate (simplified - canceled in last 30 days / total)
    const churnResult = await read(sql`
      SELECT COUNT(*) as count FROM subscriptions 
      WHERE status = 'canceled' 
      AND updated_at > NOW() - INTERVAL '30 days'
    `);
    const churned = parseInt(churnResult.rows?.[0]?.count || 0);
    // Current total is not the beginning-of-period population required for churn.
    const churnRate = null;

    return success(res, {
      totalSubscriptions,
      activeSubscriptions,
      mrr,
      churnRate,
      financialMetricsStatus: "unavailable",
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    logger.error('Admin billing overview error', { ...safeAiRouteError(err, "ADMINBILLING_FAILED_1") });
    return billingUnavailable(res);
  }
});

// P128: Get subscription list (read-only)
router.get('/subscriptions', async (req, res) => {
  try {
    const result = await read(sql`
      SELECT 
        s.id,
        s.user_id as "userId",
        u.email as "userEmail",
        s.tier,
        s.status,
        s.current_period_start as "currentPeriodStart",
        s.current_period_end as "currentPeriodEnd",
        s.cancel_at_period_end as "cancelAtPeriodEnd",
        s.created_at as "createdAt",
        s.updated_at as "updatedAt"
      FROM subscriptions s
      LEFT JOIN users u ON s.user_id = u.id
      ORDER BY s.created_at DESC
      LIMIT 50
    `);

    // Redact sensitive info for read-only view
    const subscriptions = result.rows?.map(s => ({
      id: s.id,
      userId: s.userId ? `${s.userId.substring(0, 8)}...` : null,
      userEmail: s.userEmail ? `${s.userEmail.substring(0, 3)}***@***` : null,
      tier: s.tier,
      status: s.status,
      currentPeriodStart: s.currentPeriodStart,
      currentPeriodEnd: s.currentPeriodEnd,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      createdAt: s.createdAt,
    })) || [];

    return success(res, { subscriptions });
  } catch (err) {
    logger.error('Admin subscriptions fetch error', { ...safeAiRouteError(err, "ADMINBILLING_FAILED_2") });
    return res.status(503).json({ok:false,message:"Subscription reporting is temporarily unavailable. Please retry."});
  }
});

// P128: Get plan distribution
router.get('/plan-distribution', async (req, res) => {
  try {
    const result = await read(sql`
      SELECT tier, status, COUNT(*) as count 
      FROM subscriptions 
      GROUP BY tier, status
      ORDER BY tier, status
    `);

    return success(res, { distribution: result.rows || [] });
  } catch (err) {
    logger.error('Plan distribution error', { ...safeAiRouteError(err, "ADMINBILLING_FAILED_3") });
    return billingUnavailable(res);
  }
});


router.post("/price-change-notice", async (req, res) => {
  try {
    const { currentPrice, newPrice, effectiveDate, priceId } = req.body || {};
    const result = await notifySubscribersBeforePriceChange({
      pool,
      sendNotice: sendPriceChangeNotice,
      currentPrice,
      newPrice,
      effectiveDate,
      priceId,
    });
    return success(res, { sent: result.sent.length, notice: result.notice });
  } catch (err) {
    logger.error("Price-change notice failed", { ...safeAiRouteError(err, "ADMINBILLING_FAILED_4") });
    return serverError(res, "Price-change notice failed");
  }
});

// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "adminBilling", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
