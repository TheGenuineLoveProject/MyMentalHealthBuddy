import { requireAuth } from "../middleware/auth.mjs";
import { logger } from "../utils/logger.mjs";
import { logAuditEvent } from "../utils/auditLogger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const SITE_MAP = [
  { group: "Start", links: [
    { href: "/", label: "Home" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/pricing", label: "Pricing" },
    { href: "/account/billing", label: "Account billing" },
    { href: "/onboarding", label: "Onboarding" },
  ]},
  { group: "Daily tools", links: [
    { href: "/chat", label: "AI companion" },
    { href: "/journal", label: "Journal" },
    { href: "/calming-scenes", label: "Calming Scenes" },
    { href: "/peacescape", label: "PeaceScape" },
    { href: "/state", label: "Mood check-in" },
    { href: "/reflect", label: "Daily reflection" },
    { href: "/crisis", label: "Crisis resources" },
  ]},
  { group: "Learn", links: [
    { href: "/learn", label: "Learn hub" },
    { href: "/anxiety", label: "Anxiety topic" },
    { href: "/sleep-guide", label: "Sleep guide" },
    { href: "/breathing", label: "Breathing" },
    { href: "/meditation", label: "Meditation" },
    { href: "/tools", label: "Tools" },
  ]},
  { group: "Owner", links: [
    { href: "/owner", label: "Owner Command Center" },
    { href: "/admin", label: "Admin Command Center" },
    { href: "/admin/health", label: "Health dashboard" },
  ]},
];

export function isOwnerOrAdmin(user) {
  if (!user) return false;
  // Registration does not prove mailbox ownership, so an OWNER_EMAILS match
  // alone cannot open signup and subscription records.
  return user.role === "admin";
}

async function requireOwnerSession(req, res, next) {
  const authorization = req.headers.authorization;
  const accountToken = typeof authorization === "string" && authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (accountToken) {
    try {
      const { verifySessionToken } = await import("../services/sessionBoundary.mjs");
      const user = await verifySessionToken(accountToken);
      if (isOwnerOrAdmin(user) || !(typeof req.headers["x-admin-session"] === "string" && req.headers["x-admin-session"])) {
        req.user = user;
        req.dbUserId = user.id;
        return next();
      }
      // A signed-in non-admin account must not hide a valid administrator session.
    } catch {
      // A leftover account token must not block a valid administrator session.
    }
  }
  const adminSession = req.headers["x-admin-session"];
  if (typeof adminSession === "string" && adminSession) {
    const { requireVerifiedAdministrator } = await import("../middleware/adminAccess.mjs");
    return requireVerifiedAdministrator(req, res, next);
  }
  return requireAuth(req, res, next);
}

async function queryDatabase(text, values) {
  const { pool } = await import("../db/connection.mjs");
  return pool.query(text, values);
}

