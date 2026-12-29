// Launch switches for the pricing pages.
// SHOW_YEARLY_BILLING: show the Monthly/Yearly toggle. Keep false until yearly prices are
//   confirmed in Stripe and the yearly renewal reminder email is in place.
// STARTER_PURCHASE_ENABLED: allow buying the one-time Starter plan. Keep false until the
//   Stripe webhook grants Starter after a one-time payment. The server also blocks Starter
//   checkout unless the STARTER_CHECKOUT_ENABLED secret is "true".
export const SHOW_YEARLY_BILLING = false;
export const STARTER_PURCHASE_ENABLED = false;
