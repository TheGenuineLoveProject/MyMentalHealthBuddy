import { PRO_MONTHLY_PRICE, PRO_YEARLY_PRICE } from "../config/launchFlags";
import { formatTrialLength } from "../config/promo";

export function proIntervalPriceLabel(interval) {
  return interval === "yearly"
    ? `$${PRO_YEARLY_PRICE.toFixed(2)}/year`
    : `$${PRO_MONTHLY_PRICE.toFixed(2)}/month`;
}

export function isReturningProSubscriber(user) {
  if (!user || typeof user !== "object") return false;
  const status = user.subscriptionStatus || user.subscription_status;
  if (status === "pro" || status === "elite") return true;
  if (user.subscriptionExpiresAt || user.subscription_expires_at) return true;
  if (user.billingFlag || user.billing_flag) return true;
  return false;
}

export function offersProTrial(trialDays, returning = false) {
  return Number(trialDays) > 0 && returning !== true;
}

export function proTrialContextHeading(trialDays, returning = false) {
  if (returning) return "Continue to MMHB Pro";
  if (trialDays == null) return "MMHB Pro";
  if (!offersProTrial(trialDays, returning)) return "Continue to MMHB Pro";
  const days = Number(trialDays);
  if (days % 30 === 0) return `Start your ${formatTrialLength(days)} Pro trial`;
  return `Start your ${days}-day Pro trial`;
}

export function proTrialContextLine(interval, trialDays = 7, returning = false) {
  const price = proIntervalPriceLabel(interval);
  if (trialDays == null && !returning) {
    return `${price}, plus any tax. Cancel anytime in Account → Billing.`;
  }
  if (!offersProTrial(trialDays, returning)) {
    return `${price}, plus any tax. Cancel anytime in Account → Billing.`;
  }
  return `Then ${price}, plus any tax. Cancel anytime in Account → Billing.`;
}

export function readProPlanFromSearch(search = "") {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("plan") !== "pro") return null;
  return { plan: "pro", interval: params.get("interval") === "yearly" ? "yearly" : "monthly" };
}

export function authPathWithPlan(path, search = "") {
  const pending = readProPlanFromSearch(search);
  if (!pending) return path;
  return `${path}?plan=${pending.plan}&interval=${pending.interval}`;
}

export function shouldBlockProCheckout(planId, renewalConsent) {
  return planId === "pro" && renewalConsent !== true;
}

export function signedOutProLoginPath(planId, interval) {
  return `/login?plan=${encodeURIComponent(planId)}&interval=${interval}`;
}