export function registerOwnerOverview(router, {
  query = queryDatabase,
  now = () => new Date(),
} = {}) {
  router.get("/owner-access", requireOwnerSession, (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!isOwnerOrAdmin(req.user)) {
      return res.status(403).json({ ok: false, error: "Owner access required" });
    }
    return res.json({ ok: true, allowed: true, role: req.user.role || "user" });
  });

  router.get("/owner-overview", requireOwnerSession, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!isOwnerOrAdmin(req.user)) {
      logger.info("[Owner] Command Center denied", { userId: req.user?.id || null });
      return res.status(403).json({ ok: false, error: "Owner access required" });
    }

    await logAuditEvent({
      userId: req.user?.id || req.dbUserId || null,
      action: "owner_command_center_access",
      resourceType: "admin_page",
      resourceId: "/owner",
      req,
    });
    logger.info("[Owner] Command Center accessed", { userId: req.user?.id || req.dbUserId || null });

    try {
      const measuredAt = now();
      const weekAgo = new Date(measuredAt.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const nowIso = measuredAt.toISOString();
      const counts = await query(`
        SELECT
          (SELECT COUNT(*) FROM users) AS "totalUsers",
          (SELECT COUNT(*) FROM users WHERE created_at >= $1) AS "newUsers7d",
          (SELECT COUNT(*) FROM users WHERE subscription_status IN ('pro', 'elite')
            AND (subscription_expires_at IS NULL OR subscription_expires_at > $2)) AS "proUsers",
          (SELECT COUNT(*) FROM users WHERE subscription_status IN ('pro', 'elite')
            AND subscription_expires_at IS NOT NULL
            AND subscription_expires_at > $2
            AND subscription_expires_at <= ($2::timestamptz + interval '8 days')) AS "trialingUsers"
      `, [weekAgo, nowIso]);

      const signups = await query(`
        SELECT email, name, created_at AS "createdAt", COALESCE(subscription_status, 'free') AS "plan"
        FROM users
        ORDER BY created_at DESC
        LIMIT 20
      `);

      const subscriptions = await query(`
        SELECT email, COALESCE(subscription_status, 'free') AS "plan",
               subscription_expires_at AS "expiresAt",
               billing_flag AS "billingFlag",
               CASE WHEN stripe_subscription_id IS NULL THEN false ELSE true END AS "hasStripeSubscription"
        FROM users
        WHERE stripe_subscription_id IS NOT NULL OR subscription_status IN ('pro', 'elite', 'starter')
        ORDER BY updated_at DESC NULLS LAST
        LIMIT 20
      `);

      const emailRows = await query(`
        SELECT action, metadata, created_at AS "createdAt"
        FROM audit_log
        WHERE action IN ('email_welcome', 'email_upgrade')
        ORDER BY created_at DESC
        LIMIT 20
      `);

      let refundUnresolved = [];
      try {
        const refundRows = await query(`
          SELECT resource_id AS "chargeId", metadata, created_at AS "createdAt"
          FROM audit_log
          WHERE action = 'refund_unresolved'
          ORDER BY created_at DESC
          LIMIT 10
        `);
        refundUnresolved = (refundRows.rows || []).map((row) => ({
          chargeId: row.chargeId,
          at: row.createdAt,
        }));
      } catch {
        refundUnresolved = [];
      }

      const lastEmail = { welcome: null, upgrade: null };
      for (const row of emailRows.rows || []) {
        const meta = typeof row.metadata === "string" ? JSON.parse(row.metadata || "{}") : (row.metadata || {});
        const entry = {
          success: Boolean(meta.success),
          errorCode: meta.errorCode || null,
          at: row.createdAt,
        };
        if (row.action === "email_welcome" && !lastEmail.welcome) lastEmail.welcome = entry;
        if (row.action === "email_upgrade" && !lastEmail.upgrade) lastEmail.upgrade = entry;
      }

      let health = { ok: true, database: "up" };
      try {
        await query("SELECT 1 AS ok");
      } catch {
        health = { ok: false, database: "down" };
      }

      const countRow = counts.rows?.[0] || {};
      return res.json({
        ok: true,
        data: {
          measuredAt: nowIso,
          counts: {
            totalUsers: Number(countRow.totalUsers || 0),
            newUsers7d: Number(countRow.newUsers7d || 0),
            proUsers: Number(countRow.proUsers || 0),
            trialingUsers: Number(countRow.trialingUsers || 0),
          },
          recentSignups: (signups.rows || []).map((row) => ({
            email: row.email,
            name: row.name,
            createdAt: row.createdAt,
            plan: row.plan,
          })),
          subscriptions: (subscriptions.rows || []).map((row) => ({
            email: row.email,
            plan: row.plan,
            expiresAt: row.expiresAt,
            billingFlag: row.billingFlag,
            hasStripeSubscription: Boolean(row.hasStripeSubscription),
          })),
          emailStatus: lastEmail,
          refundUnresolved,
          health,
          siteMap: SITE_MAP,
        },
      });
    } catch (error) {
      logger.error("[Owner] Overview unavailable", { ...safeAiRouteError(error, "ADMINOWNEROVERVIEW_FAILED_1") });
      return res.status(503).json({ ok: false, message: "Owner overview unavailable." });
    }
  });
}
