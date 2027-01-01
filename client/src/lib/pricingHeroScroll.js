export function pricingHeroScrollBehavior(matchMedia = typeof window !== "undefined" ? window.matchMedia?.bind(window) : null) {
  const reduce = Boolean(matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  return reduce ? "auto" : "smooth";
}
