import Stripe from "stripe";

export const STRIPE_API_VERSION = "2024-06-20";

let stripe = null;
let cachedKey = null;

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (!key) return null;
  if (!stripe || cachedKey !== key) {
    stripe = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
    cachedKey = key;
  }
  return stripe;
}
