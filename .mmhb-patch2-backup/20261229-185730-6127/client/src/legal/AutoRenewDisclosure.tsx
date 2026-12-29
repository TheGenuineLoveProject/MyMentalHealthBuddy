import { Link } from "wouter";

type Props = {
  planName: string;
  price: string;
  period: "month" | "year";
  className?: string;
};

// California automatic-renewal disclosure. Shown right above every subscribe button,
// in visible, contrasting text (not hidden in fine print).
export default function AutoRenewDisclosure({ planName, price, period, className = "" }: Props) {
  const every = period === "year" ? "every year" : "every month";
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
      <p>
        <strong>
          {planName} renews automatically: {price} {every} (plus any tax) until you cancel.
        </strong>{" "}
        You will be charged today and then {every}. Cancel anytime in{" "}
        <Link href="/account/billing" className="underline font-medium">Account → Billing</Link>{" "}
        → Manage Subscription; you keep access until the end of the period you paid for.
      </p>
      <p className="mt-1">
        By subscribing, you agree to the{" "}
        <Link href="/terms" className="underline font-medium">Terms of Use</Link>{" "}and{" "}
        <Link href="/refund" className="underline font-medium">Refund Policy</Link>.
      </p>
    </div>
  );
}
