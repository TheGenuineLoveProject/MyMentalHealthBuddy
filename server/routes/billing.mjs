import express from "express";
import crypto from "crypto";
import { sql } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.mjs";
import db from "../db/client.mjs";
import { ok, badRequest, serverError, unauthorized } from "../utils/response.mjs";
import { logger } from "../utils/logger.mjs";
import { increment } from "../utils/metrics.mjs";
import { getStripe } from "../lib/stripeClient.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();
const stripe = getStripe();

// Retain legacy plan metadata for existing subscribers, not new purchases.
const PLANS = {
  free: { name: "Free", priceId: null, mode: null, features: ["mood_tracking", "journaling", "daily_reflection", "community_wall", "crisis_support", "daily_wisdom"] },
  starter: { name: "Starter", priceId: process.env.STRIPE_PRICE_STARTER, mode: "payment", features: ["mood_tracking", "journaling", "daily_reflection", "community_wall", "crisis_support", "daily_wisdom", "extended_ai_chat", "journal_insights", "guided_reflections"] },
  pro: { name: "Pro", priceId: process.env.STRIPE_PRICE_PRO_MONTHLY || process.env.STRIPE_PRICE_PRO, mode: "subscription", features: ["mood_tracking", "journaling", "daily_reflection", "community_wall", "crisis_support", "daily_wisdom", "unlimited_ai_chat"] },
  elite: { name: "Elite", priceId: process.env.STRIPE_PRICE_ELITE, mode: "subscription", features: ["unlimited_ai_chat", "advanced_insights", "healing_journeys", "content_studio", "progress_analytics", "priority_support", "voice_affirmations", "early_access", "elite_community"] },
};

const PUBLIC_PLANS = { free: PLANS.free, starter: PLANS.starter, pro: PLANS.pro, elite: PLANS.elite };

// Starter and Elite checkout stay behind kill switches. Each opens only when the
// matching secret is exactly "true". Yearly checkout stays closed.
function eliteCheckoutEnabled() {
  return process.env.ELITE_CHECKOUT_ENABLED === "true";
}

// Abandoned-checkout recovery stays off unless CHECKOUT_RECOVERY_ENABLED is exactly "true".
// Step 1 only: Stripe recovery URL + promo-consent collection. No recovery emails.
function checkoutRecoveryEnabled() {
  return process.env.CHECKOUT_RECOVERY_ENABLED === "true";
}

function proCheckoutRecoveryParams(plan, interval) {
  if (!checkoutRecoveryEnabled()) return {};
  if (plan !== "pro") return {};
  if (interval !== "monthly" && interval !== "yearly") return {};
  return {
    after_expiration: { recovery: { enabled: true } },
    consent_collection: { promotions: "auto" },
  };
}

const ELITE_MONTHLY_PRICE_ID = process.env.STRIPE_PRICE_ELITE_MONTHLY || process.env.STRIPE_PRICE_ELITE || null;
const ELITE_PRICE_IDS = new Set(
  [process.env.STRIPE_PRICE_ELITE, process.env.STRIPE_PRICE_ELITE_MONTHLY, process.env.STRIPE_PRICE_ELITE_YEARLY].filter(Boolean)
);

// New Pro subscribers get a free trial before the first charge.
// PRO_TRIAL_DAYS: unset defaults to 7. 0 turns the trial off.
//   1-180 = that many free days.
//   > 180 = clamped to 180.
// PRO_TRIAL_END_DATE is ignored. A leftover end date must not cancel a short trial.
// One free trial per Stripe customer; card required (Checkout collects it).
function getProTrialDays() {
  const raw = process.env.PRO_TRIAL_DAYS?.trim() || "7";
  if (!/^\d+$/.test(raw)) return 0;
  let days = Number(raw);
  if (!Number.isSafeInteger(days) || days <= 0) return 0;
  if (days > 180) days = 180;
  return days;
}

