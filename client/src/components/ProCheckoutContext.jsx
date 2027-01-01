import { readSessionItem } from "../lib/browserSession";
import { useProTrialOffer } from "../config/promo";
import {
  isReturningProSubscriber,
  proTrialContextHeading,
  proTrialContextLine,
  readProPlanFromSearch,
} from "../lib/proCheckoutCopy";

function signedInUser() {
  try {
    const raw = readSessionItem("mmhb_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function ProCheckoutContext({ search, trialDays: trialDaysProp, returning: returningProp } = {}) {
  const query = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const pending = readProPlanFromSearch(query);
  const offer = useProTrialOffer();
  if (!pending) return null;
  const trialDays = Number.isFinite(trialDaysProp) ? trialDaysProp : (offer.ready ? offer.days : null);
  const returning = typeof returningProp === "boolean" ? returningProp : isReturningProSubscriber(signedInUser());
  return (
    <section
      className="mb-4 rounded-2xl px-4 py-3 text-left"
      style={{ background: "var(--glp-paper, #F7F1E8)", border: "1px solid var(--glp-sage-20, #d8e6d3)" }}
      data-testid="pro-checkout-context"
      aria-labelledby="pro-checkout-context-heading"
    >
      <h2
        id="pro-checkout-context-heading"
        className="text-base font-semibold"
        style={{ color: "var(--glp-sage-deep, #1a3a2a)" }}
        data-testid="pro-checkout-context-heading"
      >
        {proTrialContextHeading(trialDays, returning)}
      </h2>
      <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--glp-ink, #24352c)" }} data-testid="pro-checkout-context-price">
        {proTrialContextLine(pending.interval, trialDays, returning)}
      </p>
    </section>
  );
}
