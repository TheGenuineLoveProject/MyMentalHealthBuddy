import { sendTrialEndingReminder } from "../services/email.mjs";

export async function notifyTrialWillEnd(subscription, user, sendEmail = sendTrialEndingReminder) {
  if (!subscription?.customer || subscription.status !== "trialing" || !user?.email) {
    return { sent: false };
  }
  const reminder = await sendEmail(user.email, user.name || "", {
    trialEnd: subscription.trial_end || null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
  });
  return { sent: reminder?.success !== false, reminder };
}

export function annualRenewalIsDue(periodEndSeconds, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!periodEndSeconds) return false;
  const days = (periodEndSeconds - nowSeconds) / 86400;
  return days >= 15 && days <= 45;
}
