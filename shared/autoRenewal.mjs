export const AUTO_RENEWAL_TERMS_VERSION = "2026-12-30.1";

export const AUTO_RENEWAL_TERMS =
  "7-day free trial, then $12.99/mo or $79.99/yr, renews until cancelled, cancel online anytime in Account > Billing.";

export function noticeBeforePriceChange({ currentPrice, newPrice, effectiveDate }) {
  return `Your Pro price will change from ${currentPrice} to ${newPrice} on ${effectiveDate}. You can cancel online anytime in Account > Billing before that date.`;
}
