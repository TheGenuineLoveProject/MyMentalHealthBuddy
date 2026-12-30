export function planStillActive(subscriptionExpiresAt, now = new Date()) {
  if (!subscriptionExpiresAt) return true;
  const expiresAt = new Date(subscriptionExpiresAt);
  return !Number.isNaN(expiresAt.getTime()) && expiresAt > now;
}

export function paidPlanActive(subscriptionStatus, subscriptionExpiresAt, now = new Date()) {
  const paid = subscriptionStatus === "pro" || subscriptionStatus === "elite";
  return paid && planStillActive(subscriptionExpiresAt, now);
}
