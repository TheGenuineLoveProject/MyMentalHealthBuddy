export async function csrfHeaders(): Promise<Record<string, string>> {
  const response = await fetch("/api/session-boundary/csrf-token", {
    credentials: "include",
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.csrfToken !== "string" || result.csrfToken.length < 32) {
    return {};
  }
  return { "x-csrf-token": result.csrfToken };
}

import { CRISIS_COPY } from "@shared/crisisCopy.mjs";

export const CHAT_FAILURE_REPLY =
  `I'm here, and I couldn't complete a reply just now. Please try again in a moment. ${CRISIS_COPY} Open crisis resources at /crisis.`;
