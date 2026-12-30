import { Link } from "wouter";

type Props = {
  planName: string;
  price: string;
  period: "month" | "year";
  className?: string;
  trialDays?: number;
};

// California automatic-renewal disclosure. Shown right above every subscribe button,
// in visible, contrasting text (not hidden in fine print).
export default function AutoRenewDisclosure({ planName, price, period, className = "", trialDays = 0 }: Props) {
  const every = period === "year" ? "every year" : "every month";
  const per = period === "year" ? "year" : "month";
  // 7 -> "7 days", 30 -> "1 month (30 days)"
  const freeLength =
    trialDays > 0 && trialDays % 30 === 0
      ? `${trialDays / 30 === 1 ? "1 month" : `${trialDays / 30} months`} (${trialDays} days)`
      : `${trialDays} days`;
  return (
    <div
      className={`rounded-xl p-3 text-sm leading-relaxed text-left ${className}`}
      style={{
        background: "var(--glp-paper, #FAF9F7)",
        border: "1px solid var(--glp-sage-deep, #3F6B5E)",
        color: "var(--glp-ink, #1F2D2A)",
      }}
      role="note"
      aria-label={`${planName} automatic renewal terms`}
      data-testid={`text-auto-renew-${planName.toLowerCase()}`}
    >
      {trialDays > 0 ? (
        <p>
          <strong>
            {trialDays === 7 ? "7-day free trial, cancel anytime before it ends" : `${planName}: free for ${freeLength}`}, then {price}/{per} (plus any tax) until you cancel.
          </strong>{" "}
          A card is required, but you will not be charged today. Cancel anytime before your free trial ends in{" "}
          <Link href="/account/billing" className="underline font-medium">Account → Billing</Link>{" "}
          → Manage Subscription and you won't be charged. For new {planName} members only, one free period per person;
          checkout shows your exact terms before you confirm.
        </p>
      ) : (
        <p>
          <strong>
            {planName} renews automatically: {price}/{per} (plus any tax) until you cancel.
          </strong>{" "}
          Checkout shows your first charge date. After that, you pay {every}. Cancel anytime in{" "}
          <Link href="/account/billing" className="underline font-medium">Account → Billing</Link>{" "}
          → Manage Subscription; you keep access until the end of the period you paid for.
        </p>
      )}
      <p className="mt-1">
        By subscribing, you agree to the{" "}
        <Link href="/terms" className="underline font-medium">Terms of Use</Link>{" "}and{" "}
        <Link href="/refund" className="underline font-medium">Refund Policy</Link>.
      </p>
    </div>
  );
}
