export function planFromUserRow(row) {
  if (!row) return "free";
  const status = row.subscription_status || row.subscriptionStatus || "free";
  const expiresAt = row.subscription_expires_at || row.subscriptionExpiresAt || null;
  const active = expiresAt == null || (!Number.isNaN(new Date(expiresAt).getTime()) && new Date(expiresAt) > new Date());
  if (!active) return "free";
  if (["starter", "pro", "elite"].includes(status)) return status;
  return "free";
}
