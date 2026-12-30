import { annualRenewalIsDue } from "./trialReminder.mjs";

const DAY_MS = 86400 * 1000;

export async function ensureAnnualRenewalReminderTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS annual_renewal_reminders (
      user_id uuid NOT NULL,
      period_end timestamptz NOT NULL,
      sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (user_id, period_end)
    )
  `);
}

export function yearlyPeriodEndSeconds(subscription) {
  const interval = subscription?.items?.data?.[0]?.price?.recurring?.interval
    || subscription?.items?.data?.[0]?.plan?.interval
    || subscription?.plan?.interval;
  if (interval !== "year") return null;
  return subscription.current_period_end || null;
}

export async function sendDueAnnualRenewalReminders({
  pool,
  listSubscriptions,
  sendReminder,
  now = new Date(),
} = {}) {
  await ensureAnnualRenewalReminderTable(pool);
  const subscriptions = await listSubscriptions();
  const sent = [];
  for (const subscription of subscriptions) {
    const periodEnd = yearlyPeriodEndSeconds(subscription);
    if (!annualRenewalIsDue(periodEnd, Math.floor(now.getTime() / 1000))) continue;
    if (!subscription.customer) continue;
    const users = await pool.query(
      `SELECT id, email, name FROM users WHERE stripe_customer_id = $1 LIMIT 1`,
      [subscription.customer],
    );
    const user = users.rows[0];
    if (!user?.email) continue;
    const periodEndAt = new Date(periodEnd * 1000);
    const claimed = await pool.query(
      `INSERT INTO annual_renewal_reminders (user_id, period_end)
       VALUES ($1, $2)
       ON CONFLICT (user_id, period_end) DO NOTHING
       RETURNING user_id`,
      [user.id, periodEndAt.toISOString()],
    );
    if (claimed.rowCount === 0) continue;
    const result = await sendReminder(user.email, user.name || "", { renewsAt: periodEnd });
    if (result?.success === false) {
      await pool.query(
        `DELETE FROM annual_renewal_reminders WHERE user_id = $1 AND period_end = $2`,
        [user.id, periodEndAt.toISOString()],
      );
      continue;
    }
    sent.push({ userId: user.id, periodEnd });
  }
  return sent;
}

export function startAnnualRenewalReminderJob({ pool, listSubscriptions, sendReminder, intervalMs = DAY_MS } = {}) {
  const run = () => sendDueAnnualRenewalReminders({ pool, listSubscriptions, sendReminder }).catch((error) => {
    console.warn("[SERVER] annual renewal reminder sweep skipped:", error?.message || error);
  });
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  setTimeout(run, 45_000).unref?.();
  return timer;
}