// True if this Stripe customer ever had a real subscription (any status except
// abandoned checkouts that never started).
function customerHadSubscriptionFromList(subscriptions) {
  return (subscriptions || []).some((s) => !["incomplete", "incomplete_expired"].includes(s.status));
}

// Consent columns live on the canonical schema. Checkout used to ALTER TABLE on
// every Pro purchase, which takes a strong lock even when the columns already
// exist. Check once per process and only migrate when a column is missing.
let autoRenewalConsentColumnsReady = false;
async function ensureAutoRenewalConsentColumns() {
  if (autoRenewalConsentColumnsReady) return;
  const found = await db.execute(sql`
    SELECT COUNT(*)::int AS n
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name IN ('auto_renewal_consent_at', 'auto_renewal_terms_version')
  `);
  const count = Number(found.rows?.[0]?.n ?? found.rows?.[0]?.count ?? 0);
  if (count < 2) {
    await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_renewal_consent_at timestamp`);
    await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_renewal_terms_version text`);
  }
  autoRenewalConsentColumnsReady = true;
}

function generateIdempotencyKey(userId, plan, timestamp) {
  const data = `${userId}-${plan}-${Math.floor(timestamp / 60000)}`;
  return crypto.createHash("sha256").update(data).digest("hex").substring(0, 32);
}

const LIVE_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due", "unpaid"];

function appBaseUrl() {
  const replitDomain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0];
  const candidateBaseUrl =
    process.env.APP_BASE_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.CLIENT_URL ||
    process.env.CORS_ORIGIN ||
    (replitDomain ? `https://${replitDomain}` : "http://localhost:5000");
  return /^https?:\/\//.test(candidateBaseUrl)
    ? candidateBaseUrl.replace(/\/$/, "")
    : "http://localhost:5000";
}

