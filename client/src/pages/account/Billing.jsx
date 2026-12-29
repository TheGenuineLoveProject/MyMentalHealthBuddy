import { STARTER_FEATURE, STARTER_PRICE_LABEL } from "@shared/starter.mjs";
import { useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CreditCard, ArrowLeft, Check, Crown, Zap, Star, Download, Calendar, Shield, Sparkles, Loader2, ExternalLink } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { useSEO } from "@/hooks/useSEO";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { getProFeatures, getFreeFeatures } from "@/config/featureAccess";
import AutoRenewDisclosure from "@/legal/AutoRenewDisclosure";
import { useProTrialDays, formatTrialLength } from "@/config/promo";
import { STARTER_PURCHASE_ENABLED } from "@/config/launchFlags";

const PRO_PLAN = {
  id: "pro",
  name: "Pro",
  price: "$12.99", period: "/month",
  icon: Zap,
  features: [
    "Unlimited AI companion messages (Free includes 3 a day)",
    "Everything in Free",
  ],
};

const FREE_PLAN = {
  id: "free",
  name: "Free",
  price: "$0",
  period: "forever",
  icon: Star,
  features: [
    "3 AI companion messages per day",
    "Mood tracking",
    "Journal entries",
    "Daily reflection and guided journaling",
    "Community affirmation wall",
  ],
};

const formatDate = (dateStr) => {
  if (!dateStr) return "N/A";
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  } catch {
    return "N/A";
  }
};

const formatAmount = (amount) => {
  if (!amount && amount !== 0) return "$0.00";
  return `$${Number(amount).toFixed(2)}`;
};

