import { Router } from "express";
import express from "express";
import { db } from "../db/client.mjs";
import { users, webhookEvents } from "../../shared/schema.mjs";
import { and, eq, isNull, notInArray, or, sql } from "drizzle-orm";
import { logger } from "../utils/logger.mjs";
import { increment } from "../utils/metrics.mjs";
import { sendUpgradeConfirmation, sendCancellationAcknowledgment, sendTrialEndingReminder, sendEliteOnboardingNotice, sendPriceChangeNotice } from "../services/email.mjs";
import { notifySubscribersBeforePriceChange, priceChangeFromStripePrice } from "../billing/priceChangeNotice.mjs";
import { notifyTrialWillEnd } from "../billing/trialReminder.mjs";
import { alertWebhookSignatureFailure } from "../observability/safetyAlerts.mjs";
import {
  mapSubscriptionToPlan,
  mapInvoiceToPlan,
  resolvePlanFromCheckoutSession,
  diagnosePlanResolution,
} from "../utils/planMapping.mjs";
import { getStripe } from "../lib/stripeClient.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = Router();
const stripe = getStripe();

const USER_LINK_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  starterOwned: users.starterOwned,
  subscriptionStatus: users.subscriptionStatus,
  stripeCustomerId: users.stripeCustomerId,
  stripeSubscriptionId: users.stripeSubscriptionId,
  subscriptionExpiresAt: users.subscriptionExpiresAt,
  billingFlag: users.billingFlag,
};

async function isProcessed(eventId) {
  try {
    const rows = await db.select({ id: webhookEvents.id, status: webhookEvents.status })
      .from(webhookEvents)
      .where(eq(webhookEvents.id, eventId));
    return rows.some((row) => row.status === "processed");
  } catch (err) {
    logger.error("Idempotency check failed", { ...safeAiRouteError(err, "WEBHOOK_FAILED_1"), eventId });
    throw err;
  }
}

function buyerIdsFromSession(session, verified) {
  const ids = new Set();
  for (const source of [session, verified]) {
    if (source?.metadata?.userId) ids.add(source.metadata.userId);
    if (source?.client_reference_id) ids.add(source.client_reference_id);
  }
  return ids;
}

async function findUserByStripeLink(executor, { userId, customerId, subscriptionId }) {
  if (userId) {
    const rows = await executor.select(USER_LINK_COLUMNS).from(users).where(eq(users.id, userId)).limit(1);
    if (rows[0]) return rows[0];
  }
  if (subscriptionId) {
    const rows = await executor.select(USER_LINK_COLUMNS).from(users).where(eq(users.stripeSubscriptionId, subscriptionId)).limit(1);
    if (rows[0]) return rows[0];
  }
  if (customerId) {
    const rows = await executor.select(USER_LINK_COLUMNS).from(users).where(eq(users.stripeCustomerId, customerId)).limit(1);
    if (rows[0]) return rows[0];
  }
  return null;
}

async function flagUnmatchedPayment(event, detail) {
  logger.error("Unmatched Stripe payment flagged for admin review", {
    eventId: event.id,
    type: event.type,
    review: "admin",
    ...detail,
  });
  increment("stripe_unmatched_payment", { type: event.type });
}

async function withProcessedEvent(event, work) {
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(webhookEvents).values({
      id: event.id,
      eventType: event.type,
      status: "processed",
      processedAt: new Date(),
    }).onConflictDoNothing().returning({ id: webhookEvents.id });
    if (!inserted.length) return { duplicate: true };
    const result = await work(tx);
    return { duplicate: false, ...(result || {}) };
  });
}

function planAfterSubscriptionEnds(user) {
  return user?.starterOwned ? "starter" : "free";
}

async function listCustomerSubscriptions(customerId) {
  const subscriptions = [];
  let startingAfter;
  for (;;) {
    const listed = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    const page = listed.data || [];
    subscriptions.push(...page);
    if (!listed.has_more || page.length === 0) break;
    startingAfter = page[page.length - 1].id;
  }
  return subscriptions;
}

async function cancelOtherActiveSubscriptions(customerId, keepSubscriptionId, { createdBefore } = {}) {
  if (!customerId || !keepSubscriptionId || !stripe?.subscriptions?.list || !stripe?.subscriptions?.cancel) return;
  const listed = await listCustomerSubscriptions(customerId);
  for (const sub of listed) {
    if (sub.id === keepSubscriptionId) continue;
    if (!["active", "trialing", "past_due"].includes(sub.status)) continue;
    // A delayed refund must not cancel a repurchase created after the refund.
    if (createdBefore && (!sub.created || sub.created >= createdBefore)) continue;
    await cancelSubscriptionQuietly(sub.id);
    logger.info("Canceled previous subscription after Elite became active", {
      customer: customerId,
      canceled: sub.id,
      kept: keepSubscriptionId,
    });
  }
}

function accessHeld(flag) {
  return typeof flag === "string" && (
    flag === "revoked" ||
    flag.startsWith("disputed:") ||
    flag.startsWith("refunded_hold:")
  );
}

