import { ELITE_PURCHASE_ENABLED, STARTER_PURCHASE_ENABLED } from "@/config/launchFlags";

const KEY = "mmhb:pending-plan";

export type PendingPlan = { plan: "pro" | "starter" | "elite"; interval: "monthly" | "yearly" };

export function allowedPlan(plan: string | null, interval: string | null): PendingPlan | null {
  const normalizedInterval = interval === "yearly" ? "yearly" : interval === "monthly" || !interval ? "monthly" : null;
  if (!normalizedInterval) return null;
  if (plan === "pro") return { plan: "pro", interval: normalizedInterval };
  if (plan === "starter" && STARTER_PURCHASE_ENABLED) return { plan: "starter", interval: "monthly" };
  if (plan === "elite" && ELITE_PURCHASE_ENABLED) return { plan: "elite", interval: "monthly" };
  return null;
}

export function rememberPlan(plan: string, interval: string) {
  const allowed = allowedPlan(plan, interval);
  if (!allowed) return null;
  try { sessionStorage.setItem(KEY, JSON.stringify(allowed)); } catch { /* storage may be denied */ }
  return allowed;
}

export function readPendingPlan(): PendingPlan | null {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = allowedPlan(params.get("plan"), params.get("interval"));
  if (fromQuery) return fromQuery;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return allowedPlan(parsed?.plan, parsed?.interval);
  } catch {
    return null;
  }
}

export function checkoutPath(plan: PendingPlan) {
  // Return to pricing with the chosen plan and interval. Do not auto-start
  // checkout: California auto-renew rules need the buyer to tick consent.
  return `/pricing?plan=${plan.plan}&interval=${plan.interval}`;
}

export function clearPendingPlan() {
  try { sessionStorage.removeItem(KEY); } catch { /* noop */ }
}
