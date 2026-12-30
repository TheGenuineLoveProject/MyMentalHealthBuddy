import { useAuth } from "@/context/AuthContext";
import { FEATURE_ACCESS } from "@/config/featureAccess";
import { paidPlanActive } from "@/lib/featureAccessExpiry";

export function useFeatureAccess(featureKey) {
  const { subscriptionStatus, user } = useAuth();
  const expiresAt = user?.subscriptionExpiresAt || null;
  const proAccess = paidPlanActive(subscriptionStatus, expiresAt);

  const feature = FEATURE_ACCESS[featureKey];

  if (!feature) {
    return {
      allowed: true,
      reason: "unknown_feature",
      feature: null,
      subscriptionStatus,
    };
  }

  const requiredPlan = feature.requiredPlan || "free";
  const allowed =
    requiredPlan === "free" ||
    (requiredPlan === "pro" && proAccess);

  return {
    allowed,
    reason: allowed ? "access_granted" : "upgrade_required",
    feature,
    subscriptionStatus,
    isPro: proAccess,
    requiredPlan,
    freeLimit: feature.freeLimit ?? null,
    proLimit: feature.proLimit ?? null,
  };
}

export function checkFeatureAccess(featureKey, subscriptionStatus, subscriptionExpiresAt = null) {
  const feature = FEATURE_ACCESS[featureKey];
  if (!feature) return { allowed: true, reason: "unknown_feature" };

  const isPro = paidPlanActive(subscriptionStatus, subscriptionExpiresAt);
  const requiredPlan = feature.requiredPlan || "free";
  const allowed = requiredPlan === "free" || (requiredPlan === "pro" && isPro);

  return {
    allowed,
    reason: allowed ? "access_granted" : "upgrade_required",
    requiredPlan,
  };
}
