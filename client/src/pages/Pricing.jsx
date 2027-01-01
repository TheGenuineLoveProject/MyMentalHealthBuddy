// PHASE116K_PRICING_VISUAL_CONVERSION_POLISH_PATCH
import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { Link, useLocation } from "wouter";
import { Check, Star, Crown, Gem, ArrowLeft, Loader2, Heart, Shield, Users, Mail, ArrowRight } from "lucide-react";
import SEO from "../components/SEO";
import SafetyFooter from "../components/ui/ReflectionFooter";
import AutoRenewDisclosure from "@/legal/AutoRenewDisclosure";
import PricingFAQ from "../sections/PricingFAQ.jsx";
import { TrustSignals } from "../components/benefits";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/api";
import { recordFunnelEvent } from "@/lib/funnel";
import { trackUmamiCheckoutStart } from "@/lib/umami";
import { clearPendingPlan, readPendingPlan, rememberPlan } from "@/lib/pendingPlan";
import { allowIntentionalLeave } from "@/lib/intentionalLeave";
import { shouldBlockProCheckout, signedOutProLoginPath } from "@/lib/proCheckoutCopy";
import { pricingHeroScrollBehavior } from "@/lib/pricingHeroScroll";
import PastDueNotice from "@/components/billing/PastDueNotice";
import { useProTrialDays, formatTrialLength } from "@/config/promo";
import { SHOW_YEARLY_BILLING, STARTER_PURCHASE_ENABLED, ELITE_PURCHASE_ENABLED, PRO_YEARLY_SAVINGS } from "@/config/launchFlags";
import { STARTER_DAILY_MESSAGES, STARTER_PRICE_LABEL } from "@shared/starter";
import "@/styles/glp-pane.css";

const freeTier = {
  name: "Free",
  price: "$0",
  period: "forever",
  description: "Core wellness tools, free forever",
  features: [
    "Mood tracking & journaling",
    "3 free messages per day",
    "Daily reflection prompts",
    "Guided journaling paths",
    "Community affirmation wall",
    "Crisis support resources",
    "Daily wisdom & insights"
  ],
  planId: null,
  icon: Heart,
  popular: false,
};

const proMonthly = {
  name: "Pro",
  cta: "Subscribe to Pro",
  price: "$12.99",
  period: "/month",
  description: "No daily limit on your AI wellness companion. Everything in Free stays included.",
  planId: "pro",
  icon: Crown,
  popular: true,
};

// Only list what a paying member really gets. Pro's difference today is the
// AI companion limit (server: activePro in server/routes/ai.mjs + chatQuota).
const proFeatures = [
  "Everything in Free",
  "Unlimited AI companion messages (Free includes 3 free messages per day)",
  "Cancel anytime; Pro stays on until the end of the period you paid for"
];
const starterTier = {
  name: "Starter",
  cta: "Get Starter",
  price: STARTER_PRICE_LABEL,
  period: "one-time",
  description: "A one-time unlock for more daily AI companion messages.",
  features: [
    "Everything in Free",
    `${STARTER_DAILY_MESSAGES} AI companion messages per day`,
  ],
  planId: "starter",
  icon: Star,
  popular: false,
};

const eliteTier = {
  name: "Elite",
  cta: "Get Elite",
  price: "$29.99",
  period: "/month",
  description: "Unlimited AI companion messages, plus 1-on-1 onboarding and human coaching with Maria.",
  features: [
    "Everything in Pro",
    "Unlimited AI companion messages",
    "Voice affirmations",
    "1-on-1 onboarding and human coaching",
  ],
  planId: "elite",
  icon: Gem,
  popular: false,
};

const eliteComingSoon = {
  name: "Elite",
  price: "Coming soon",
  period: "",
  description: "Coming soon. Elite will be $29.99/month and is not available to buy yet.",
  features: [
    "Everything in Pro",
    "Voice affirmations",
    "A monthly group coaching session with Maria",
  ],
  planId: null,
  comingSoon: true,
  icon: Gem,
  popular: false,
};