async function billingPortalUrl(customerId) {
  const portal = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appBaseUrl()}/account/billing`,
  });
  return portal.url;
}

async function getOrCreateStripeCustomer(userId, email, knownCustomerId = undefined, knownEmail = undefined) {
  let existingCustomerId = knownCustomerId;
  let userEmail = email || knownEmail;
  if (existingCustomerId === undefined || !userEmail) {
    const userResult = await db.execute(sql`SELECT stripe_customer_id, email FROM users WHERE id = ${userId}`);
    existingCustomerId = existingCustomerId ?? userResult.rows?.[0]?.stripe_customer_id;
    userEmail = userEmail || userResult.rows?.[0]?.email;
  }

  if (existingCustomerId) {
    return existingCustomerId;
  }

  const customer = await stripe.customers.create({
    email: userEmail,
    metadata: { userId },
  });

  await db.execute(sql`UPDATE users SET stripe_customer_id = ${customer.id} WHERE id = ${userId}`);
  logger.info("Created Stripe customer", { userId, customerId: customer.id });

  return customer.id;
}

router.get("/plans", async (req, res) => {
  return ok(res, {
    plans: Object.entries(PUBLIC_PLANS).map(([key, plan]) => ({
      id: key,
      name: plan.name,
      features: plan.features,
      hasPriceId: !!plan.priceId,
    })),
    promo: { proTrialDays: getProTrialDays() },
  });
});

router.post("/pricing-view", (req, res) => {
  const plan = req.session?.userData ? "authenticated" : "anonymous";
  increment("pricing_page_view", { plan });
  res.status(204).end();
});

router.get("/", (req, res) => {
  res.json({ ok: true, module: "billing", status: "operational", timestamp: new Date().toISOString() });
});

router.use(requireAuth);

router.post("/checkout", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);
    const body = req.body ?? {};
    const plan = body.plan ?? body.tier ?? "pro";
    let proAccount = null;
    if (plan === "pro") {
      const pastDueAccount = await db.execute(sql`
        SELECT email, billing_flag, stripe_customer_id, subscription_status, subscription_expires_at
        FROM users WHERE id = ${req.dbUserId} LIMIT 1
      `);
      proAccount = pastDueAccount.rows?.[0] || null;
      if (proAccount?.billing_flag === "past_due" && proAccount?.stripe_customer_id) {
        const url = await billingPortalUrl(proAccount.stripe_customer_id);
        return ok(res, { url, portal: true });
      }
    }
    if (plan === "pro" && body.autoRenewalConsent !== true) {
      return badRequest(res, "Confirm the automatic renewal terms before checkout.");
    }
    if (plan === "pro" && body.termsVersion && body.termsVersion !== "2026-12-30.1") {
      return badRequest(res, "The automatic renewal terms changed. Please review them and confirm again.");
    }
    const interval = body.interval ?? (plan === "starter" ? "one_time" : "monthly");
    const priceId = body.priceId;
    const isStarter = plan === "starter" || body.tier === "starter";
    const hasClientPrice = priceId != null && priceId !== "";
    const isEliteRequest = plan === "elite" || body.tier === "elite" || (hasClientPrice && ELITE_PRICE_IDS.has(priceId));
    if (isEliteRequest && !eliteCheckoutEnabled()) {
      logger.info("Elite checkout refused by ELITE_CHECKOUT_ENABLED kill switch", { userId: req.dbUserId });
      return badRequest(res, "Elite checkout is not enabled");
    }
    const isElite = plan === "elite" && eliteCheckoutEnabled();
    if (isStarter && process.env.STARTER_CHECKOUT_ENABLED !== "true") {
      return badRequest(res, "Starter checkout is not enabled");
    }
    const yearlyPro = plan === "pro" && interval === "yearly";
    if (isStarter ? interval !== "one_time" : yearlyPro ? false : interval !== "monthly" || (plan !== "pro" && !isElite)) {
      return badRequest(res, "Invalid plan or billing interval.");
    }
    // Never let a client-supplied price override the server price.
    const resolvedPriceId = isStarter
      ? PLANS.starter.priceId
      : isElite
        ? ELITE_MONTHLY_PRICE_ID
        : yearlyPro
          ? (process.env.STRIPE_PRICE_PRO_YEARLY || null)
          : PUBLIC_PLANS.pro.priceId;
    if (hasClientPrice && priceId !== resolvedPriceId) {
      return badRequest(res, "Invalid priceId");
    }
    if (!stripe) return serverError(res, new Error("Stripe not configured"));
    if (!resolvedPriceId) return badRequest(res, `No price configured for ${plan}`);
    const checkoutMode = isStarter ? "payment" : "subscription";

    const dbUserId = req.dbUserId;
    if (isStarter) {
      const { rows } = await db.execute(sql`SELECT subscription_status, starter_owned FROM users WHERE id = ${dbUserId}`);
      if (!rows[0] || rows[0].starter_owned || ["starter", "pro", "elite"].includes(rows[0].subscription_status)) {
        return badRequest(res, "Starter is not available for this account.");
      }
    }
    let localPastDue = false;
    if (plan === "pro") {
      const current = proAccount;
      const expiresAt = current?.subscription_expires_at ? new Date(current.subscription_expires_at) : null;
      const stillActive = !expiresAt || (!Number.isNaN(expiresAt.getTime()) && expiresAt > new Date());
      localPastDue = current?.billing_flag === "past_due";
      if (localPastDue && current?.stripe_customer_id) {
        const url = await billingPortalUrl(current.stripe_customer_id);
        return ok(res, { url, portal: true });
      }
      if (current && ["pro", "elite"].includes(current.subscription_status) && stillActive) {
        return res.status(409).json({
          error: "You already have Pro. Manage billing to change or cancel your subscription.",
          manageUrl: "/account/billing",
        });
      }
    }
    const customerId = await getOrCreateStripeCustomer(
      dbUserId,
      req.user?.email || req.user?.claims?.email,
      plan === "pro" ? (proAccount?.stripe_customer_id ?? null) : undefined,
      plan === "pro" ? proAccount?.email : undefined,
    );
    if (isElite) {
      const stored = await db.execute(sql`
        SELECT stripe_subscription_id, subscription_status, billing_flag
        FROM users WHERE id = ${dbUserId} LIMIT 1
      `);
      const storedSubscriptionId = stored.rows?.[0]?.stripe_subscription_id || null;
      const existing = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
      const live = existing.data.filter((sub) => LIVE_SUBSCRIPTION_STATUSES.includes(sub.status));
      const current = live.find((sub) => sub.id === storedSubscriptionId) || live[0] || null;
      const currentPrice = current?.items?.data?.[0]?.price?.id;
      if (current && currentPrice && currentPrice !== resolvedPriceId) {
        const itemId = current.items.data[0].id;
        // Invoice the price difference now. pending_if_incomplete leaves the
        // subscription on the current plan until that invoice is paid.
        await stripe.subscriptions.update(current.id, {
          items: [{ id: itemId, price: resolvedPriceId }],
          proration_behavior: "always_invoice",
          payment_behavior: "pending_if_incomplete",
          metadata: { userId: dbUserId, plan: "elite" },
        }, {
          idempotencyKey: generateIdempotencyKey(dbUserId, `elite-upgrade-${current.id}`, Date.now()),
        });
        await db.execute(sql`
          UPDATE users
          SET stripe_subscription_id = ${current.id},
              billing_flag = 'elite_upgrade_pending',
              updated_at = NOW()
          WHERE id = ${dbUserId}
        `);
        logger.info("Started Elite upgrade; access waits for the paid invoice", {
          userId: dbUserId,
          subscriptionId: current.id,
        });
        increment("checkout_initiated", { plan: "elite_upgrade" });
        const replitDomainUpgrade = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0];
        const candidateUpgradeUrl =
          process.env.APP_BASE_URL ||
          process.env.PUBLIC_APP_URL ||
          process.env.CLIENT_URL ||
          process.env.CORS_ORIGIN ||
          (replitDomainUpgrade ? `https://${replitDomainUpgrade}` : "http://localhost:5000");
        const upgradeBase = /^https?:\/\//.test(candidateUpgradeUrl)
          ? candidateUpgradeUrl.replace(/\/$/, "")
          : "http://localhost:5000";
        return ok(res, { url: `${upgradeBase}/account/billing?elite=pending`, upgraded: false, pending: true });
      }
      if (current && currentPrice === resolvedPriceId) {
        return badRequest(res, "Elite is already active on this account.");
      }
    }
    let customerSubscriptions = null;
    const listCustomerSubscriptions = async () => {
      if (customerSubscriptions) return customerSubscriptions;
      const existing = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
      customerSubscriptions = existing.data || [];
      return customerSubscriptions;
    };
    if (checkoutMode === "subscription") {
      const live = (await listCustomerSubscriptions()).find((sub) => LIVE_SUBSCRIPTION_STATUSES.includes(sub.status));
      if (live?.status === "past_due" || localPastDue) {
        const url = await billingPortalUrl(customerId);
        return ok(res, { url, portal: true });
      }
      if (live) {
        return res.status(409).json({
          error: "You already have Pro. Manage billing to change or cancel your subscription.",
          manageUrl: "/account/billing",
        });
      }
    }
    let trialDays = 0;
    if (plan === "pro" && (interval === "monthly" || interval === "yearly") && checkoutMode === "subscription") {
      const offeredDays = getProTrialDays();
      if (offeredDays > 0) {
        try {
          trialDays = customerHadSubscriptionFromList(await listCustomerSubscriptions()) ? 0 : offeredDays;
        } catch (trialErr) {
          // Fail closed: no free period if we cannot confirm this is a first subscription.
          logger.warn("Trial eligibility check failed; no free period", { userId: dbUserId, ...safeAiRouteError(trialErr, "BILLING_TRIAL_CHECK_FAILED") });
          trialDays = 0;
        }
      }
    }
    const idempotencyKey = generateIdempotencyKey(dbUserId, `${plan}-${interval}-t${trialDays}`, Date.now());

    const replitDomain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0];
    const candidateBaseUrl =
      process.env.APP_BASE_URL ||
      process.env.PUBLIC_APP_URL ||
      process.env.CLIENT_URL ||
      process.env.CORS_ORIGIN ||
      (replitDomain ? `https://${replitDomain}` : "http://localhost:5000");
    const baseUrl = /^https?:\/\//.test(candidateBaseUrl)
      ? candidateBaseUrl.replace(/\/$/, "")
      : "http://localhost:5000";
    if (plan === "pro") {
      await ensureAutoRenewalConsentColumns();
      await db.execute(sql`
        UPDATE users
        SET auto_renewal_consent_at = NOW(),
            auto_renewal_terms_version = '2026-12-30.1',
            updated_at = NOW()
        WHERE id = ${dbUserId}
      `);
    }
    const session = await stripe.checkout.sessions.create({
      mode: checkoutMode,
      customer: customerId,
      client_reference_id: dbUserId,
      line_items: [{ price: resolvedPriceId, quantity: 1 }],
      success_url: isStarter
        ? `${baseUrl}/account/billing?starter=return`
        : isElite
          ? `${baseUrl}/elite/onboarding?billing=success`
          : `${baseUrl}/dashboard?billing=success`,
      cancel_url: `${baseUrl}/account/billing?canceled=true`,
      metadata: { userId: dbUserId, plan, interval, trialDays: String(trialDays) },
      ...(trialDays > 0
        ? {
            payment_method_collection: "always",
            subscription_data: { trial_period_days: trialDays },
          }
        : {}),
      ...proCheckoutRecoveryParams(plan, interval),
    }, {
      idempotencyKey,
    });

    logger.info("Checkout session created", { userId: dbUserId, plan, interval, trialDays, sessionId: session.id });
    increment("checkout_initiated", { plan: `${plan}_${interval}` });
    return ok(res, { url: session.url, sessionId: session.id });
  } catch (err) {
    logger.error("Checkout error", { ...safeAiRouteError(err, "BILLING_FAILED_1"), userId: req.dbUserId });
    return serverError(res, err);
  }
});

