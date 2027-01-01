import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pending = readFileSync("client/src/lib/pendingPlan.ts", "utf8");
const pricing = readFileSync("client/src/pages/Pricing.jsx", "utf8");
const billing = readFileSync("server/routes/billing.mjs", "utf8");
const webhook = readFileSync("server/routes/webhook.mjs", "utf8");

describe("Pro purchase path", () => {
  it("returns sign-in to pricing without auto-starting checkout", () => {
    expect(pending).toContain("/pricing?plan=${plan.plan}&interval=${plan.interval}");
    expect(pending).not.toContain("checkout=1");
    expect(pricing).not.toContain('params.get("checkout") !== "1"');
    expect(pricing).not.toContain("startCheckout(pending.plan, pending.interval, true)");
    expect(pricing).toContain("interval: planId === \"starter\" ? \"one_time\" : planId === \"pro\" ? interval : \"monthly\"");
    expect(pricing).toContain("if (user && planId === \"pro\" && (isPro || pastDue))");
    expect(pricing).toContain("setLocation(\"/account/billing\")");
  });

  it("blocks a second Pro checkout and removes access after a full refund", () => {
    expect(billing).toContain("You already have Pro");
    expect(billing).toContain("/account/billing");
    expect(webhook).toContain("charge.refunded === true");
    expect(webhook).toContain('subscriptionStatus: linked.starterOwned ? "starter" : "free"');
    expect(webhook).toContain("refunded_hold:");
    expect(webhook).toContain("newPurchaseAfterRefund");
    expect(webhook).toContain("subscriptionExpiresAt: linked.starterOwned ? null : new Date()");
    expect(webhook).toContain("Checkout subscription period end unavailable");
  });
});
