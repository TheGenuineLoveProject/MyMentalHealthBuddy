// Native modal inertness does not stop every browser from tabbing into chrome.
// Capture the boundary keystroke while preserving normal interior tab order.
export function containUtilityDialogTab(event) {
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  const dialog = event.currentTarget;
  if (!dialog.open) return;

  const candidates = Array.from(dialog.querySelectorAll(
    'a[href], area[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'
  )).filter((element) => {
    if (element.tabIndex < 0 || element.matches(':disabled, input[type="hidden"]')) return false;
    if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    if (!element.getClientRects().length) return false;
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      const style = window.getComputedStyle(ancestor);
      if (style.display === "none" || style.visibility === "hidden" ||
          style.visibility === "collapse" || style.opacity === "0") return false;
      if (ancestor === dialog) break;
    }
    return true;
  }).sort((a, b) => {
    // Positive tabindex precedes the ordinary DOM-ordered tab stops.
    const orderA = a.tabIndex > 0 ? a.tabIndex : Infinity;
    const orderB = b.tabIndex > 0 ? b.tabIndex : Infinity;
    return orderA === orderB ? 0 : orderA - orderB;
  });

  const active = dialog.ownerDocument.activeElement;
  const first = candidates[0];
  const last = candidates[candidates.length - 1];
  if (!first || !candidates.includes(active) ||
      (event.shiftKey ? active === first : active === last)) {
    event.preventDefault();
    event.stopPropagation();
    (event.shiftKey ? last : first)?.focus();
    if (!first) dialog.focus();
  }
}
