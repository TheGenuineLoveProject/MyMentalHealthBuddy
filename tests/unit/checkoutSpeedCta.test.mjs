import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pricing = readFileSync("client/src/pages/Pricing.jsx", "utf8");
const billing = readFileSync("server/routes/billing.mjs", "utf8");

describe("pricing Pro trial CTA", () => {
  it("keeps one checkout-starting Pro trial button and uses the hero as a scroll shortcut", () => {
    expect(pricing).toContain("data-testid={`button-choose-${tier.name.toLowerCase()}`}");
    expect(pricing).toContain('id={tier.name === "Pro" ? "pro-plan-card" : undefined}');
    expect(pricing).toContain("See the Pro trial");
    expect(pricing).toContain('document.querySelector(\'[data-testid="checkbox-renewal-consent"]\')');
    expect(pricing).toContain("pricingHeroScrollBehavior()");
    expect(pricing).toContain('scrollIntoView({ behavior, block: "center" })');
    expect(pricing).toContain("checkbox-renewal-consent");
    const heroAttr = pricing.indexOf('data-testid="button-choose-pro-mobile"');
    const heroButton = pricing.slice(pricing.lastIndexOf("<button", heroAttr), pricing.indexOf("</button>", heroAttr));
    expect(heroAttr).toBeGreaterThan(-1);
    expect(heroButton).toContain("See the Pro trial");
    expect(heroButton).not.toContain("startCheckout");
    expect(pricing).toContain('onClick={() => startCheckout(tier.planId)}');
    expect(pricing).toContain('interval: planId === "starter" ? "one_time" : planId === "pro" ? interval : "monthly"');
    expect(pricing).toContain("setCheckingOut(true)");
    expect(pricing).toContain("Redirecting");
  });
});

describe("Pro checkout session creation", () => {
  it("reuses one subscription list and does not ALTER consent columns on every request", () => {
    const checkout = billing.slice(billing.indexOf('router.post("/checkout"'), billing.indexOf('router.post("/portal"'));
    expect(checkout).toContain("listCustomerSubscriptions");
    expect(checkout).toContain("customerHadSubscriptionFromList(await listCustomerSubscriptions())");
    const helper = billing.slice(billing.indexOf("const listCustomerSubscriptions"), billing.indexOf("if (checkoutMode === \"subscription\")"));
    expect(helper.match(/stripe\.subscriptions\.list/g) || []).toHaveLength(1);
    expect(checkout).toContain("ensureAutoRenewalConsentColumns");
    expect(checkout).not.toContain("ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_renewal_consent_at");
    expect(billing).toContain("autoRenewalConsent !== true");
    expect(checkout).toContain("trial_period_days: trialDays");
    expect(checkout).toContain("STRIPE_PRICE_PRO_YEARLY");
  });
});