// PHASE113JW_BILLING_DISABLED_BUTTON_ACTIONS_PATCH
export default function Billing() {
  useSEO({
    title: "Billing & Subscription",
    description: "Manage your subscription plan and view your billing history.",
    noIndex: true
  });
  
  const { toast } = useToast();
  const { subscriptionStatus, isPro, isLoading: authLoading } = useAuth();
  const starterReturn = new URLSearchParams(window.location.search).get("starter") === "return";
  // 0 unless the server offers the opt-in Pro free period (PRO_TRIAL_DAYS 90-180).
  const proTrialDays = useProTrialDays();

  const { data: subscriptionData, isLoading: subLoading } = useQuery({
    queryKey: ["/api/billing/subscription-status"],
    refetchOnMount: "always",
    // Checkout redirects can arrive before the webhook. Only the server confirms access.
    refetchInterval: query => starterReturn && query.state.data?.plan === "free" &&
      query.state.dataUpdateCount < 6 ? 2500 : false,
  });

  const { data: invoicesData, isLoading: invoicesLoading } = useQuery({
    queryKey: ["/api/billing/invoices"],
  });

  const currentPlan = subscriptionData?.plan || subscriptionStatus || "free";
  const isActive = isPro || subscriptionData?.status === "active" || subscriptionData?.status === "trialing";
  const hasSubscription = currentPlan !== "free" && currentPlan !== "starter" && isActive;
  const awaitingStarter = starterReturn && currentPlan === "free";
  const invoices = invoicesData?.invoices || [];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("canceled") === "true") {
      toast({
        title: "Checkout canceled",
        description: "No worries — you can upgrade whenever you're ready.",
      });
      window.history.replaceState({}, "", "/account/billing");
    }
  }, []);

  const checkoutMutation = useMutation({
    mutationFn: async plan => {
      const data = await apiRequest("POST", "/api/billing/checkout",
        plan === "starter" ? { plan: "starter" } : { plan: "pro", interval: "monthly" });
      if (!data?.url) throw new Error(data?.error || data?.message || "Checkout unavailable. Please try again.");
      return data;
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error) => {
      toast({
        title: "Unable to start checkout",
        description: error.message || "Please try again later.",
        variant: "destructive",
      });
    },
  });

  const portalMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/billing/portal"),
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error) => {
      toast({
        title: "Unable to open billing portal",
        description: error.message || "Please try again later.",
        variant: "destructive",
      });
    },
  });

  const upgrading = checkoutMutation.isPending && checkoutMutation.variables === "pro";
  const handleUpgrade = () => checkoutMutation.mutate("pro");

  const handleOpenPortal = () => {
    if (portalMutation.isPending) return;
    portalMutation.mutate();
  };

  const handleDownloadInvoice = (invoiceUrl) => {
    if (invoiceUrl) {
      window.open(invoiceUrl, "_blank");
    } else {
      handleOpenPortal();
    }
  };

  return (
  <WellnessPageShell
    title="Billing"
    subtitle="Your subscription and payment details."
    benefits={pickBenefits(["agency","calm","clarity","selfRespect","meaning"], 5)}
    clarity={{
      what: "Manage your subscription plan.",
      why: "To keep your wellness tools accessible.",
      who: "For adults (18+) using this platform.",
      when: "Anytime you want to review or change your plan.",
      where: "Right here — secure payments handled by Stripe.",
      how: "Choose your plan, and Stripe handles the rest safely."
    }}
    examples={[]}
  >

    <div className="min-h-screen v28-paper-bg">
      <div className="content-wrapper py-8">
        <div className="max-w-3xl mx-auto">
          <header className="mb-8">
            <Link href="/dashboard" className="inline-flex items-center gap-2 text-body-sm text-[var(--sage-500)] hover:text-[var(--teal-600)] mb-4 transition" data-testid="link-back">
              <ArrowLeft className="h-4 w-4" /> Back to Dashboard
            </Link>
            <div className="flex items-center gap-3">
              <div className="icon-container icon-xl icon-gradient-gold">
                <CreditCard className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-display-lg text-teal" data-testid="text-page-title">Billing & Subscription</h1>
                <p className="text-lead">Manage your plan and payment details</p>
              </div>
            </div>
          </header>

          <div className="space-y-8">

            {subLoading ? (
              <div className="card-bordered flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--sage-500)]" />
              </div>
            ) : currentPlan === "starter" && isActive ? (
              <section className="card-bordered" data-testid="section-current-plan">
                <h2 className="text-heading-lg text-teal">Starter Plan</h2>
                <p>One-time purchase · {STARTER_FEATURE}. No recurring charges.</p>
              </section>
            ) : awaitingStarter ? (
              <section className="card-bordered" role="status">
                <h2 className="text-heading-lg text-teal">Waiting for payment confirmation</h2>
                <p>Starter has not been confirmed yet. Refresh this page in a moment. Please don’t pay again.</p>
              </section>
            ) : hasSubscription ? (
              <section className="card-bordered bg-gradient-to-r from-[var(--sage-50)] to-[var(--gold-50)]" data-testid="section-current-plan">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-4">
                    <div className="icon-container icon-xl icon-soft-gold">
                      <Crown className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="text-heading-lg text-teal capitalize">{currentPlan === "pro" ? "Pro" : "Current"} Plan</h2>
                      <p className="text-body-sm text-[var(--sage-600)]">
                        {subscriptionData?.cancelAtPeriodEnd
                          ? `Cancels on ${formatDate(subscriptionData?.currentPeriodEnd)}`
                          : `Renews on ${formatDate(subscriptionData?.currentPeriodEnd)}`
                        }
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    onClick={handleOpenPortal}
                    aria-busy={portalMutation.isPending ? "true" : "false"}
                    data-testid="button-manage-subscription"
                  >
                    {portalMutation.isPending ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Loading...</>
                    ) : (
                      <><ExternalLink className="h-4 w-4 mr-2" />Manage Subscription</>
                    )}
                  </Button>
                </div>
              </section>
            ) : (
              <section className="card-bordered" data-testid="section-current-plan">
                <div className="flex items-center gap-4 mb-2">
                  <div className="icon-container icon-xl icon-soft-sage">
                    <Star className="h-7 w-7" />
                  </div>
                  <div>
                    <h2 className="text-heading-lg text-teal">Free Plan</h2>
                    <p className="text-body-sm text-[var(--sage-600)]">Core tools are always free — no expiration, no pressure to upgrade, no features taken away</p>
                  </div>
                </div>
              </section>
            )}

            <section data-testid="section-plans">
              <h2 className="text-heading-md text-teal mb-4">
                {currentPlan === "free" ? "Compare Plans" : "Your Plan"}
              </h2>


              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "1.5rem" }}>

                <div className={`card-bordered relative transition-all ${currentPlan === "free" ? 'ring-2 ring-[var(--sage-400)]' : ''}`} data-testid="plan-free">
                  <div className="text-center mb-4 pt-2">
                    <div className={`icon-container icon-lg mx-auto mb-3 ${currentPlan === "free" ? 'icon-soft-teal' : 'icon-soft-sage'}`}>
                      <Star className="h-6 w-6" />
                    </div>
                    <h3 className="text-heading-sm text-teal">{FREE_PLAN.name}</h3>
                    <p className="text-display-md text-teal">{FREE_PLAN.price}</p>
                    <p className="text-caption">{FREE_PLAN.period}</p>
                  </div>
                  <ul className="space-y-2 mb-4">
                    {FREE_PLAN.features.map((feature, i) => (
                      <li key={i} className="flex items-center gap-2 text-body-sm">
                        <Check className="h-4 w-4 text-[var(--sage-500)]" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {currentPlan === "free" && (
                    <div className="text-center">
                      <span className="text-body-sm text-[var(--sage-600)] font-medium">Current Plan</span>
                    </div>
                  )}
                </div>

                {(STARTER_PURCHASE_ENABLED || currentPlan === "starter") && (
                <div className="card-bordered text-center" data-testid="plan-starter">
                  <h3 className="text-heading-sm text-teal">Starter</h3>
                  <p className="text-display-md text-teal">{STARTER_PRICE_LABEL}</p>
                  <p className="text-caption">One-time payment · No subscription</p>
                  <p className="my-4">Everything in Free, plus {STARTER_FEATURE}.</p>
                  {STARTER_PURCHASE_ENABLED && currentPlan === "free" ? (
                    <Button className="w-full" data-testid="button-buy-starter"
                      disabled={subLoading || awaitingStarter || checkoutMutation.isPending}
                      onClick={() => checkoutMutation.mutate("starter")}>
                      {awaitingStarter ? "Awaiting confirmation" : checkoutMutation.isPending && !upgrading
                        ? "Redirecting…" : `Buy Starter — ${STARTER_PRICE_LABEL}`}
                    </Button>
                  ) : <p>{currentPlan === "starter" ? "Your Plan" : "You already have a higher plan"}</p>}
                </div>
                )}

                <div className={`card-bordered relative transition-all ${hasSubscription ? 'ring-2 ring-[var(--teal-500)] bg-[var(--sage-50)]' : 'hover:border-[var(--teal-400)]'}`} data-testid="plan-pro">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-to-r from-[var(--gold-500)] to-[var(--gold-400)] text-white text-caption font-medium">
                    {hasSubscription ? "Your Plan" : "Recommended"}
                  </span>
                  <div className="text-center mb-4 pt-4">
                    <div className="icon-container icon-lg mx-auto mb-3 icon-soft-gold">
                      <Zap className="h-6 w-6" />
                    </div>
                    <h3 className="text-heading-sm text-teal">{PRO_PLAN.name}</h3>
                    <p className="text-display-md text-teal">
                      {PRO_PLAN.price}
                    </p>
                    <p className="text-caption">
                      {PRO_PLAN.period}
                    </p>
                  </div>
                  <ul className="space-y-2 mb-4">
                    {PRO_PLAN.features.map((feature, i) => (
                      <li key={i} className="flex items-center gap-2 text-body-sm">
                        <Check className="h-4 w-4 text-[var(--gold-500)]" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {!hasSubscription && (
                    <AutoRenewDisclosure
                      planName={PRO_PLAN.name}
                      price={PRO_PLAN.price}
                      period="month"
                      trialDays={currentPlan === "free" || currentPlan === "starter" ? proTrialDays : 0}
                      className="mb-4"
                    />
                  )}
                  {currentPlan === "free" || currentPlan === "starter" ? (
                    <Button 
                      className="w-full btn-premium"
                      aria-busy={upgrading ? "true" : "false"}
                      disabled={checkoutMutation.isPending || awaitingStarter}
                      onClick={handleUpgrade}
                      data-testid="button-upgrade-pro"
                    >
                      {upgrading ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Redirecting to checkout...</>
                      ) : (
                        <><Sparkles className="w-4 h-4 mr-2" />{proTrialDays > 0 ? `Start ${formatTrialLength(proTrialDays)} free, then ${PRO_PLAN.price}/month` : `Subscribe to Pro — ${PRO_PLAN.price}${PRO_PLAN.period}`}</>
                      )}
                    </Button>
                  ) : isActive ? (
                    <Button 
                      className="w-full"
                      variant="outline"
                      onClick={handleOpenPortal}
                      aria-busy={portalMutation.isPending ? "true" : "false"}
                      data-testid="button-manage-subscription-plan"
                    >
                      {portalMutation.isPending ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Loading...</>
                      ) : (
                        <><ExternalLink className="w-4 h-4 mr-2" />Manage Subscription</>
                      )}
                    </Button>
                  ) : (
                    <Button 
                      className="w-full btn-premium"
                      aria-busy={upgrading ? "true" : "false"}
                      disabled={checkoutMutation.isPending || awaitingStarter}
                      onClick={handleUpgrade}
                      data-testid="button-resubscribe"
                    >
                      {upgrading ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Processing...</>
                      ) : (
                        'Resubscribe'
                      )}
                    </Button>
                  )}
                </div>
              </div>

              {/* Elite is "Coming soon": shown for clarity, cannot be purchased yet. */}
              <div className="card-bordered mt-6 text-center opacity-80" data-testid="plan-elite">
                <div className="icon-container icon-lg mx-auto mb-3 icon-soft-sage">
                  <Crown className="h-6 w-6" />
                </div>
                <h3 className="text-heading-sm text-teal">Elite</h3>
                <p className="text-body-sm mb-4">Everything in Pro, plus voice affirmations and early access to new features.</p>
                <Button className="w-full" variant="outline" disabled aria-disabled="true" data-testid="button-elite-coming-soon">
                  Coming soon
                </Button>
              </div>
            </section>

            <section className="card-bordered" data-testid="section-invoices">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-heading-md text-teal flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[var(--sage-500)]" />
                  Payment History
                </h2>
                {currentPlan !== "free" && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="btn-secondary-premium" 
                    onClick={handleOpenPortal}
                    aria-busy={portalMutation.isPending ? "true" : "false"}
                    data-testid="button-view-all-invoices"
                  >
                    {portalMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <ExternalLink className="h-4 w-4 mr-2" />
                    )}
                    Stripe Portal
                  </Button>
                )}
              </div>
              <div className="space-y-3">
                {invoicesLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--sage-500)]" />
                  </div>
                ) : invoices.length === 0 ? (
                  <div className="text-center p-6 text-caption">
                    No invoices yet. Your payment history will appear here after your first payment.
                  </div>
                ) : (
                  invoices.map(invoice => (
                    <div key={invoice.id} className="flex items-center justify-between p-4 rounded-xl bg-[var(--sage-50)]" data-testid={`invoice-${invoice.id}`}>
                      <div className="flex items-center gap-4">
                        <div className="icon-container icon-sm icon-soft-sage">
                          <CreditCard className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-body-sm font-medium">{invoice.description || "Subscription"}</p>
                          <p className="text-caption">{formatDate(invoice.date)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-body-sm font-medium">{formatAmount(invoice.amount)}</span>
                        <span className={`px-2 py-1 rounded-full text-caption ${
                          invoice.status === "paid" 
                            ? "bg-[var(--sage-200)] text-[var(--sage-700)]"
                            : "bg-amber-100 text-amber-700"
                        }`}>
                          {invoice.status === "paid" ? "Paid" : invoice.status}
                        </span>
                        {(invoice.invoicePdf || invoice.hostedUrl) && (
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDownloadInvoice(invoice.invoicePdf || invoice.hostedUrl)}
                            data-testid={`button-download-${invoice.id}`}
                            aria-label={`Download invoice ${invoice.description || invoice.id}`}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="card-bordered" data-testid="section-payment-security">
              <div className="flex items-center gap-3 mb-4">
                <div className="icon-container icon-md icon-soft-teal">
                  <Shield className="h-5 w-5" />
                </div>
                <h2 className="text-heading-md text-teal">Payment Security</h2>
              </div>
              <p className="text-body-sm text-[var(--sage-600)] mb-2">
                All payments are securely processed by Stripe. We never store your card details on our servers.
              </p>
              <p className="text-body-sm text-[var(--sage-600)] mb-4">
                Pro subscriptions can be canceled anytime from this page — no hidden fees, no lock-in, no cancellation hoops. If you cancel, you keep full access through the end of your paid period, and your free tools never go away.
              </p>
              {currentPlan !== "free" && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleOpenPortal}
                  aria-busy={portalMutation.isPending ? "true" : "false"}
                  data-testid="button-update-payment"
                >
                  {portalMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Loading...</>
                  ) : (
                    <><ExternalLink className="h-4 w-4 mr-2" />Manage Payment Method</>
                  )}
                </Button>
              )}
            </section>

            <div className="text-center py-4">
              <p className="text-caption flex items-center justify-center gap-1">
                <Sparkles className="h-4 w-4 text-[var(--gold-500)]" />
                Questions? Contact our support team
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </WellnessPageShell>
  );
}
