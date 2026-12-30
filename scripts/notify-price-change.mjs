#!/usr/bin/env node
// Email current Pro and Elite subscribers before a price change takes effect.
// Usage:
//   node scripts/notify-price-change.mjs --current '$12.99' --new '$14.99' --effective 'March 1, 2027'

import { pool } from "../server/db/client.mjs";
import { sendPriceChangeNotice } from "../server/services/email.mjs";
import { notifySubscribersBeforePriceChange } from "../server/billing/priceChangeNotice.mjs";

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

const currentPrice = arg("--current");
const newPrice = arg("--new");
const effectiveDate = arg("--effective");
const priceId = arg("--price-id");

if (!currentPrice || !newPrice || !effectiveDate || !priceId) {
  console.error("Usage: node scripts/notify-price-change.mjs --price-id price_123 --current '$12.99' --new '$14.99' --effective 'March 1, 2027'");
  process.exit(1);
}

const result = await notifySubscribersBeforePriceChange({
  pool,
  sendNotice: sendPriceChangeNotice,
  currentPrice,
  newPrice,
  effectiveDate,
  priceId,
});

console.log(`Price-change notice sent to ${result.sent.length} subscriber(s).`);
await pool.end();
