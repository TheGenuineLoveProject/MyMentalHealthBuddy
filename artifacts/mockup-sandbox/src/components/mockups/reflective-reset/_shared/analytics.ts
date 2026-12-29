/**
 * Review-only instrumentation. No transport, cookies, storage, identifiers,
 * URL/referrer, timestamps, form values, or user-supplied properties.
 * Counts disappear on reload. These are preview interactions, not live leads.
 */
export const PREVIEW_EVENTS = Object.freeze([
  "page_view",
  "pricing_view",
  "waitlist_start",
  "waitlist_completion",
  "external_checkout_click",
] as const);

export type PreviewEvent = (typeof PREVIEW_EVENTS)[number];
const counts = new Map<PreviewEvent, number>();

export function trackPreviewEvent(event: PreviewEvent): boolean {
  if (!PREVIEW_EVENTS.includes(event)) return false;
  if (typeof navigator !== "undefined") {
    const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (privacy.doNotTrack === "1" || privacy.globalPrivacyControl === true) return false;
  }
  // This event is specified for a later reviewed checkout integration only.
  // Never count a disabled control as an actual outbound checkout click.
  if (event === "external_checkout_click") return false;
  counts.set(event, (counts.get(event) ?? 0) + 1);
  return true;
}

export function getPreviewEventCounts(): Readonly<Record<PreviewEvent, number>> {
  return Object.freeze(Object.fromEntries(
    PREVIEW_EVENTS.map(event => [event, counts.get(event) ?? 0]),
  ) as Record<PreviewEvent, number>);
}