function refundHold(flag) {
  if (typeof flag !== "string" || !flag.startsWith("refunded_hold:")) return null;
  const [subscriptionId, heldAtRaw] = flag.slice("refunded_hold:".length).split(":");
  if (!subscriptionId || subscriptionId === "unknown") return null;
  const heldAt = heldAtRaw ? Number(heldAtRaw) : null;
  return {
    subscriptionId,
    heldAt: Number.isFinite(heldAt) ? heldAt : null,
  };
}

function refundHoldSubscriptionId(flag) {
  return refundHold(flag)?.subscriptionId || null;
}

function refundHoldFlag(subscriptionId, refundedAt) {
  if (!refundedAt) throw new Error("Refund event time unavailable");
  return `refunded_hold:${subscriptionId}:${refundedAt}`;
}

function subscriptionCanLiftRefundHold(flag, subscriptionId, createdUnix) {
  const hold = refundHold(flag);
  if (!hold || !subscriptionId || subscriptionId === hold.subscriptionId) return false;
  // A leftover sibling subscription is older than the refund. Only a subscription
  // created after the hold can restore paid access before checkout links it.
  if (!hold.heldAt || !createdUnix) return false;
  return Number(createdUnix) >= hold.heldAt;
}

function accountHasCurrentPaidSubscription(linked) {
  if (!["pro", "elite"].includes(linked?.subscriptionStatus)) return false;
  if (!linked.subscriptionExpiresAt) return true;
  const expires = new Date(linked.subscriptionExpiresAt);
  return !Number.isNaN(expires.getTime()) && expires > new Date();
}

function eventTargetsCurrentSubscription(linked, subscriptionId) {
  if (!subscriptionId || !linked?.stripeSubscriptionId) return true;
  if (linked.stripeSubscriptionId === subscriptionId) return true;
  const heldId = refundHoldSubscriptionId(linked.billingFlag);
  if (heldId && heldId === subscriptionId) return false;
  // A different subscription is stale only while the stored one is still the active paid plan.
  // After a refund or cancel, a new purchase can arrive before checkout links the new id.
  return !accountHasCurrentPaidSubscription(linked);
}

function subscriptionIdFromRef(value) {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && typeof value.id === "string" && value.id) return value.id;
  return null;
}

function subscriptionIdFromInvoice(invoice) {
  return subscriptionIdFromRef(invoice?.subscription)
    || subscriptionIdFromRef(invoice?.parent?.subscription_details?.subscription)
    || null;
}

async function subscriptionIdForInvoice(invoiceRef) {
  const invoiceId = typeof invoiceRef === "string" ? invoiceRef : invoiceRef?.id;
  if (!invoiceId || !stripe?.invoices?.retrieve) return null;
  const invoice = await stripe.invoices.retrieve(invoiceId);
  return subscriptionIdFromInvoice(invoice);
}

function invoiceIdFromRef(value) {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && typeof value.id === "string" && value.id) return value.id;
  return null;
}

function paymentIntentIdFromRef(value) {
  return invoiceIdFromRef(value);
}

async function invoiceIdFromPaymentIntent(paymentIntentId) {
  if (!paymentIntentId || !stripe?.invoicePayments?.list) return null;
  const listed = await stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: paymentIntentId },
    limit: 1,
  });
  return invoiceIdFromRef(listed?.data?.[0]?.invoice);
}

// Dahlia webhook payloads omit charge.invoice. The pinned SDK retrieve still
// returns it, and invoice payments cover a charge that only has a payment intent.
async function invoiceRefForCharge(charge) {
  const direct = invoiceIdFromRef(charge?.invoice);
  if (direct) return direct;
  // An explicit null invoice is a one-time charge. A missing field is the dahlia shape.
  if (charge && Object.prototype.hasOwnProperty.call(charge, "invoice")) return null;
  let live = charge;
  if (charge?.id && stripe?.charges?.retrieve) {
    live = await stripe.charges.retrieve(charge.id);
    const retrieved = invoiceIdFromRef(live?.invoice);
    if (retrieved) return retrieved;
  }
  const paymentIntentId = paymentIntentIdFromRef(live?.payment_intent)
    || paymentIntentIdFromRef(charge?.payment_intent);
  return invoiceIdFromPaymentIntent(paymentIntentId);
}

function subscriptionPeriodEnd(subscription) {
  return subscription?.current_period_end
    || subscription?.items?.data?.[0]?.current_period_end
    || null;
}

function parseDisputeFlag(flag) {
  if (typeof flag !== "string" || !flag.startsWith("disputed:")) return null;
  const [, plan, starterBit, disputeId] = flag.split(":");
  return {
    plan: plan || "free",
    starterOwned: starterBit === "1",
    disputeId: disputeId || null,
  };
}

function wonDisputeId(flag) {
  if (typeof flag === "string" && flag.startsWith("dispute_won:")) return flag.slice("dispute_won:".length) || null;
  return null;
}

