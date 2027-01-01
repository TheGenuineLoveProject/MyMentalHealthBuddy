import { proTrialContextLine, readProPlanFromSearch } from "../lib/proCheckoutCopy";

export default function ProCheckoutContext({ search } = {}) {
  const query = search ?? (typeof window !== "undefined" ? window.location.search : "");
  const pending = readProPlanFromSearch(query);
  if (!pending) return null;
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
        Start your 7-day Pro trial
      </h2>
      <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--glp-ink, #24352c)" }} data-testid="pro-checkout-context-price">
        {proTrialContextLine(pending.interval)}
      </p>
    </section>
  );
}
