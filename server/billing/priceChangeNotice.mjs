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

export async function notifySubscribersBeforePriceChange({
  pool,
  sendNotice,
  currentPrice,
  newPrice,
  effectiveDate,
  priceId = "pro",
} = {}) {
  if (!currentPrice || !newPrice || !effectiveDate) {
    throw new Error("currentPrice, newPrice, and effectiveDate are required");
  }
  await ensurePriceChangeNoticeTable(pool);
  const subscribers = await pool.query(
    `SELECT id, email, name FROM users
     WHERE subscription_status IN ('pro', 'elite')
       AND email IS NOT NULL`,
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
