#!/usr/bin/env bash
# Read-only: shows which Stripe price each STRIPE_PRICE_* secret points to (amount, interval, product).
# Run in the Replit Shell:  cd /home/runner/workspace && bash check-prices.sh
# It only reads from Stripe. It prints price IDs and amounts, never the secret key.
cd "${MMHB_ROOT:-/home/runner/workspace}" || exit 1
node --input-type=commonjs - <<'NODE_EOF'
const key = process.env.STRIPE_SECRET_KEY;
if (!key) { console.log("STRIPE_SECRET_KEY is not set in this Shell. Copy the price secrets from Deployments → Secrets instead."); process.exit(0); }
const Stripe = require("stripe");
const stripe = new Stripe(key);
const names = ["STRIPE_PRICE_PRO_MONTHLY", "STRIPE_PRICE_PRO", "STRIPE_PRICE_PRO_YEARLY", "STRIPE_PRICE_ELITE_MONTHLY", "STRIPE_PRICE_ELITE", "STRIPE_PRICE_ELITE_YEARLY", "STRIPE_PRICE_STARTER"];
(async () => {
  console.log("Key mode:", key.startsWith("sk_live") || key.startsWith("rk_live") ? "LIVE" : "TEST");
  for (const n of names) {
    const id = process.env[n];
    if (!id) { console.log(n.padEnd(28), "not set"); continue; }
    try {
      const p = await stripe.prices.retrieve(id, { expand: ["product"] });
      const amt = (p.unit_amount / 100).toFixed(2);
      console.log(n.padEnd(28), id, "$" + amt, p.recurring ? "per " + p.recurring.interval : "one-time", "|", p.product && p.product.name, p.active ? "" : "(INACTIVE)");
    } catch (e) { console.log(n.padEnd(28), id, "ERROR:", e.message); }
  }
  console.log("Pro monthly checkout uses STRIPE_PRICE_PRO_MONTHLY, or STRIPE_PRICE_PRO if that is not set. It should show $12.99 per month.");
})();
NODE_EOF
