import { noticeBeforePriceChange } from "../../shared/autoRenewal.mjs";

export async function ensurePriceChangeNoticeTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS price_change_notices (
      user_id uuid NOT NULL,
      price_id text NOT NULL,
      effective_date text NOT NULL,
      sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      PRIMARY KEY (user_id, price_id, effective_date)
    )
  `);
}

export function subscriptionUsesPrice(subscription, priceId) {
  if (!subscription || !priceId) return false;
  if (!["active", "trialing"].includes(subscription.status)) return false;
  const items = subscription.items?.data || [];
  return items.some((item) => item?.price?.id === priceId || item?.plan?.id === priceId);
}

export async function listStripeSubscriptionsForPrice(priceId) {
  if (!priceId || !process.env.STRIPE_SECRET_KEY) return [];
  const { default: Stripe } = await import("stripe");
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });
  const found = [];
  for (const status of ["active", "trialing"]) {
    let startingAfter;
    for (let page = 0; page < 20; page += 1) {
      const batch = await stripe.subscriptions.list({
        price: priceId,
        status,
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      found.push(...batch.data);
      if (!batch.has_more || batch.data.length === 0) break;
      startingAfter = batch.data[batch.data.length - 1].id;
    }
  }
  return found;
}

export async function notifySubscribersBeforePriceChange({
  pool,
  sendNotice,
  listSubscriptions = listStripeSubscriptionsForPrice,
  currentPrice,
  newPrice,
  effectiveDate,
  priceId,
} = {}) {
  if (!currentPrice || !newPrice || !effectiveDate) {
    throw new Error("currentPrice, newPrice, and effectiveDate are required");
  }
  if (!priceId) return { notice: noticeBeforePriceChange({ currentPrice, newPrice, effectiveDate }), sent: [] };
  await ensurePriceChangeNoticeTable(pool);
  const subscriptions = (await listSubscriptions(priceId)).filter((subscription) => subscriptionUsesPrice(subscription, priceId));
  const customerIds = [...new Set(subscriptions.map((subscription) => subscription.customer).filter(Boolean))];
  if (customerIds.length === 0) {
    return { notice: noticeBeforePriceChange({ currentPrice, newPrice, effectiveDate }), sent: [] };
  }
  const subscribers = await pool.query(
    `SELECT id, email, name FROM users
     WHERE stripe_customer_id = ANY($1::text[])
       AND email IS NOT NULL`,
    [customerIds],
  );
  const notice = noticeBeforePriceChange({ currentPrice, newPrice, effectiveDate });
  const sent = [];
  for (const user of subscribers.rows) {
    const claimed = await pool.query(
      `INSERT INTO price_change_notices (user_id, price_id, effective_date)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, price_id, effective_date) DO NOTHING
       RETURNING user_id`,
      [user.id, priceId, effectiveDate],
    );
    if (claimed.rowCount === 0) continue;
    const result = await sendNotice(user.email, user.name || "", { notice, currentPrice, newPrice, effectiveDate });
    if (result?.success === false) {
      await pool.query(
        `DELETE FROM price_change_notices WHERE user_id = $1 AND price_id = $2 AND effective_date = $3`,
        [user.id, priceId, effectiveDate],
      );
      continue;
    }
    sent.push(user.id);
  }
  return { notice, sent };
}

export function priceChangeFromStripePrice(price, previousAmount) {
  const nextAmount = price?.unit_amount;
  if (!Number.isInteger(nextAmount) || !Number.isInteger(previousAmount) || nextAmount === previousAmount) return null;
  const format = (amount) => `$${(amount / 100).toFixed(2)}`;
  return {
    priceId: price.id,
    currentPrice: format(previousAmount),
    newPrice: format(nextAmount),
  };
}
