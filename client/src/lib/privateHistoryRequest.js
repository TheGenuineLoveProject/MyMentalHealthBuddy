import { PrivateHistoryError } from "./privateHistoryClient.js";
import { noteCrisisSave } from "./crisisSaveNotice.js";

export async function privateHistoryRequest(method, url, body, {
  headers = {}, signal, assertActive = () => {}, fetcher = fetch,
} = {}) {
  const requestHeaders = { ...headers, "Content-Type": "application/json" };
  assertActive();
  if (!new Headers(requestHeaders).has("authorization") && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const response = await fetcher("/api/session-boundary/csrf-token", {
      credentials: "include", cache: "no-store", signal,
    });
    const result = await response.json();
    if (!response.ok || result?.ok !== true || typeof result.csrfToken !== "string" || result.csrfToken.length < 32) {
      throw new PrivateHistoryError("Account request protection could not be confirmed. Keep your text and retry.", "CSRF_UNAVAILABLE");
    }
    assertActive();
    requestHeaders["x-csrf-token"] = result.csrfToken;
  }
  const response = await fetcher(url, {
    method, credentials: "include", cache: "no-store", signal,
    headers: requestHeaders, body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  noteCrisisSave(result, { saved: response.ok });
  assertActive();
  if (!response.ok) throw new PrivateHistoryError(
    result.message || result.error || "Account save is not confirmed. Keep your text and retry.",
    result.code || `HTTP_${response.status}`, result.item,
  );
  return result;
}