router.post("/portal", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);
    if (!stripe) return serverError(res, new Error("Stripe not configured"));

    const userResult = await db.execute(sql`SELECT stripe_customer_id FROM users WHERE id = ${req.dbUserId}`);
    const customerId = userResult.rows?.[0]?.stripe_customer_id;
    if (!customerId) return badRequest(res, "Missing Stripe customer");

    const url = await billingPortalUrl(customerId);
    return ok(res, { url });
  } catch (err) {
    return serverError(res, err);
  }
});

router.get("/elite-onboarding", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);
    const userResult = await db.execute(sql`
      SELECT subscription_status, billing_flag
      FROM users WHERE id = ${req.dbUserId} LIMIT 1
    `);
    const user = userResult.rows?.[0];
    const flag = user?.billing_flag || "";
    const held = flag === "revoked" || flag.startsWith("disputed:");
    if (!user || user.subscription_status !== "elite" || held) {
      return res.status(403).json({ error: "Elite onboarding is available to active Elite members." });
    }
    return ok(res, { allowed: true });
  } catch (err) {
    logger.error("Elite onboarding access check failed", { ...safeAiRouteError(err, "BILLING_FAILED_2") });
    return serverError(res, err);
  }
});

router.get("/subscription-status", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);

    const userResult = await db.execute(sql`
      SELECT subscription_status, subscription_expires_at, stripe_customer_id
      FROM users WHERE id = ${req.dbUserId} LIMIT 1
    `);

    const user = userResult.rows?.[0];
    if (!user) {
      return ok(res, { plan: "free", status: "none" });
    }

    const plan = user.subscription_status || "free";
    const expiresAt = user.subscription_expires_at ? new Date(user.subscription_expires_at) : null;
    const hasValidExpiry = !expiresAt || (!Number.isNaN(expiresAt.getTime()) && expiresAt > new Date());
    const isActive = ["starter", "pro", "elite"].includes(plan) && hasValidExpiry;

    let cancelAtPeriodEnd = false;
    let trialEnd = null;
    let interval = null;
    if (["pro", "elite"].includes(plan) && stripe && user.stripe_customer_id) {
      try {
        const subs = await stripe.subscriptions.list({
          customer: user.stripe_customer_id,
          status: "all",
          limit: 10,
        });
        const current = subs.data.find((s) => ["active", "trialing", "past_due", "unpaid"].includes(s.status));
        if (current) {
          cancelAtPeriodEnd = current.cancel_at_period_end || false;
          if (current.status === "trialing" && current.trial_end) {
            trialEnd = new Date(current.trial_end * 1000).toISOString();
          }
          const price = current.items?.data?.[0]?.price;
          const recurring = price?.recurring?.interval;
          if (recurring === "year" || price?.id === process.env.STRIPE_PRICE_PRO_YEARLY) interval = "yearly";
          else if (recurring === "month" || price?.id) interval = "monthly";
        }
      } catch (stripeErr) {
        logger.warn("Failed to fetch Stripe subscription details", { ...safeAiRouteError(stripeErr, "BILLING_STRIPE_DETAILS_FAILED") });
      }
    }

    return ok(res, {
      plan,
      status: isActive ? (trialEnd ? "trialing" : "active") : "none",
      currentPeriodEnd: user.subscription_expires_at || trialEnd || null,
      cancelAtPeriodEnd,
      trialEnd,
      interval,
      intervalHint: interval,
    });
  } catch (err) {
    logger.error("Subscription status error", { ...safeAiRouteError(err, "BILLING_FAILED_3") });
    return serverError(res, err);
  }
});

