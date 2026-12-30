import { Link } from "wouter";
import { ArrowRight, Crown } from "lucide-react";
import { buildProSuccessState, FREE_START_HERE, PRO_START_HERE, formatPlanDate } from "@/lib/billingSuccess";

export default function PlanHome({
  isPro,
  billingSuccess,
  subscription,
  onDismissSuccess,
}) {
  const success = billingSuccess ? buildProSuccessState(subscription || {}) : null;
  const steps = isPro ? PRO_START_HERE : FREE_START_HERE;
  const trialDate = formatPlanDate(subscription?.trialEnd);
  const periodDate = formatPlanDate(subscription?.currentPeriodEnd);

  return (
    <section className="mb-8 space-y-4" data-testid="section-plan-home">
      {success && (
        <div
          className="rounded-2xl p-5"
          style={{ border: "1px solid #d4a843", background: "#fffaf0" }}
          data-testid="panel-billing-success"
          role="status"
        >
          <h2 className="text-xl font-semibold" style={{ color: "#1a3a2a" }}>{success.title}</h2>
          <p className="mt-2 text-sm" style={{ color: "#3d5348" }}>{success.summary}</p>
          <ul className="mt-3 list-disc pl-5 text-sm" style={{ color: "#3d5348" }}>
            {success.includes.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="mt-3 text-sm" data-testid="text-trial-charge">{success.trialLine}</p>
          <p className="mt-1 text-sm">{success.chargeLine}</p>
          <p className="mt-1 text-sm">{success.manageLine}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/chat" className="underline font-medium">Start with the AI companion</Link>
            <Link href="/account/billing" className="underline font-medium">Manage subscription</Link>
            <button type="button" className="underline" onClick={onDismissSuccess}>Dismiss confirmation</button>
          </div>
        </div>
      )}

      <div
        className="rounded-2xl p-5"
        style={{ border: "1px solid var(--glp-sage-20, #d4ddd4)", background: "var(--glp-paper, #faf9f6)" }}
        data-testid={isPro ? "panel-pro-plan" : "panel-free-plan"}
      >
        <div className="flex items-center gap-2 mb-2">
          {isPro && <Crown className="w-4 h-4" aria-hidden="true" />}
          <h2 className="text-lg font-semibold" style={{ color: "#1a3a2a" }}>
            {isPro ? "Your Pro plan" : "Your Free plan"}
          </h2>
        </div>
        <p className="text-sm mb-3" style={{ color: "#3d5348" }}>
          {isPro
            ? "Pro includes unlimited AI companion messages, plus every Free tool. Use the Start here path below."
            : "Free includes journaling, check-ins, Calming Scenes, learning topics, and 3 AI companion messages per day."}
        </p>
        {isPro && (
          <p className="text-sm mb-3" data-testid="text-pro-billing-dates">
            {subscription?.status === "trialing" || trialDate
              ? `Trial ends ${trialDate || "at the end of the 7-day trial"}. First charge ${trialDate || "when the trial ends"} unless you cancel.`
              : `Current period ends ${periodDate || "at the end of the paid period"}.`}
            {" "}
            Manage or cancel in <Link href="/account/billing" className="underline">Account → Billing → Manage subscription</Link>.
          </p>
        )}
        <p className="text-xs uppercase tracking-wide mb-2" style={{ color: "#5a8a5a" }}>Start here</p>
        <ol className="space-y-2">
          {steps.map((step, index) => (
            <li key={step.href}>
              <Link
                href={step.href}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2"
                style={{ background: "white", border: "1px solid #e4ece4" }}
                data-testid={`link-start-here-${index + 1}`}
              >
                <span>
                  <span className="font-medium">{index + 1}. {step.label}</span>
                  <span className="block text-xs" style={{ color: "#5a6b60" }}>{step.detail}</span>
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
        {!isPro && (
          <p className="mt-4 text-sm">
            Want unlimited AI companion messages? <Link href="/pricing" className="underline">See Pro pricing</Link>
            {" "}($12.99/month or $79.99/year, 7-day free trial, card required).
          </p>
        )}
      </div>
    </section>
  );
}