const VALUE_BRIDGE = [
  { feature: "AI companion messages", free: "3 free messages per day", paid: "Unlimited" },
  { feature: "Mood tracking & journaling", free: true, paid: true },
  { feature: "Daily reflection & guided journaling", free: true, paid: true },
  { feature: "Community affirmation wall", free: true, paid: true },
  { feature: "Crisis support resources", free: true, paid: true },
];

export default function Pricing() {
  const { user, isPro, billingFlag } = useAuth();
  const pastDue = billingFlag === "past_due";
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const [checkingOut, setCheckingOut] = useState(false);
  const [renewalConsent, setRenewalConsent] = useState(false);
  const [billingPeriod, setBillingPeriod] = useState("monthly");
  const [email, setEmail] = useState("");
  const [emailSubmitted, setEmailSubmitted] = useState(false);
  // 0 unless the server offers the Pro free trial (PRO_TRIAL_DAYS, default 7).
  const proTrialDays = useProTrialDays();

  useEffect(() => {
    // Analytics beacon only. Without a Bearer token the server requires the CSRF
    // token (x-csrf-token must match the csrf_secret cookie), so fetch it from the
    // existing endpoint first, the same way privateHistoryRequest.js does.
    // If the token cannot be confirmed, skip the beacon. CSRF checks are unchanged.
    let cancelled = false;
    (async () => {
      try {
        const pricingViewToken = getAuthToken();
        const headers = {};
        if (pricingViewToken) {
          headers.Authorization = `Bearer ${pricingViewToken}`;
        } else {
          const tokenRes = await fetch("/api/session-boundary/csrf-token", {
            credentials: "include",
            cache: "no-store",
          });
          const tokenData = await tokenRes.json().catch(() => null);
          if (
            !tokenRes.ok ||
            tokenData?.ok !== true ||
            typeof tokenData.csrfToken !== "string" ||
            tokenData.csrfToken.length < 32
          ) {
            return;
          }
          headers["x-csrf-token"] = tokenData.csrfToken;
        }
        if (cancelled) return;
        await fetch("/api/billing/pricing-view", {
          method: "POST",
          credentials: "include",
          headers,
        });
      } catch {
        // Never block the pricing page.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const tiers = [
    freeTier,
    ...(STARTER_PURCHASE_ENABLED ? [starterTier] : []),
    {
      ...proMonthly,
      price: billingPeriod === "yearly" ? "$79.99" : "$12.99",
      period: billingPeriod === "yearly" ? "/year" : "/month",
      features: proFeatures,
    },
    ELITE_PURCHASE_ENABLED ? eliteTier : eliteComingSoon,
  ];
  const startCheckout = async (planId = "pro", intervalOverride, resumed = false) => {
    const interval = intervalOverride || (planId === "pro" && billingPeriod === "yearly" ? "yearly" : "monthly");
    if (planId === "pro" && !resumed) {
      trackUmamiCheckoutStart(interval === "yearly" ? "yearly" : "monthly");
    }
    if (user && planId === "pro" && (isPro || pastDue)) {
      setLocation("/account/billing");
      return;
    }

    if (shouldBlockProCheckout(planId, renewalConsent)) {
      toast({
        title: "Confirm the renewal terms",
        description: "Tick the renewal-terms box before starting checkout.",
      });
      document.querySelector('[data-testid="checkbox-renewal-consent"]')?.focus();
      return;
    }

    if (!user) {
      rememberPlan(planId, interval);
      setLocation(signedOutProLoginPath(planId, interval));
      return;
    }

    setCheckingOut(true);
    try {
      const checkoutToken = getAuthToken();
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(checkoutToken ? { Authorization: `Bearer ${checkoutToken}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          plan: planId,
          interval: planId === "starter" ? "one_time" : planId === "pro" ? interval : "monthly",
          ...(planId === "pro" ? { autoRenewalConsent: renewalConsent, termsVersion: "2026-12-30.1" } : {}),
        }),
      });

      const data = await res.json();
      if (data.url) {
        if (planId === "pro" && proTrialDays > 0 && !data.portal) recordFunnelEvent("trial_start");
        allowIntentionalLeave();
        window.location.href = data.url;
      } else {
        toast({
          title: "Checkout unavailable",
          description: data.error || data.message || "Unable to start checkout. Please try again.",
          variant: "destructive"
        });
        setCheckingOut(false);
      }
    } catch (error) {
      toast({
        title: "Connection error",
        description: "Unable to connect to payment service. Please try again.",
        variant: "destructive"
      });
      setCheckingOut(false);
    }
  };

  useEffect(() => {
    const pending = readPendingPlan();
    if (!pending) return;
    if (pending.interval === "yearly") setBillingPeriod("yearly");
    if (pending.interval === "monthly") setBillingPeriod("monthly");
    // Keep the choice visible after sign-in. Never auto-start checkout and
    // never pre-tick the renewal consent box.
    if (user) clearPendingPlan();
  }, [user]);

  const submitEmail = (e) => {
    e.preventDefault();
    if (!email || !email.includes("@")) return;
    try {
      window.localStorage.setItem("mmhb-pricing-lead", JSON.stringify({ email, at: Date.now() }));
    } catch { /* private mode */ }
    setEmailSubmitted(true);
    toast({ title: "You're on the list", description: "We'll send a gentle nudge when you're ready." });
  };

  return (
  <WellnessPageShell
    benefits={pickBenefits(["agency","calm","clarity","selfRespect","meaning"], 5)}
    clarity={{
      what: "A self-paced reflection tool you control.",
      why: "To support clarity, values alignment, and gentle next steps.",
      who: "For adults (18+) who want educational wellness tools (not medical care).",
      when: "Anytime you want a small reset or a thoughtful pause.",
      where: "Anywhere you can breathe and write for 1–5 minutes.",
      how: "Pick one prompt, answer briefly, stop whenever you want."
    }}
    examples={[
      { label: "Beginner", examples: ["Write one honest sentence about how you feel.", "Name one value you want to protect today."] },
      { label: "Intermediate", examples: ["Describe the situation + the need underneath it.", "Write a boundary you could try in one sentence."] },
      { label: "Advanced", examples: ["Identify a pattern and the smallest experiment to change it.", "Write a compassionate reframe and one measurable step."] }
    ]}
  >

      <div className="hxos-vnext relative" style={{ background: 'var(--glp-paper, #F7F1E8)' }}>
      <SEO
        title="Pricing - MyMentalHealthBuddy"
        description="Free, plus a 7-day Pro trial. Pro is $12.99/month or $79.99/year. Elite is coming soon. Cancel anytime."
      />

        <div className="relative z-10 py-6 md:py-16 px-4 md:px-6 pb-28 md:pb-16">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium transition-colors mb-4 md:mb-10 hover:opacity-80"
            style={{ color: 'var(--glp-sage-deep)' }}
            data-testid="link-back-home"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>

          {pastDue ? <PastDueNotice /> : null}

          {/* Hero */}
          <div className="text-center mb-6 md:mb-12 animate-fade-in-up">
            <h1 className="text-[1.75rem] sm:text-[2.5rem] md:text-[3rem] font-bold mb-3 md:mb-6 font-display leading-tight" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-pricing-title">
              Continue Your Journey <span>With Lumi</span>
            </h1>
            <p className="hidden md:block text-base max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--glp-ink)', fontSize: '1rem' }} data-testid="text-pricing-subtitle">
              Free includes journaling, check-ins, Calming Scenes, and 3 AI companion messages a day.
              Pro removes that daily limit. Pro is $12.99/month or $79.99/year, with a 7-day free trial.
              A card is required. After you pay, you land on your dashboard with a Start here path.
              Manage or cancel anytime in Account → Billing → Manage subscription. Elite is coming soon.
            </p>
            <p className="md:hidden text-base max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--glp-ink)', fontSize: '1rem' }} data-testid="text-pricing-subtitle-mobile">
              Free includes journaling and 3 AI messages a day. Pro is $12.99/month or $79.99/year, with a 7-day free trial. Cancel anytime in Account → Billing.
            </p>
            {!isPro && !pastDue ? (
              <div className="md:hidden mt-4">
                {/* Hero shortcut only. Checkout stays on the Pro card so the
                    renewal-consent checkbox and the chosen interval stay together. */}
                <button
                  type="button"
                  onClick={() => {
                    const behavior = pricingHeroScrollBehavior();
                    const consent = document.querySelector('[data-testid="checkbox-renewal-consent"]');
                    const checkout = document.querySelector('[data-testid="button-choose-pro"]');
                    const target = consent instanceof HTMLElement ? consent : checkout;
                    if (target instanceof HTMLElement) {
                      target.scrollIntoView({ behavior, block: "center" });
                      if (consent instanceof HTMLElement) consent.focus({ preventScroll: true });
                      return;
                    }
                    document.getElementById("pro-plan-card")?.scrollIntoView({ behavior, block: "start" });
                  }}
                  className="w-full py-3.5 px-6 rounded-full font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, var(--glp-gold), var(--glp-gold-dark))", color: "#ffffff" }}
                  data-testid="button-choose-pro-mobile"
                >
                  {proTrialDays > 0 ? "See the Pro trial" : "See Pro"}
                </button>
              </div>
            ) : null}
            {SHOW_YEARLY_BILLING ? (
              <div className="mt-4 flex items-center justify-center gap-2" data-testid="pricing-yearly-toggle">
                <button type="button" onClick={() => setBillingPeriod("monthly")} aria-pressed={billingPeriod === "monthly"} className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: billingPeriod === "monthly" ? "var(--glp-sage-deep)" : "white", color: billingPeriod === "monthly" ? "white" : "var(--glp-sage-deep)", whiteSpace: "nowrap", overflowWrap: "normal", minWidth: "5.75rem" }}>Monthly</button>
                <button type="button" onClick={() => setBillingPeriod("yearly")} aria-pressed={billingPeriod === "yearly"} className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: billingPeriod === "yearly" ? "var(--glp-sage-deep)" : "white", color: billingPeriod === "yearly" ? "white" : "var(--glp-sage-deep)", whiteSpace: "nowrap", overflowWrap: "normal", minWidth: "5.75rem" }}>Yearly</button>
                <span className="text-sm" data-testid="pricing-yearly-savings">Save ${PRO_YEARLY_SAVINGS.toFixed(2)} a year with Pro yearly</span>
              </div>
            ) : null}
            {STARTER_PURCHASE_ENABLED ? (
              <p className="mt-2 text-sm" data-testid="pricing-starter-offer">Starter is a one-time {STARTER_PRICE_LABEL} unlock for {STARTER_DAILY_MESSAGES} AI companion messages a day.</p>
            ) : null}

            {/* V30 — Social proof stat */}
            <div className="mt-8 hidden sm:flex flex-wrap items-center justify-center gap-3 sm:gap-6" data-testid="row-social-proof">
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-sm" style={{ border: '1px solid var(--glp-sage-20)' }}>
                <Users className="w-4 h-4" style={{ color: 'var(--glp-sage-deep)' }} aria-hidden="true" />
                <span className="text-sm font-semibold" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-stat-users">Self-guided check-ins</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-sm" style={{ border: '1px solid var(--glp-sage-20)' }}>
                <Star className="w-4 h-4 fill-current" style={{ color: 'var(--glp-gold-dark)' }} aria-hidden="true" />
                <span className="text-sm font-semibold" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-stat-rating">Reflection at your pace</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-sm" style={{ border: '1px solid var(--glp-sage-20)' }}>
                <Shield className="w-4 h-4" style={{ color: 'var(--glp-sage-deep)' }} aria-hidden="true" />
                <span className="text-sm font-semibold" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-stat-privacy">Private by default</span>
              </div>
            </div>

          </div>

          {/* Tier cards — V28: white cards, circle icons, sage gradient buttons */}
          <div className="pricing-tier-grid" style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', maxWidth: '48rem', margin: '0 auto' }} data-testid="grid-pricing-tiers">
            {tiers.map((tier, index) => {
              const Icon = tier.icon;
              return (
                <div
                  key={tier.name}
                  className="rounded-3xl p-8 relative animate-fade-in-scale transition-all hover:-translate-y-1"
                  style={{
                    animationDelay: `${index * 100}ms`,
                    position: 'relative',
                    padding: tier.comingSoon ? '1.5rem' : '2rem',
                    order: tier.name === "Pro" ? 0 : tier.name === "Free" ? 1 : 2,
                    ...(tier.comingSoon ? { gridColumn: '1 / -1' } : {}),
                    background: 'linear-gradient(180deg, var(--glp-paper, #FAF9F7), color-mix(in srgb, var(--glp-sage) 7%, white))',
                    border: tier.popular ? '2px solid var(--glp-gold)' : '1px solid var(--glp-sage-20)',
                    boxShadow: tier.popular
                      ? '0 20px 50px -12px rgba(232, 145, 58, 0.25), 0 4px 12px rgba(0,0,0,0.04)'
                      : '0 12px 32px -10px rgba(0,0,0,0.08), 0 2px 6px rgba(0,0,0,0.03)'
                  }}
                  id={tier.name === "Pro" ? "pro-plan-card" : undefined}
                  data-testid={`card-pricing-${tier.name.toLowerCase()}`}
                >
                  {tier.popular && (
                    <div
                      className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 text-white text-xs font-bold uppercase tracking-wider rounded-full shadow-lg"
                      style={{ position: 'absolute', top: '-0.75rem', left: '50%', transform: 'translateX(-50%)', padding: '0.375rem 1rem', whiteSpace: 'nowrap', background: 'linear-gradient(135deg, var(--glp-gold), var(--glp-gold-dark))', boxShadow: '0 8px 20px color-mix(in srgb, var(--glp-gold) 32%, transparent)' }}
                      data-testid="badge-most-popular"
                    >
                      ★ Most Popular
                    </div>
                  )}

                  {/* Circle icon (V28) */}
                  <div className="flex flex-col items-start gap-3 mb-4">
                    <div
                      className="w-14 h-14 rounded-full flex items-center justify-center shadow-md"
                      style={{
                        background: tier.popular
                          ? 'linear-gradient(135deg, var(--glp-gold), var(--glp-gold-dark))'
                          : 'linear-gradient(135deg, var(--glp-sage), var(--glp-sage-deep))'
                      }}
                      aria-hidden="true"
                    >
                      <Icon className="w-7 h-7 text-white" />
                    </div>
                    <h2 className="text-xl font-bold leading-tight" style={{ color: 'var(--glp-sage-deep)' }} data-testid={`text-tier-name-${tier.name.toLowerCase()}`}>
                      {tier.name}
                    </h2>
                  </div>

                  {tier.comingSoon ? (
                    <div className="flex flex-wrap items-baseline gap-2 mb-2">
                      <span className="text-[2rem] font-bold" style={{ color: 'var(--glp-sage-deep)', whiteSpace: 'nowrap' }}>$29.99</span>
                      <span className="text-sm font-medium" style={{ color: 'var(--glp-sage-deep)', whiteSpace: 'nowrap' }}>/month</span>
                      <span className="text-xl font-bold" style={{ color: 'var(--glp-sage-deep)', whiteSpace: 'nowrap' }} data-testid={`text-coming-soon-${tier.name.toLowerCase()}`}>Coming soon</span>
                    </div>
                  ) : (
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-[2rem] sm:text-[2.25rem] font-bold" style={{ color: tier.popular ? 'var(--glp-gold-dark)' : 'var(--glp-sage-deep)' }}>{tier.price}</span>
                    <span className="text-sm font-medium ml-1" style={{ color: 'var(--glp-sage-deep)', opacity: 0.78 }}>
                      {tier.period?.startsWith('/') ? tier.period : ` ${tier.period}`}
                    </span>
                  </div>
                  )}

                  <p className="text-sm mb-6 leading-relaxed" style={{ color: 'var(--glp-sage-deep)', opacity: 0.82 }}>{tier.description}</p>

                  <ul className={tier.comingSoon ? "flex flex-wrap gap-x-6 gap-y-3 mb-6" : "space-y-3 mb-6"}>
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-3 text-sm" style={{ color: 'var(--glp-sage-deep)' }}>
                        <div className="w-5 h-5 mt-0.5 shrink-0 rounded-full flex items-center justify-center" style={{ background: tier.popular ? 'var(--glp-gold-30)' : 'var(--glp-sage-20)', color: tier.popular ? 'var(--glp-gold-dark)' : 'var(--glp-sage-deep)' }}>
                          <Check className="w-3 h-3" />
                        </div>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  {tier.planId && !(tier.planId === "pro" && (isPro || pastDue)) && (
                    <AutoRenewDisclosure
                      planName={tier.name}
                      price={tier.price}
                      period={tier.planId === "pro" && billingPeriod === "yearly" ? "year" : "month"}
                      trialDays={tier.planId === "pro" ? proTrialDays : 0}
                      className="mb-4"
                    />
                  )}

                  {tier.planId === "pro" && !isPro && !pastDue && (
                    <label className="mb-4 flex items-start gap-2 text-sm text-left" data-testid="label-renewal-consent" id="pro-renewal-help">
                      <input
                        type="checkbox"
                        checked={renewalConsent}
                        onChange={(event) => setRenewalConsent(event.target.checked)}
                        data-testid="checkbox-renewal-consent"
                        className="mt-1 h-5 w-5 shrink-0"
                        style={{ outline: "2px solid transparent" }}
                        onFocus={(event) => { event.currentTarget.style.outline = "3px solid #1a3a2a"; event.currentTarget.style.outlineOffset = "2px"; }}
                        onBlur={(event) => { event.currentTarget.style.outline = "2px solid transparent"; }}
                      />
                      <span>7-day free trial, then $12.99/mo or $79.99/yr, renews until cancelled, cancel online anytime in Account &gt; Billing. Tick this box to continue.</span>
                    </label>
                  )}

                  {tier.comingSoon ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="w-full md:w-auto md:min-w-[220px] mx-auto py-3.5 px-6 rounded-full font-semibold cursor-not-allowed opacity-70"
                      style={{ color: 'var(--glp-sage-deep)', border: '1px solid var(--glp-sage-20)', background: 'white' }}
                      data-testid={`button-${tier.name.toLowerCase()}-coming-soon`}
                    >
                      Coming soon
                    </button>
                  ) : tier.planId ? (
                    <button
                      onClick={() => startCheckout(tier.planId)}
                      disabled={checkingOut}
                      aria-disabled={checkingOut ? "true" : "false"}
                      aria-describedby={tier.planId === "pro" && !isPro ? "pro-renewal-help" : undefined}
                      className="w-full md:w-auto md:min-w-[220px] mx-auto py-3.5 px-6 rounded-full font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg"
                      style={{
                        background: tier.popular
                          ? 'linear-gradient(135deg, var(--glp-gold), var(--glp-gold-dark))'
                          : 'linear-gradient(135deg, var(--glp-sage-deep), var(--glp-sage))',
                        boxShadow: tier.popular
                          ? '0 8px 20px rgba(232, 145, 58, 0.32)'
                          : '0 8px 20px rgba(95, 138, 110, 0.28)'
                      }}
                      data-testid={`button-choose-${tier.name.toLowerCase()}`}
                    >
                      {checkingOut ? (
                        <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Redirecting…</span>
                      ) : (
                        <span className="flex flex-col items-center gap-0.5">
                          <span>{(isPro || pastDue) && tier.planId === "pro" ? "Manage billing" : tier.planId === "pro" && proTrialDays > 0 ? (proTrialDays === 7 ? "Start 7-day free trial" : `Start ${formatTrialLength(proTrialDays)} free trial`) : tier.cta}</span>
                          <span className="text-xs font-medium text-white">
                            {tier.planId === "pro" && proTrialDays > 0 ? `then ${tier.price}${tier.period}` : `${tier.price}${tier.period}`}
                          </span>
                        </span>
                      )}
                    </button>
                  ) : (
                    <Link
                      href={user ? "/dashboard" : "/register"}
                      className="block w-full md:w-auto md:min-w-[220px] mx-auto py-3.5 px-6 text-center rounded-full font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg"
                      style={{
                        color: '#ffffff',
                        background: 'linear-gradient(135deg, var(--glp-deep-teal, var(--glp-sage-deep)), var(--glp-sage))',
                        boxShadow: '0 10px 24px color-mix(in srgb, var(--glp-deep-teal, var(--glp-sage-deep)) 26%, transparent)'
                      }}
                      data-testid="button-get-started"
                    >
                      {user ? "Go to dashboard" : "Start Free"}
                    </Link>
                  )}

                  {/* V30 — 30-day money-back on every paid tier */}
                  {tier.planId && (
                    <p
                      className="mt-3 text-xs text-center leading-relaxed flex items-center justify-center gap-1"
                      style={{ color: 'var(--glp-sage-deep)', opacity: 0.7 }}
                      data-testid={`text-money-back-${tier.name.toLowerCase()}`}
                    >
                      <Shield className="w-3 h-3" aria-hidden="true" />
                      <span>30-day money-back guarantee on your first payment. <Link href="/refund" className="underline">Refund Policy</Link></span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-8 max-w-2xl mx-auto text-left text-sm leading-relaxed" data-testid="pricing-after-pay" style={{ color: 'var(--glp-ink)' }}>
            <p><strong>Who:</strong> Adults 18+ who want educational wellness tools.</p>
            <p><strong>What:</strong> Pro unlocks unlimited AI companion messages. Free tools stay free.</p>
            <p><strong>When:</strong> Right after checkout you return to the dashboard. The trial lasts 7 days.</p>
            <p><strong>Where:</strong> Dashboard for your plan, AI companion at /chat, billing at Account → Billing.</p>
            <p><strong>Why:</strong> So you know what you bought and how to cancel before a charge.</p>
            <p><strong>How:</strong> Choose monthly or yearly, confirm the renewal terms, then complete Stripe checkout.</p>
          </div>

          {/* V30 — Value Bridge: Free vs Paid */}
          <section className="mt-16 rounded-3xl p-8 md:p-10 bg-white" style={{ border: '1px solid var(--glp-sage-20)', boxShadow: '0 12px 32px -10px rgba(0,0,0,0.08)' }} data-testid="section-value-bridge">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold mb-3" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-value-bridge-title">
                What changes when you upgrade
              </h2>
              <p className="text-base" style={{ color: 'var(--glp-sage)' }}>
                Pro removes the daily AI message limit. Everything else stays free.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="table-value-bridge">
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--glp-sage-20)' }}>
                    <th className="text-left py-3 px-2 font-semibold" style={{ color: 'var(--glp-sage-deep)' }}>Feature</th>
                    <th className="text-center py-3 px-2 font-semibold" style={{ color: 'var(--glp-sage-deep)' }}>Free</th>
                    <th className="text-center py-3 px-2 font-semibold" style={{ color: 'var(--glp-gold-dark)' }}>Pro</th>
                  </tr>
                </thead>
                <tbody>
                  {VALUE_BRIDGE.map((row) => (
                    <tr key={row.feature} style={{ borderBottom: '1px solid var(--glp-sage-15, rgba(95, 138, 110, 0.15))' }} data-testid={`row-bridge-${row.feature.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                      <td className="py-3 px-2" style={{ color: 'var(--glp-sage-deep)' }}>{row.feature}</td>
                      <td className="py-3 px-2 text-center">
                        {row.free === true ? (
                          <span className="inline-flex w-6 h-6 rounded-full items-center justify-center" style={{ background: 'var(--glp-sage-20)', color: 'var(--glp-sage-deep)' }} aria-label="Included"><Check className="w-3 h-3" /></span>
                        ) : row.free === false ? (
                          <span style={{ color: 'var(--glp-sage)', opacity: 0.5 }} aria-label="Not included">—</span>
                        ) : (
                          <span className="text-xs font-medium" style={{ color: 'var(--glp-sage-deep)' }}>{row.free}</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center">
                        {row.paid === true ? (
                          <span className="inline-flex w-6 h-6 rounded-full items-center justify-center" style={{ background: 'var(--glp-gold-30)', color: 'var(--glp-gold-dark)' }} aria-label="Included"><Check className="w-3 h-3" /></span>
                        ) : (
                          <span className="text-xs font-medium" style={{ color: 'var(--glp-gold-dark)' }}>{row.paid}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <TrustSignals variant="banner" className="mt-12" />

          <PricingFAQ className="mt-8" />

          {/* V30 — Email capture */}
          <section className="mt-12 rounded-3xl p-8 md:p-10 bg-white text-center" style={{ border: '1px solid var(--glp-sage-20)', boxShadow: '0 12px 32px -10px rgba(0,0,0,0.08)' }} data-testid="section-email-capture">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-4 shadow-md" style={{ background: 'linear-gradient(135deg, var(--glp-sage), var(--glp-sage-deep))' }} aria-hidden="true">
              <Mail className="w-7 h-7 text-white" />
            </div>
            <h2 className="text-2xl font-bold mb-3" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-email-title">
              Not ready yet? That's okay.
            </h2>
            <p className="max-w-xl mx-auto mb-6 text-base" style={{ color: 'var(--glp-sage)' }}>
              Leave your email and we'll send one gentle reminder when the time feels right. No pressure. No spam. Unsubscribe anytime.
            </p>
            {emailSubmitted ? (
              <div className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium" style={{ background: 'var(--glp-sage-20)', color: 'var(--glp-sage-deep)' }} data-testid="text-email-success">
                <Check className="w-4 h-4" /> You're on the list. Be gentle with yourself.
              </div>
            ) : (
              <form onSubmit={submitEmail} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto" data-testid="form-email-capture">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  required
                  className="flex-1 rounded-full px-5 py-3 text-sm bg-white focus:outline-none focus-visible:ring-2"
                  style={{ border: '1px solid var(--glp-sage-20)', color: 'var(--glp-sage-deep)' }}
                  data-testid="input-email"
                />
                <button
                  type="submit"
                  className="rounded-full px-6 py-3 font-semibold text-white text-sm transition-all hover:scale-[1.02] hover:shadow-lg"
                  style={{ background: 'linear-gradient(135deg, var(--glp-deep-teal, var(--glp-sage-deep)), var(--glp-sage))', boxShadow: '0 10px 24px color-mix(in srgb, var(--glp-deep-teal, var(--glp-sage-deep)) 26%, transparent)' }}
                  data-testid="button-email-submit"
                >
                  Remind me gently
                </button>
              </form>
            )}
          </section>

          {/* V30 — Return Loop banner */}
          <section className="mt-12 rounded-3xl p-8 md:p-10 text-center relative overflow-hidden" style={{ background: 'linear-gradient(135deg, var(--glp-sage-20), var(--glp-gold-30))', border: '1px solid var(--glp-sage-20)' }} data-testid="section-return-loop">
            <div className="relative z-10">
              <p className="text-xs uppercase tracking-wider font-bold mb-3" style={{ color: 'var(--glp-sage-deep)', opacity: 0.7 }}>You can always come back</p>
              <h2 className="text-2xl md:text-3xl font-bold mb-3" style={{ color: 'var(--glp-sage-deep)' }} data-testid="text-return-title">
                Your practice can go at your pace
              </h2>
              <p className="max-w-xl mx-auto mb-6" style={{ color: 'var(--glp-sage-deep)', opacity: 0.85 }}>
                Start with the free tier. Upgrade when (and only if) it feels right. Downgrade anytime. We're here for the long road, not a single transaction.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href="/checkin"
                  className="inline-flex items-center gap-2 rounded-full px-5 py-3 font-semibold text-white text-sm transition-all hover:scale-[1.02] hover:shadow-lg"
                  style={{ background: 'linear-gradient(135deg, var(--glp-deep-teal, var(--glp-sage-deep)), var(--glp-sage))', boxShadow: '0 10px 24px color-mix(in srgb, var(--glp-deep-teal, var(--glp-sage-deep)) 26%, transparent)' }}
                  data-testid="button-return-checkin"
                >
                  Start with a free check-in <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/tools"
                  className="inline-flex items-center gap-2 rounded-full px-5 py-3 font-semibold text-sm transition-all hover:scale-[1.02] bg-white"
                  style={{ color: 'var(--glp-sage-deep)', border: '1px solid var(--glp-sage-20)' }}
                  data-testid="button-return-tools"
                >
                  Explore free tools
                </Link>
              </div>
            </div>
          </section>

          <div className="mt-16 text-center">
            <p className="text-sm" style={{ color: 'var(--glp-sage)' }}>
              Questions? <Link href="/support" className="hover:underline font-medium" style={{ color: 'var(--glp-sage-deep)' }}>Contact support</Link>
            </p>
          </div>

          <SafetyFooter variant="compact" className="mt-12" />
        </div>
      </div>
    </div>
  </WellnessPageShell>
  );
}
