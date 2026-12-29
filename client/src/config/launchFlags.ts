// Launch switches for the pricing pages.
// SHOW_YEARLY_BILLING: show the Monthly/Yearly toggle. Keep false until yearly prices are
//   confirmed in Stripe and the yearly renewal reminder email is in place.
// STARTER_PURCHASE_ENABLED: show the one-time Starter plan. The server still blocks Starter
//   checkout unless the STARTER_CHECKOUT_ENABLED secret is "true".
// ELITE_PURCHASE_ENABLED: show Elite checkout. The server still blocks Elite checkout unless
//   the ELITE_CHECKOUT_ENABLED secret is "true".
export const SHOW_YEARLY_BILLING = false;
export const STARTER_PURCHASE_ENABLED = true;
export const ELITE_PURCHASE_ENABLED = true;