async function chargeForDispute(dispute) {
  const chargeId = typeof dispute?.charge === "string" ? dispute.charge : dispute?.charge?.id;
  let customer = dispute?.customer || null;
  let invoice = invoiceIdFromRef(dispute?.invoice);
  let paymentIntentId = paymentIntentIdFromRef(dispute?.payment_intent);
  if ((!customer || !invoice) && chargeId && stripe?.charges?.retrieve) {
    const charge = await stripe.charges.retrieve(chargeId);
    customer = customer || charge?.customer || null;
    invoice = invoice || await invoiceRefForCharge({ ...charge, id: charge?.id || chargeId });
    paymentIntentId = paymentIntentId || paymentIntentIdFromRef(charge?.payment_intent);
  }
  if (!invoice) invoice = await invoiceIdFromPaymentIntent(paymentIntentId);
  return { customer, invoice };
}

async function cancelSubscriptionQuietly(subscriptionId) {
  if (!subscriptionId || !stripe?.subscriptions?.cancel) return;
  try {
    await stripe.subscriptions.cancel(subscriptionId);
  } catch (err) {
    const message = String(err?.message || "");
    if (/canceled|cancelled|No such subscription/i.test(message)) return;
    throw err;
  }
}

// One-time payments have no subscription. A paid, independently expanded
// Starter price is mandatory. Match by app user id or Stripe customer id only.
async function fulfillStarter(event, session) {
  if (session.payment_status && session.payment_status !== "paid") return null;
  const verified = await stripe.checkout.sessions.retrieve(session.id, { expand: ["line_items"] });
  if (verified.id !== session.id || verified.mode !== "payment" || verified.subscription) return null;
  if (verified.payment_status !== "paid") return null;

  const items = verified.line_items?.data;
  if (!items?.[0]?.price?.id) throw new Error("Missing verified checkout price");
  if (items.length !== 1 || verified.line_items.has_more ||
      items[0].price.id !== process.env.STRIPE_PRICE_STARTER ||
      resolvePlanFromCheckoutSession(verified) !== "starter") return null;

  for (const source of [session, verified]) {
    if (source.metadata?.plan != null && source.metadata.plan !== "starter") return null;
  }
  const ids = buyerIdsFromSession(session, verified);
  if (ids.size > 1) throw new Error("Conflicting Starter buyer identifiers");
  const [userId] = ids;
  const customerId = verified.customer || session.customer || null;
  if (!userId && !customerId) {
    await flagUnmatchedPayment(event, { reason: "missing_buyer_ids", sessionId: session.id });
    throw new Error("Missing Starter buyer");
  }

  return withProcessedEvent(event, async (tx) => {
    const linked = userId
      ? await findUserByStripeLink(tx, { userId })
      : await findUserByStripeLink(tx, { customerId });
    if (!linked) {
      await flagUnmatchedPayment(event, { reason: "starter_buyer_not_found", userId: userId || null, customerId });
      throw new Error("Starter buyer not found");
    }
    if (userId && customerId && linked.stripeCustomerId && linked.stripeCustomerId !== customerId) {
      await flagUnmatchedPayment(event, { reason: "starter_customer_mismatch", userId, customerId });
      throw new Error("Starter buyer customer mismatch");
    }
    const keepPaidPlan = ["pro", "elite"].includes(linked.subscriptionStatus);
    await tx.update(users).set({
      starterOwned: true,
      stripeCustomerId: customerId || linked.stripeCustomerId,
      subscriptionStatus: keepPaidPlan ? linked.subscriptionStatus : "starter",
      subscriptionExpiresAt: keepPaidPlan ? undefined : null,
      updatedAt: new Date(),
    }).where(eq(users.id, linked.id));
    return { received: true };
  });
}

async function revokeStarterEntitlement(tx, customerId, flag) {
  const linked = await findUserByStripeLink(tx, { customerId });
  if (!linked) return false;
  const nextStatus = ["pro", "elite"].includes(linked.subscriptionStatus) ? linked.subscriptionStatus : "free";
  await tx.update(users).set({
    starterOwned: false,
    subscriptionStatus: nextStatus,
    billingFlag: flag,
    updatedAt: new Date(),
  }).where(eq(users.id, linked.id));
  return true;
}

router.get("/", (_req, res) => {
  res.json({ ok: true, module: "webhooks", status: "operational", timestamp: new Date().toISOString() });
});

router.get("/health", (_req, res) => {
  res.json({ ok: true, module: "stripeWebhook", status: stripe ? "configured" : "not_configured", timestamp: new Date().toISOString() });
});