router.get("/current-plan", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);

    const userResult = await db.execute(sql`
      SELECT subscription_status FROM users WHERE id = ${req.dbUserId} LIMIT 1
    `);

    const plan = userResult.rows?.[0]?.subscription_status || "free";
    const planConfig = PLANS[plan] || PLANS.free;

    return ok(res, {
      plan,
      name: planConfig.name,
      features: planConfig.features,
      canAccessPro: ["pro", "elite"].includes(plan),
      canAccessStarter: ["starter", "pro", "elite"].includes(plan),
      canAccessElite: plan === "elite",
    });
  } catch (err) {
    logger.error("Current plan error", { ...safeAiRouteError(err, "BILLING_FAILED_4") });
    return serverError(res, err);
  }
});

router.get("/invoices", async (req, res) => {
  try {
    if (!req.dbUserId) return unauthorized(res);
    if (!stripe) return ok(res, { invoices: [] });

    const userResult = await db.execute(sql`SELECT stripe_customer_id FROM users WHERE id = ${req.dbUserId}`);
    const customerId = userResult.rows?.[0]?.stripe_customer_id;
    
    if (!customerId) {
      return ok(res, { invoices: [] });
    }

    const invoices = await stripe.invoices.list({
      customer: customerId,
      limit: 20,
    });

    const formatted = invoices.data.map(inv => ({
      id: inv.id,
      date: inv.created ? new Date(inv.created * 1000).toISOString() : null,
      description: inv.lines?.data?.[0]?.description || "Subscription",
      amount: (inv.amount_paid || 0) / 100,
      status: inv.status,
      invoicePdf: inv.invoice_pdf,
      hostedUrl: inv.hosted_invoice_url,
    }));

    return ok(res, { invoices: formatted });
  } catch (err) {
    logger.error("Invoices error", { ...safeAiRouteError(err, "BILLING_FAILED_5") });
    return serverError(res, err);
  }
});

export default router;
