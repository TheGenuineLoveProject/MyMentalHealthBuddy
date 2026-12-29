import { sql } from "drizzle-orm";

// Transaction-local limits cannot leak into pooled authentication connections.
// PostgreSQL cancels work even when a disconnected HTTP client cannot cancel it.
export async function boundedBillingRead(db, query) {
  return db.transaction(async transaction => {
    await transaction.execute(sql`SET LOCAL lock_timeout = '1500ms'`);
    await transaction.execute(sql`SET LOCAL statement_timeout = '5000ms'`);
    return transaction.execute(query);
  });
}

export function billingUnavailable(res) {
  return res.status(503).json({
    ok: false,
    code: "BILLING_DATA_UNAVAILABLE",
    message: "Subscription reporting is temporarily unavailable. Please retry.",
  });
}
