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

export const CHAT_FAILURE_REPLY =
  "I'm here, and I couldn't complete a reply just now. Please try again in a moment. If you need immediate support, call or text 988, or text HOME to 741741. If you are in immediate danger, call 911. Open crisis resources at /crisis.";
