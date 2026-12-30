export function isHashHref(href) {
  return typeof href === "string" && href.startsWith("#") && href.length > 1;
}

export function isTenSecondCta(cta) {
  if (!cta) return false;
  const label = typeof cta.label === "string"
    ? cta.label
    : (cta.label?.beginner || cta.label?.standard || "");
  return /10[- ]second/i.test(label) || cta.href === "#practice";
}

export function resolveHashTarget(href, fallbackIds = ["all", "practice", "scenes"]) {
  if (!isHashHref(href)) return null;
  const id = href.slice(1);
  if (typeof document === "undefined") return id;
  if (document.getElementById(id)) return id;
  return fallbackIds.find((candidate) => document.getElementById(candidate)) || id;
}

export function scrollToHash(href) {
  const id = resolveHashTarget(href);
  if (!id || typeof document === "undefined") return false;
  const target = document.getElementById(id);
  if (!target) return false;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  if (window.history?.replaceState) {
    window.history.replaceState({}, "", href);
  }
  if (typeof target.focus === "function") {
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
  return true;
}
