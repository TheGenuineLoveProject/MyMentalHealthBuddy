import { PRO_MONTHLY_PRICE, PRO_YEARLY_PRICE } from "../config/launchFlags";

export function proIntervalPriceLabel(interval) {
  return interval === "yearly"
    ? `$${PRO_YEARLY_PRICE.toFixed(2)}/year`
    : `$${PRO_MONTHLY_PRICE.toFixed(2)}/month`;
}

export function proTrialContextLine(interval) {
  return `Then ${proIntervalPriceLabel(interval)}, plus any tax. Cancel anytime in Account → Billing.`;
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
