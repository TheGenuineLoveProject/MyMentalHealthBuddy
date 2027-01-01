import { QueryClient } from "@tanstack/react-query";
import { isExtendedAdministratorOperation } from "../../../shared/administratorPaths.mjs";
import { readSessionItem, sessionGeneration, advanceSessionGeneration } from "./browserSession";
import { csrfHeaders } from "./csrf";
import { noteCrisisSave } from "./crisisSaveNotice";

const TOKEN_KEY = "mmhb_token";
const CONSENT_STORAGE_KEY = "glp_age_confirmed";

function getToken() {
  if (typeof window === "undefined") {
    return null;
  }
  return readSessionItem(TOKEN_KEY);
}

function getAdminSessionToken() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return sessionStorage.getItem("adminSessionToken");
  } catch {
    return null;
  }
}

function hasAgeConsent() {
  if (typeof window === "undefined") {
    return false;
  }
  try { return localStorage.getItem(CONSENT_STORAGE_KEY) === "true"; } catch { return false; }
}

async function throwIfResNotOk(res) {
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    const error = new Error(`${res.status}: ${text}`);
    error.status = res.status;
    try {
      const body = JSON.parse(text);
      error.body = body;
      noteCrisisSave(body, { saved: false });
      if (typeof body.code === "string") error.code = body.code;
      if (typeof body.requestId === "string") error.requestId = body.requestId;
      if ((body.code === "HEALTH_CONSENT_REQUIRED" || body.code === "EDUCATIONAL_ACK_REQUIRED") && typeof body.error === "string" && body.error) {
        error.message = body.error;
      }
    } catch {
      // Non-JSON upstream errors retain the existing message contract.
    }
    throw error;
  }
}

export function getRequestHeaders(url, method = "GET") {
  const token = getToken();
  const headers = {};
  
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (hasAgeConsent()) {
    headers["x-age-confirmed"] = "true";
  }

  if (typeof window !== "undefined" && typeof url === "string") {
    try {
      const parsed = new URL(url, window.location.origin);
      const path = parsed.pathname;
      if (parsed.origin === window.location.origin &&
          (path === "/api/system" || path === "/api/admin" || path.startsWith("/api/admin/") || isExtendedAdministratorOperation(path, method))) {
        const session = getAdminSessionToken();
        if (session) {
          headers["x-admin-session"] = session;
          if (path === "/api/admin/browser-health" ||
              path === "/api/admin/health-deep" || path.startsWith("/api/admin/health-deep/") ||
              path === "/api/admin/publishing" || path.startsWith("/api/admin/publishing/") ||
              path === "/api/admin/social/enterprise" || path.startsWith("/api/admin/social/enterprise/")) {
            headers.Authorization = `Bearer ${session}`;
          }
        }
      }
    } catch {
      // Invalid URLs never receive the privileged browser session.
    }
  }
  return headers;
}

// The deadline includes consuming the response body, not just receiving headers.
async function requestWithDeadline(url, init, consume, { timeoutMs = 30000 } = {}) {
  const generation = sessionGeneration();
  const controller = new AbortController();
  let timeout;
  try {
    return await Promise.race([
      (async () => {
        const res = await fetch(url, { ...init, credentials: "include", signal: controller.signal });
        // Chat quotas carry a displayable reply. Keep all other HTTP errors
        // and the account-generation check on their usual paths.
        const chatLimit = url === "/api/ai/chat" && [402, 429, 500, 503].includes(res.status);
        if (!chatLimit) await throwIfResNotOk(res);
        const result = await consume(res);
        if (chatLimit && typeof result?.reply !== "string" && typeof result?.response?.reply !== "string") {
          const error = new Error(res.status === 429
            ? `429: ${JSON.stringify(result || {})}`
            : "Chat unavailable. Please try again.");
          error.status = res.status;
          error.body = result;
          throw error;
        }
        if (generation !== sessionGeneration()) throw new Error("The account session changed. Reload your saved history before continuing.");
        return result;
      })(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          reject(new Error("Request timed out. The operation may still be running; refresh health before trying again."));
          controller.abort();
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function readJson(res) {
  if (res.status === 204 || res.headers.get("content-length") === "0") return undefined;
  const text = await res.text();
  if (!text) return undefined;
  return JSON.parse(text);
}

export async function apiRequest(method, url, data, options) {
  const headers = { ...getRequestHeaders(url, method), "Content-Type": "application/json" };
  if (!["GET", "HEAD", "OPTIONS"].includes(String(method).toUpperCase()) && !headers.Authorization) {
    Object.assign(headers, await csrfHeaders());
  }
  return requestWithDeadline(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
  }, readJson, options).then((payload) => {
    noteCrisisSave(payload, { saved: true });
    return payload;
  });
}

export async function apiDownload(url, options) {
  return requestWithDeadline(url, { headers: getRequestHeaders(url) }, async res => {
    const blob = await res.blob();
    if (!blob.size) throw new Error("The diagnostic download was empty.");
    const disposition = res.headers.get("Content-Disposition") || "";
    const filename = disposition.match(/filename="([^"]+)"/i)?.[1] ||
      disposition.match(/filename=([^;\s]+)/i)?.[1];
    return { blob, filename: filename?.replace(/[\\/\x00-\x1f]/g, "_") };
  }, options);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: async ({ queryKey, signal }) => {
        const url = Array.isArray(queryKey) ? queryKey[0] : queryKey;
        const headers = getRequestHeaders(url);

        const res = await fetch(url, {
          headers,
          credentials: "include",
          signal,
        });

        await throwIfResNotOk(res);
        
        if (res.status === 204 || res.headers.get("content-length") === "0") {
          return undefined;
        }
        
        const text = await res.text();
        if (!text) {
          return undefined;
        }
        
        const payload = JSON.parse(text);
        if (url === "/api/mood" || url === "/api/moods") {
          if (Array.isArray(payload)) return payload;
          if (payload?.ok === true && Array.isArray(payload.data)) return payload.data;
          throw new Error("Unexpected mood history response.");
        }
        return payload;
      },
      staleTime: 1000 * 60 * 5,
      retry: (failureCount, error) => {
        if (error.message?.startsWith("401") || error.message?.startsWith("403")) {
          return false;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
      // Never silently queue private writes until connectivity returns.
      // Let fetch fail now so the editor can retain text and explain retry.
      networkMode: "always",
    },
  },
});

export function clearPrivateQueries(client = queryClient) {
  advanceSessionGeneration();
  void client.cancelQueries();
  client.clear();
}

export function invalidateMoodQueries(client = queryClient) {
  return Promise.allSettled([
    "/api/mood", "/api/moods", "/api/mood/stats",
    "/api/dashboard", "/api/analytics",
  ].map(url => client.invalidateQueries({ queryKey: [url] })));
}
