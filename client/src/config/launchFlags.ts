// Launch switches for the pricing pages.
// SHOW_YEARLY_BILLING: show the Pro monthly/yearly toggle. Yearly is Pro only.
// STARTER_PURCHASE_ENABLED: Starter is no longer sold. Keep false.
// ELITE_PURCHASE_ENABLED: Elite is coming soon. Keep false so buy buttons stay off.
export const SHOW_YEARLY_BILLING = true;
export const STARTER_PURCHASE_ENABLED = false;
export const ELITE_PURCHASE_ENABLED = false;

export const PRO_MONTHLY_PRICE = 12.99;
export const PRO_YEARLY_PRICE = 79.99;
export const PRO_YEARLY_SAVINGS = Number((PRO_MONTHLY_PRICE * 12 - PRO_YEARLY_PRICE).toFixed(2));