router.post(
  "/stripe",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    if (!stripe) {
      logger.warn("Stripe webhook received but STRIPE_SECRET_KEY not configured");
      return res.status(503).json({ error: "Stripe not configured" });
    }
    const sig = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      logger.error("Stripe webhook signature verification failed", { ...safeAiRouteError(err, "WEBHOOK_FAILED_2") });
      void alertWebhookSignatureFailure({
        provider: "stripe",
        error: err,
        sourceIp: req.ip || req.headers["x-forwarded-for"] || null,
      });
      return res.status(400).send("Webhook signature verification failed");
    }

    try {
      if (await isProcessed(event.id)) {
        logger.info("Duplicate webhook event skipped", { eventId: event.id, type: event.type });
        return res.json({ received: true, duplicate: true });
      }

      switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          const session = event.data.object;
          if (session.mode === "payment") {
            if (session.subscription) break;
            const receipt = await fulfillStarter(event, session);
            if (receipt?.duplicate) return res.json({ received: true, duplicate: true });
            if (receipt) return res.json({ received: true });
            break;
          }
          if (!session.customer || !session.subscription) {
            logger.warn("checkout.session.completed missing customer or subscription", { sessionId: session.id });
            break;
          }
          if (session.payment_status && !["paid", "no_payment_required"].includes(session.payment_status)) {
            logger.info("checkout session waiting for delayed payment", {
              sessionId: session.id,
              paymentStatus: session.payment_status,
            });
            break;
          }
          let authoritativeSession;
          try {
            authoritativeSession = await stripe.checkout.sessions.retrieve(session.id, {
              expand: ["line_items"],
            });
          } catch (expandErr) {
            logger.error("checkout.session.completed: line_items retrieve FAILED — refusing entitlement, deferring to Stripe retry", {
              ...safeAiRouteError(expandErr, "WEBHOOK_LINE_ITEMS_FAILED"),
              sessionId: session.id,
            });
            increment("subscription_mapping_unknown", { source: "checkout_retrieve_failed" });
            throw expandErr;
          }
          const checkoutPlan = resolvePlanFromCheckoutSession(authoritativeSession);
          if (!checkoutPlan || checkoutPlan === "starter") {
            const diag = diagnosePlanResolution(authoritativeSession);
            logger.error(
              diag.mismatch
                ? "checkout.session.completed: SECURITY metadata.plan != price-derived plan — refusing entitlement"
                : "checkout.session.completed: unknown plan — refusing to default",
              { sessionId: session.id, ...diag }
            );
            increment("subscription_mapping_unknown", { source: diag.mismatch ? "checkout_mismatch" : "checkout" });
            break;
          }
          const ids = buyerIdsFromSession(session, authoritativeSession);
          if (ids.size > 1) throw new Error("Conflicting checkout buyer identifiers");
          const [userId] = ids;
          // Cancel a leftover subscription before the event is marked processed,
          // so a failed cancel is retried and both subscriptions cannot keep billing.
          if (checkoutPlan === "elite") {
            await cancelOtherActiveSubscriptions(session.customer, session.subscription);
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = userId
              ? await findUserByStripeLink(tx, { userId })
              : await findUserByStripeLink(tx, {
                  customerId: session.customer,
                  subscriptionId: session.subscription,
                });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "subscription_buyer_not_found",
                userId: userId || null,
                customerId: session.customer,
              });
              throw new Error("Checkout buyer not found");
            }
            if (userId && session.customer && linked.stripeCustomerId && linked.stripeCustomerId !== session.customer) {
              await flagUnmatchedPayment(event, {
                reason: "subscription_customer_mismatch",
                userId,
                customerId: session.customer,
              });
              throw new Error("Checkout buyer customer mismatch");
            }
            const refundedSubscriptionId = refundHoldSubscriptionId(linked.billingFlag);
            const newPurchaseAfterRefund = Boolean(
              refundedSubscriptionId &&
              session.subscription &&
              session.subscription !== refundedSubscriptionId
            );
            if (accessHeld(linked.billingFlag) && !newPurchaseAfterRefund) {
              return { linked, checkoutPlan, held: true };
            }
            if (linked.billingFlag?.startsWith?.("refunded_hold:") && !newPurchaseAfterRefund) {
              return { linked, checkoutPlan, held: true };
            }
            let expiresAt = null;
            let trialEndIso = null;
            try {
              const liveSubscription = await stripe.subscriptions.retrieve(session.subscription);
              const livePeriodEnd = subscriptionPeriodEnd(liveSubscription);
              if (livePeriodEnd) {
                expiresAt = new Date(livePeriodEnd * 1000);
              } else if (liveSubscription?.trial_end) {
                expiresAt = new Date(liveSubscription.trial_end * 1000);
              }
              if (liveSubscription?.trial_end) {
                trialEndIso = new Date(liveSubscription.trial_end * 1000).toISOString();
              }
            } catch (retrieveErr) {
              logger.warn("checkout.session.completed: subscription retrieve failed", {
                ...safeAiRouteError(retrieveErr, "WEBHOOK_SUBSCRIPTION_RETRIEVE_FAILED"),
                sessionId: session.id,
              });
              throw retrieveErr;
            }
            if (!expiresAt || Number.isNaN(expiresAt.getTime())) {
              throw new Error("Checkout subscription period end unavailable");
            }
            await tx.update(users).set({
              stripeCustomerId: session.customer,
              stripeSubscriptionId: session.subscription,
              subscriptionStatus: checkoutPlan,
              subscriptionExpiresAt: expiresAt,
              billingFlag: null,
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
            return { linked, checkoutPlan, held: false, trialEndIso };
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          if (outcome.held) return res.json({ received: true });
          logger.info("Subscription activated via checkout", {
            customer: session.customer,
            status: checkoutPlan,
            userId: outcome.linked.id,
          });
          increment("subscription_transition", { plan: `free_to_${checkoutPlan}` });
          const trialDays = Number.parseInt(authoritativeSession?.metadata?.trialDays || "0", 10) || 0;
          if (outcome.linked.email) {
            sendUpgradeConfirmation(outcome.linked.email, outcome.linked.name || "", {
              trialDays,
              interval: authoritativeSession?.metadata?.interval || "monthly",
              trialEnd: outcome.trialEndIso || null,
            }).then((result) => {
              if (!result?.success) {
                logger.error("Failed to send upgrade email", { errorCode: result?.errorCode || "EMAIL_SEND_FAILED" });
              }
            }).catch(err => {
              logger.error("Failed to send upgrade email", { errorCode: err?.code || "EMAIL_SEND_FAILED", ...safeAiRouteError(err, "WEBHOOK_FAILED_3") });
            });
          }
          if (checkoutPlan === "elite") {
            sendEliteOnboardingNotice({
              buyerEmail: outcome.linked.email,
              buyerName: outcome.linked.name || "",
            }).catch(err => {
              logger.warn("Failed to send Elite onboarding notice", { ...safeAiRouteError(err, "WEBHOOK_FAILED_4") });
            });
          }
          return res.json({ received: true });
        }

        case "checkout.session.expired": {
          // Log-only. No emails, no recovery URL, no customer PII.
          // Insert the event first so concurrent deliveries cannot both log.
          const session = event.data?.object && typeof event.data.object === "object"
            ? event.data.object
            : {};
          const promotions = session.consent?.promotions;
          const outcome = await withProcessedEvent(event, async () => {
            logger.info("Checkout session expired", {
              sessionId: session.id || null,
              created: session.created ?? null,
              expiresAt: session.expires_at ?? null,
              mode: session.mode || null,
              plan: session.metadata?.plan || null,
              interval: session.metadata?.interval || null,
              recoveryUrlPresent: Boolean(session.after_expiration?.recovery?.url),
              consentPromotions: promotions === "opt_in" || promotions === "opt_out" ? promotions : null,
            });
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          return res.json({ received: true });
        }

        case "checkout.session.async_payment_failed": {
          const session = event.data.object;
          const ids = buyerIdsFromSession(session, session);
          const [userId] = ids;
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, {
              userId,
              customerId: session.customer,
              subscriptionId: session.subscription,
            });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "async_payment_failed_unmatched",
                userId: userId || null,
                customerId: session.customer || null,
              });
              return { unmatched: true };
            }
            await tx.update(users).set({
              billingFlag: "async_payment_failed",
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
            return { unmatched: false };
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          return res.json({ received: true });
        }

        case "customer.subscription.created":
        case "customer.subscription.updated": {
          const subscription = event.data.object;
          if (!subscription.customer) {
            logger.warn(`${event.type} missing customer field`, { subscriptionId: subscription.id });
            break;
          }
          if (!subscription.created && stripe?.subscriptions?.retrieve) {
            const liveSubscription = await stripe.subscriptions.retrieve(subscription.id);
            subscription.created = liveSubscription?.created || null;
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, {
              customerId: subscription.customer,
              subscriptionId: subscription.id,
            });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "subscription_customer_not_found",
                customerId: subscription.customer,
                subscriptionId: subscription.id,
              });
              throw new Error("Subscription buyer not found");
            }
            if (!eventTargetsCurrentSubscription(linked, subscription.id)) {
              return { canonicalStatus: linked.subscriptionStatus, held: true };
            }
            const newPurchaseAfterRefund = subscriptionCanLiftRefundHold(
              linked.billingFlag,
              subscription.id,
              subscription.created,
            );
            if (accessHeld(linked.billingFlag) && !newPurchaseAfterRefund) {
              return { canonicalStatus: linked.subscriptionStatus, held: true };
            }
            const inGrace = ["active", "trialing", "past_due"].includes(subscription.status);
            let canonicalStatus;
            if (inGrace) {
              const mappedPlan = mapSubscriptionToPlan(subscription);
              if (!mappedPlan) {
                logger.error(`${event.type}: unknown price id — refusing to default to pro`, {
                  subscriptionId: subscription.id,
                  priceId: subscription?.items?.data?.[0]?.price?.id ?? null,
                  customer: subscription.customer,
                });
                increment("subscription_mapping_unknown", { source: "subscription" });
                throw new Error("Unknown subscription price");
              }
              canonicalStatus = mappedPlan;
            } else {
              canonicalStatus = planAfterSubscriptionEnds(linked);
            }
            const pendingElite = linked.billingFlag === "elite_upgrade_pending" && canonicalStatus !== "elite";
            await tx.update(users).set({
              subscriptionStatus: pendingElite ? linked.subscriptionStatus : canonicalStatus,
              stripeCustomerId: subscription.customer,
              stripeSubscriptionId: subscription.id,
              subscriptionExpiresAt: subscriptionPeriodEnd(subscription)
                ? new Date(subscriptionPeriodEnd(subscription) * 1000)
                : null,
              billingFlag: pendingElite
                ? "elite_upgrade_pending"
                : subscription.status === "past_due" ? "past_due" : null,
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
            return { canonicalStatus: pendingElite ? linked.subscriptionStatus : canonicalStatus };
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          logger.info("Subscription status synced", {
            customer: subscription.customer,
            stripeStatus: subscription.status,
            canonicalStatus: outcome.canonicalStatus,
          });
          return res.json({ received: true });
        }

        case "customer.subscription.trial_will_end": {
          const subscription = event.data.object;
          const outcome = await withProcessedEvent(event, async () => {
            if (!subscription.customer) {
              logger.warn("customer.subscription.trial_will_end missing customer field", { subscriptionId: subscription.id });
              return;
            }
            if (subscription.status !== "trialing") {
              logger.info("trial_will_end ignored: subscription is not trialing", { stripeStatus: subscription.status });
              return;
            }
            const trialUsers = await db.select({ email: users.email, name: users.name })
              .from(users)
              .where(eq(users.stripeCustomerId, subscription.customer));
            const trialUser = trialUsers?.[0];
            if (!trialUser?.email) {
              logger.warn("trial_will_end: no user email for stripeCustomerId", { customer: subscription.customer });
              return;
            }
            const reminderResult = await notifyTrialWillEnd(subscription, trialUser, sendTrialEndingReminder);
            const reminder = reminderResult.reminder;
            if (reminder && reminder.success === false) {
              const missingSender = /not connected|not found|not set|unavailable/i.test(String(reminder.error || ""));
              if (missingSender) {
                logger.warn("trial_will_end reminder logged; email sender unavailable", {
                  customer: subscription.customer,
                  error: reminder.error,
                });
                return;
              }
              throw new Error(reminder.error || "Trial ending reminder failed");
            }
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          return res.json({ received: true });
        }

        case "customer.subscription.deleted": {
          const subscription = event.data.object;
          if (!subscription.customer) {
            logger.warn("customer.subscription.deleted missing customer field", { subscriptionId: subscription.id });
            break;
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, {
              customerId: subscription.customer,
              subscriptionId: subscription.id,
            });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "subscription_deleted_unmatched",
                customerId: subscription.customer,
              });
              throw new Error("Subscription buyer not found");
            }
            if (!eventTargetsCurrentSubscription(linked, subscription.id)) {
              return { linked, fallbackStatus: linked.subscriptionStatus, ignored: true };
            }
            const held = accessHeld(linked.billingFlag);
            const fallbackStatus = held && linked.billingFlag === "revoked"
              ? (linked.starterOwned ? "starter" : "free")
              : held
                ? linked.subscriptionStatus
                : planAfterSubscriptionEnds(linked);
            await tx.update(users).set({
              subscriptionStatus: fallbackStatus,
              subscriptionExpiresAt: fallbackStatus === "starter" ? null : new Date(),
              billingFlag: held ? linked.billingFlag : null,
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
            return { linked, fallbackStatus };
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          if (outcome.ignored) return res.json({ received: true });
          increment("subscription_transition", { plan: "subscription_ended" });
          if (outcome.linked?.email) {
            sendCancellationAcknowledgment(
              outcome.linked.email,
              outcome.linked.name || "",
              subscriptionPeriodEnd(subscription)
            ).catch(err => {
              logger.warn("Failed to send cancellation email", { ...safeAiRouteError(err, "WEBHOOK_FAILED_5") });
            });
          }
          return res.json({ received: true });
        }

        case "invoice.upcoming": {
          // Yearly reminders are sent only by the daily job, which records each
          // user and period in annual_renewal_reminders. This event does not send.
          return res.json({ received: true });
        }

        case "invoice.paid": {
          const invoice = event.data.object;
          if (!invoice.customer) {
            logger.warn("invoice.paid missing customer field", { invoiceId: invoice.id });
            break;
          }
          const subscriptionId = subscriptionIdFromInvoice(invoice);
          let invoicePlan = null;
          let invoiceExpiresAt = null;
          let invoiceSubscriptionCreated = null;
          if (subscriptionId) {
            const subscription = await stripe.subscriptions.retrieve(subscriptionId);
            invoicePlan = mapSubscriptionToPlan(subscription);
            invoiceSubscriptionCreated = subscription?.created || null;
            const invoicePeriodEnd = subscriptionPeriodEnd(subscription);
            if (invoicePeriodEnd) {
              invoiceExpiresAt = new Date(invoicePeriodEnd * 1000);
            } else if (subscription?.trial_end) {
              invoiceExpiresAt = new Date(subscription.trial_end * 1000);
            }
            if (!invoiceExpiresAt || Number.isNaN(invoiceExpiresAt.getTime())) {
              throw new Error("Invoice subscription period end unavailable");
            }
          }
          if (!invoicePlan) invoicePlan = mapInvoiceToPlan(invoice);
          if (!invoicePlan) {
            logger.error("invoice.paid: unknown price id — refusing to default to pro", {
              invoiceId: invoice.id,
              subscriptionId: subscriptionId || null,
              customer: invoice.customer,
            });
            increment("subscription_mapping_unknown", { source: "invoice_paid" });
            break;
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, {
              customerId: invoice.customer,
              subscriptionId,
            });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "invoice_paid_unmatched",
                customerId: invoice.customer,
              });
              throw new Error("Invoice buyer not found");
            }
            if (!eventTargetsCurrentSubscription(linked, subscriptionId)) return;
            const newPurchaseAfterRefund = subscriptionCanLiftRefundHold(
              linked.billingFlag,
              subscriptionId,
              invoiceSubscriptionCreated,
            );
            if (accessHeld(linked.billingFlag) && !newPurchaseAfterRefund) return;
            // A paid Elite subscription must not be written back to Pro by a
            // later invoice whose first line is an unused Pro credit.
            const nextPlan = linked.subscriptionStatus === "elite" && invoicePlan === "pro"
              ? "elite"
              : invoicePlan;
            await tx.update(users).set({
              subscriptionStatus: nextPlan,
              stripeCustomerId: invoice.customer,
              stripeSubscriptionId: subscriptionId || linked.stripeSubscriptionId,
              subscriptionExpiresAt: invoiceExpiresAt || linked.subscriptionExpiresAt,
              billingFlag: null,
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          return res.json({ received: true });
        }

        case "invoice.payment_failed": {
          const invoice = event.data.object;
          if (!invoice.customer) {
            logger.warn("invoice.payment_failed missing customer field", { invoiceId: invoice.id });
            break;
          }
          const failedSubscriptionId = subscriptionIdFromInvoice(invoice);
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, {
              customerId: invoice.customer,
              subscriptionId: failedSubscriptionId,
            });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "invoice_payment_failed_unmatched",
                customerId: invoice.customer,
              });
              throw new Error("Invoice buyer not found");
            }
            if (!eventTargetsCurrentSubscription(linked, failedSubscriptionId)) return;
            if (accessHeld(linked.billingFlag)) return;
            // Keep the paid plan during Stripe dunning / past_due.
            await tx.update(users).set({
              billingFlag: "past_due",
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          logger.info("Invoice payment failed, grace period kept", { customer: invoice.customer });
          return res.json({ received: true });
        }

        case "charge.refunded":
        case "charge.dispute.created": {
          const charge = event.data.object;
          const disputeCharge = event.type === "charge.dispute.created"
            ? await chargeForDispute(charge)
            : { customer: charge.customer, invoice: await invoiceRefForCharge(charge) };
          const customerId = disputeCharge.customer;
          if (!customerId) {
            await flagUnmatchedPayment(event, { reason: "charge_missing_customer", chargeId: charge.id });
            break;
          }
          if (event.type === "charge.refunded" && charge.refunded !== true && !(charge.amount_refunded > 0)) {
            break;
          }
          let refundedSubscriptionId = null;
          const refundedInvoiceId = event.type === "charge.refunded" ? disputeCharge.invoice : null;
          if (event.type === "charge.refunded" && charge.refunded === true && refundedInvoiceId) {
            refundedSubscriptionId = await subscriptionIdForInvoice(refundedInvoiceId);
            if (!refundedSubscriptionId) {
              logger.error("Refunded invoice subscription unavailable", {
                chargeId: charge.id,
                invoiceId: refundedInvoiceId,
                customer: customerId,
              });
              return res.json({ received: true });
            }
            if (!event.created) throw new Error("Refund event time unavailable");
            const linkedBefore = await findUserByStripeLink(db, { customerId });
            if (linkedBefore?.stripeSubscriptionId === refundedSubscriptionId) {
              await cancelSubscriptionQuietly(refundedSubscriptionId);
              await cancelOtherActiveSubscriptions(customerId, refundedSubscriptionId, {
                createdBefore: event.created,
              });
            }
          } else if (event.type === "charge.refunded" && charge.refunded === true && !refundedInvoiceId) {
            const linkedBefore = await findUserByStripeLink(db, { customerId });
            if (!linkedBefore?.starterOwned) {
              logger.error("REFUND_UNRESOLVED refunded charge invoice unavailable", {
                chargeId: charge.id,
                customer: customerId,
              });
              try {
                await db.execute(sql`
                  INSERT INTO audit_log (action, resource_type, resource_id, metadata)
                  VALUES ('refund_unresolved', 'stripe_charge', ${charge.id}, ${JSON.stringify({ customer: customerId, tag: "REFUND_UNRESOLVED" })})
                `);
              } catch (auditErr) {
                logger.error("REFUND_UNRESOLVED audit record failed", { ...safeAiRouteError(auditErr, "WEBHOOK_REFUND_AUDIT_FAILED") });
              }
              return res.json({ received: true });
            }
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, { customerId });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "charge_customer_not_found",
                customerId,
              });
              throw new Error("Charge buyer not found");
            }
            if (event.type === "charge.dispute.created") {
              if (wonDisputeId(linked.billingFlag) === charge.id || linked.billingFlag === "revoked") {
                return;
              }
              const previous = linked.subscriptionStatus || "free";
              const starterDispute = linked.starterOwned && (previous === "starter" || !disputeCharge.invoice);
              await tx.update(users).set({
                starterOwned: starterDispute ? false : linked.starterOwned,
                subscriptionStatus: starterDispute ? "free" : (linked.starterOwned ? "starter" : "free"),
                billingFlag: `disputed:${previous}:${linked.starterOwned ? "1" : "0"}:${charge.id}`,
                updatedAt: new Date(),
              }).where(eq(users.id, linked.id));
              return;
            }
            const oneTimeStarter = !refundedInvoiceId;
            if (oneTimeStarter && linked.starterOwned) {
              await revokeStarterEntitlement(tx, customerId, "refunded");
            } else if (charge.refunded === true) {
              // A full refund of an older invoice must not remove a newer paid plan.
              if (!refundedSubscriptionId) {
                logger.error("Refunded invoice subscription unavailable", {
                  chargeId: charge.id,
                  customer: customerId,
                });
                return;
              }
              if (linked.stripeSubscriptionId && refundedSubscriptionId !== linked.stripeSubscriptionId) {
                return;
              }
              // Full refund ends paid access. Hold the refunded subscription so a
              // later update cannot restore it. A new checkout can still grant Pro.
              // Starter is a one-time unlock, so its fallback must not carry an expiry.
              await tx.update(users).set({
                subscriptionStatus: linked.starterOwned ? "starter" : "free",
                subscriptionExpiresAt: linked.starterOwned ? null : new Date(),
                billingFlag: refundHoldFlag(refundedSubscriptionId, event.created),
                updatedAt: new Date(),
              }).where(eq(users.id, linked.id));
            } else {
              await tx.update(users).set({
                billingFlag: "refunded",
                updatedAt: new Date(),
              }).where(eq(users.id, linked.id));
            }
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          logger.info("Charge refund or dispute handled", { type: event.type, customer: customerId });
          return res.json({ received: true });
        }

        case "charge.dispute.closed": {
          const dispute = event.data.object;
          const disputeCharge = await chargeForDispute(dispute);
          const customerId = disputeCharge.customer;
          if (!customerId) {
            await flagUnmatchedPayment(event, { reason: "dispute_missing_customer", disputeId: dispute.id });
            break;
          }
          const linkedBefore = await findUserByStripeLink(db, { customerId });
          if (dispute.status === "lost" && linkedBefore?.stripeSubscriptionId) {
            await cancelSubscriptionQuietly(linkedBefore.stripeSubscriptionId);
          }
          const outcome = await withProcessedEvent(event, async (tx) => {
            const linked = await findUserByStripeLink(tx, { customerId });
            if (!linked) {
              await flagUnmatchedPayment(event, {
                reason: "dispute_customer_not_found",
                customerId,
              });
              throw new Error("Dispute buyer not found");
            }
            if (dispute.status === "won") {
              const saved = parseDisputeFlag(linked.billingFlag);
              const restoredPlan = saved?.plan || linked.subscriptionStatus || "free";
              const restoredStarter = saved ? saved.starterOwned : linked.starterOwned;
              await tx.update(users).set({
                starterOwned: restoredStarter,
                subscriptionStatus: restoredPlan,
                billingFlag: `dispute_won:${dispute.id}`,
                updatedAt: new Date(),
              }).where(eq(users.id, linked.id));
              return;
            }
            if (dispute.status !== "lost") {
              return;
            }
            const saved = parseDisputeFlag(linked.billingFlag);
            const starterDispute = saved
              ? saved.starterOwned && (saved.plan === "starter" || !disputeCharge.invoice)
              : linked.starterOwned && (linked.subscriptionStatus === "starter" || !disputeCharge.invoice);
            const starterRemains = !starterDispute && (saved ? saved.starterOwned : linked.starterOwned);
            await tx.update(users).set({
              starterOwned: starterRemains,
              subscriptionStatus: starterRemains ? "starter" : "free",
              billingFlag: "revoked",
              updatedAt: new Date(),
            }).where(eq(users.id, linked.id));
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          logger.info("Dispute closed", { customer: customerId, status: dispute.status });
          return res.json({ received: true });
        }

        case "price.updated": {
          const price = event.data.object;
          const change = priceChangeFromStripePrice(price, event.data.previous_attributes?.unit_amount);
          if (!change) return res.json({ received: true });
          const outcome = await withProcessedEvent(event, async () => {
            const { pool } = await import("../db/client.mjs");
            await notifySubscribersBeforePriceChange({
              pool,
              sendNotice: sendPriceChangeNotice,
              currentPrice: change.currentPrice,
              newPrice: change.newPrice,
              effectiveDate: price.metadata?.effective_date || "your next renewal",
              priceId: change.priceId,
            });
          });
          if (outcome.duplicate) return res.json({ received: true, duplicate: true });
          return res.json({ received: true });
        }

        default:
          logger.info("Unhandled Stripe event type", { type: event.type });
      }

      await db.insert(webhookEvents).values({
        id: event.id,
        eventType: event.type,
        status: "processed",
        processedAt: new Date(),
      }).onConflictDoNothing();
      return res.json({ received: true });
    } catch (e) {
      logger.error("Webhook handler failed", { ...safeAiRouteError(e, "WEBHOOK_FAILED_6"), eventType: event.type });
      return res.status(500).json({ error: "Webhook handler failed" });
    }
  }
);

router.get("/", (req, res) => {
  res.json({ ok: true, module: "webhook", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
