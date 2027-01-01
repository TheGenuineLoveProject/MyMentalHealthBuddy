import { Fragment, createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clearPrivateQueries } from "../lib/queryClient";
import { readSessionItem, writeSessionItem, removeSessionItem, sessionGeneration } from "../lib/browserSession";
import { allowIntentionalLeave, resetIntentionalLeave } from "../lib/intentionalLeave";
import { resetEducationalAckCache } from "../lib/educationalAckStatus";

const AuthContext = createContext(null);

const TOKEN_KEY = "mmhb_token";
const USER_KEY = "mmhb_user";
const TOKEN_REFRESH_INTERVAL = 10 * 60 * 1000; // 10 minutes

async function recoverLocalSession() {
  const generation = sessionGeneration();
  try {
    if (parseJwt(safeGetItem(TOKEN_KEY))?.role === "admin") return null;
    const response = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
    if (generation !== sessionGeneration()) return null;

    if (response.status === 401) return null;

    if (!response.ok) {
      throw new Error(`${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    if (generation !== sessionGeneration()) return null;
    if (!validSessionResult(data?.token, data?.user)) {
      throw new Error("Invalid session recovery response");
    }

    safeSetItem(TOKEN_KEY, data.token);
    safeSetItem(USER_KEY, JSON.stringify(data.user));
    return data.user;
  } catch (err) {
    if (generation !== sessionGeneration()) return null;
    throw err;
  }
}

async function fetchReplitUser() {
  const generation = sessionGeneration();
  const storedToken = safeGetItem(TOKEN_KEY);
  try {
    if (storedToken) {
      if (isTokenExpired(storedToken)) {
        const recoveredUser = await recoverLocalSession();
        if (generation !== sessionGeneration()) return null;

        if (!recoveredUser) {
          safeRemoveItem(TOKEN_KEY);
          safeRemoveItem(USER_KEY);
        }

        return recoveredUser;
      }

      const response = await fetch("/api/auth/me", {
        credentials: "include",
        headers: {
          Authorization: `Bearer ${storedToken}`,
        },
      });
      if (generation !== sessionGeneration()) return null;

      if (response.status === 401) {
        const recoveredUser = await recoverLocalSession();
        if (generation !== sessionGeneration()) return null;

        if (!recoveredUser) {
          safeRemoveItem(TOKEN_KEY);
          safeRemoveItem(USER_KEY);
        }

        return recoveredUser;
      }

      if (response.status === 404) {
        safeRemoveItem(TOKEN_KEY);
        safeRemoveItem(USER_KEY);
        return null;
      }

      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      if (generation !== sessionGeneration()) return null;
      const currentUser = typeof data?.user?.id === "string" && data.user.id ? data.user : null;

      if (!currentUser) {
        safeRemoveItem(TOKEN_KEY);
        safeRemoveItem(USER_KEY);
      }

      return currentUser;
    }

    const response = await fetch("/api/auth/user", {
      credentials: "include",
    });
    if (generation !== sessionGeneration()) return null;

    if (!response.ok) throw new Error(`${response.status}: ${response.statusText}`);
    const data = await response.json();
    return generation === sessionGeneration() && typeof data?.id === "string" && data.id ? data : null;
  } catch (err) {
    if (generation !== sessionGeneration()) return null;
    throw err;
  }
}

function sessionChangedError() {
  const error = new Error("The account session changed. Continue from the current account.");
  error.code = "SESSION_CHANGED";
  return error;
}

function parseJwt(token) {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

function isTokenExpired(token) {
  const payload = parseJwt(token);
  if (!payload || !payload.exp) return true;
  const expiryTime = payload.exp * 1000;
  return Date.now() >= expiryTime - 60000; // Consider expired 1 minute before actual expiry
}

function validSessionResult(token, user) {
  const claims = typeof token === "string" ? parseJwt(token) : null;
  return Boolean(claims && typeof user?.id === "string" && user.id &&
    typeof user?.email === "string" && user.email.includes("@") &&
    claims.id === user.id && !isTokenExpired(token));
}

// Safe localStorage helper that handles blocked storage (Safari Private, privacy extensions)
function safeGetItem(key) {
  return readSessionItem(key);
}

function safeSetItem(key, value) {
  writeSessionItem(key, value);
}

function safeRemoveItem(key) {
  removeSessionItem(key);
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  
  const { data: replitUser, isLoading: replitLoading } = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: fetchReplitUser,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  const [token, setToken] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = safeGetItem(TOKEN_KEY);
      if (stored && isTokenExpired(stored)) {
        /*
         * Preserve the expired access token long enough for the bootstrap
         * query to attempt recovery using the HttpOnly refresh cookie.
         */
        return null;
      }
      return stored || null;
    }
    return null;
  });

  // Cached JSON is not verified identity. Wait for /me or a valid login result.
  const [localUser, setLocalUser] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const refreshTimerRef = useRef(null);

  const retireRejectedIdentity = useCallback(() => {
    clearPrivateQueries(queryClient);
    setToken(null);
    setLocalUser(null);
    safeRemoveItem(TOKEN_KEY);
    safeRemoveItem(USER_KEY);
    queryClient.setQueryData(["/api/auth/user"], null);
    if (refreshTimerRef.current) {
      clearInterval(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, [queryClient]);

  /*
   * A current /me denial removes the persisted credentials in the query
   * function. Same-document storage writes do not dispatch a storage event,
   * so explicitly retire the live fallback identity and all private caches.
   * Obsolete responses return before removing storage and cannot enter here.
   */
  useEffect(() => {
    if (replitLoading || replitUser !== null || (!token && !localUser)) return;
    if (safeGetItem(TOKEN_KEY) || safeGetItem(USER_KEY)) return;
    retireRejectedIdentity();
  }, [replitLoading, replitUser, token, localUser, retireRejectedIdentity]);

  /*
   * Bootstrap recovery runs inside the query function, outside React state.
   * Adopt its newly persisted token and user after the query completes.
   */
  useEffect(() => {
    const recoveredToken = safeGetItem(TOKEN_KEY);

    if (
      !replitUser ||
      !recoveredToken ||
      recoveredToken === token ||
      isTokenExpired(recoveredToken)
    ) {
      return;
    }

    setToken(recoveredToken);
    setLocalUser(replitUser);
  }, [replitUser, token]);

  /*
   * localStorage is the canonical persistence layer for the local access
   * token. Synchronize rotations and logout into all other browser tabs.
   * The originating document updates its own React state directly; storage
   * events are delivered to the other same-origin documents.
   */
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleAuthStorage = (event) => {
      if (event.key === TOKEN_KEY) {
        const nextToken = event.newValue;
        const currentOwner = replitUser?.id || localUser?.id;
        const nextOwner = nextToken && parseJwt(nextToken)?.id;
        // A normal same-account rotation must not discard an open draft.
        if (!currentOwner || nextOwner !== currentOwner || isTokenExpired(nextToken)) {
          clearPrivateQueries(queryClient);
          setLocalUser(null);
        }

        if (nextToken && !isTokenExpired(nextToken)) {
          setToken(nextToken);
        } else {
          /*
           * Token deletion is the canonical cross-tab logout signal.
           * Clear every client-side owner that could otherwise keep the
           * derived authentication state truthy.
           */
          setToken(null);
          setLocalUser(null);
          queryClient.setQueryData(["/api/auth/user"], null);
        }
      }

      if (event.key === USER_KEY) {
        if (!event.newValue) {
          clearPrivateQueries(queryClient);
          setToken(null);
          setLocalUser(null);
          queryClient.setQueryData(["/api/auth/user"], null);
          return;
        }

        // The /me request, not another tab's JSON, establishes the new owner.
        void queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      }
    };

    window.addEventListener("storage", handleAuthStorage);

    return () => {
      window.removeEventListener("storage", handleAuthStorage);
    };
  }, [queryClient, replitUser?.id, localUser?.id]);

  const user = replitUser || localUser;

  const logout = useCallback(async () => {
    allowIntentionalLeave();
    resetEducationalAckCache();
    const currentToken = safeGetItem(TOKEN_KEY);
    let adminToken;
    try { adminToken = sessionStorage.getItem("adminSessionToken"); } catch {}

    // Keep credentials available for a retry if the server cannot confirm
    // revocation. Clear private views immediately, but never claim success.
    clearPrivateQueries(queryClient);
    const generation = sessionGeneration();
    let response;
    try {
      response = await fetch("/api/auth/logout", {
        method: "POST", credentials: "include", keepalive: true,
        headers: {
          ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
          ...(adminToken ? { "x-admin-session": adminToken } : {}),
        },
      });
    } catch (err) {
      resetIntentionalLeave();
      if (generation !== sessionGeneration()) throw sessionChangedError();
      throw new Error("Server sign-out could not be confirmed. Please try again.", { cause: err });
    }
    // Reject an obsolete completion so its caller cannot run a success redirect.
    if (generation !== sessionGeneration()) {
      resetIntentionalLeave();
      throw sessionChangedError();
    }
    if (!response.ok) {
      resetIntentionalLeave();
      throw new Error("Server sign-out could not be confirmed. Please try again.");
    }

    clearPrivateQueries(queryClient);
    setToken(null);
    setLocalUser(null);
    safeRemoveItem(TOKEN_KEY);
    safeRemoveItem(USER_KEY);
    try { sessionStorage.removeItem("adminSessionToken"); } catch { /* denied storage */ }
    try { sessionStorage.removeItem("adminVerified"); } catch {}
    queryClient.setQueryData(["/api/auth/user"], null);

    if (refreshTimerRef.current) {
      clearInterval(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }

    // Revocation has committed; local and cross-tab state can now be cleared.
    if (currentToken) return;

    // The same endpoint has revoked and destroyed the local federated session.
    if (replitUser) {
      allowIntentionalLeave();
      window.location.href = "/login";
    }
  }, [queryClient, replitUser]);

  const refreshToken = useCallback(async () => {
    const currentToken = safeGetItem(TOKEN_KEY);
    if (!currentToken) return;
    if (parseJwt(currentToken)?.role === "admin") return;
    const generation = sessionGeneration();

    try {
      const response = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${currentToken}`,
        },
      });
      if (generation !== sessionGeneration()) return;

      if (response.ok) {
        const data = await response.json();
        if (generation !== sessionGeneration()) return;
        if (validSessionResult(data.token, data.user)) {
          setToken(data.token);
          safeSetItem(TOKEN_KEY, data.token);
          if (data.user) {
            setLocalUser(data.user);
            safeSetItem(USER_KEY, JSON.stringify(data.user));
          }
        }
      } else if (response.status === 409) {
        /*
         * Another tab/request won the atomic refresh rotation. Do not destroy
         * this tab's session. The winning tab publishes its replacement JWT
         * through localStorage, and this tab adopts it via the storage event.
         */
        return;
      } else if (response.status === 401) {
        await logout();
        resetIntentionalLeave();
      }
    } catch {
      // Network error - don't logout, just skip refresh
    }
  }, [logout]);

  useEffect(() => {
    setIsLoading(false);

    // Set up token refresh interval
    if (token && !isTokenExpired(token)) {
      refreshTimerRef.current = setInterval(refreshToken, TOKEN_REFRESH_INTERVAL);
    }

    return () => {
      if (refreshTimerRef.current) {
        clearInterval(refreshTimerRef.current);
      }
    };
  }, [token, refreshToken]);

  const login = (newToken, userData = null) => {
    if (!validSessionResult(newToken, userData)) throw new Error("Sign-in did not return a complete valid account session. Please try again.");
    resetEducationalAckCache();
    clearPrivateQueries(queryClient);
    queryClient.setQueryData(["/api/auth/user"], userData);
    setToken(newToken);
    setLocalUser(userData);
    safeSetItem(TOKEN_KEY, newToken);
    if (userData) {
      safeSetItem(USER_KEY, JSON.stringify(userData));
    }

    // Start refresh timer
    if (refreshTimerRef.current) {
      clearInterval(refreshTimerRef.current);
    }
    refreshTimerRef.current = setInterval(refreshToken, TOKEN_REFRESH_INTERVAL);
  };

  const isAuthenticated = () => {
    if (replitUser) return true;
    if (token && localUser && !isTokenExpired(token)) return true;
    return false;
  };
  
  const combinedLoading = isLoading || replitLoading;

  const subscriptionStatus = user?.subscriptionStatus || "free";
  const expiresAt = user?.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt) : null;
  const planStillActive = !expiresAt || (!Number.isNaN(expiresAt.getTime()) && expiresAt > new Date());
  const isPro = planStillActive && (subscriptionStatus === "pro" || subscriptionStatus === "elite");

  if (import.meta.env.DEV && user && !combinedLoading) {
    console.debug("[Auth] subscriptionStatus:", subscriptionStatus, "isPro:", isPro);
  }

  const loginWithReplit = () => {
    window.location.href = "/login";
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isLoading: combinedLoading,
        isAuthenticated,
        login,
        loginWithReplit,
        logout,
        refreshToken,
        replitUser,
        subscriptionStatus,
        billingFlag: user?.billingFlag || null,
        isPro,
      }}
    >
      <Fragment key={user?.id || "signed-out"}>{children}</Fragment>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
