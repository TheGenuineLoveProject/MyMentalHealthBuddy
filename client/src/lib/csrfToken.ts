let cachedToken = "";

export async function csrfHeaders(): Promise<Record<string, string>> {
  if (!cachedToken) {
    const response = await fetch("/api/session-boundary/csrf-token", { credentials: "include" });
    if (!response.ok) return {};
    const data = await response.json();
    cachedToken = typeof data?.csrfToken === "string" ? data.csrfToken : "";
  }
  return cachedToken ? { "x-csrf-token": cachedToken } : {};
}
