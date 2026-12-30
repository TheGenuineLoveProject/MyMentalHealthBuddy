import { verifySessionToken, sessionError } from "../services/sessionBoundary.mjs";
import { isExtendedAdministratorOperation } from "../../shared/administratorPaths.mjs";

export function extendedAdministratorGuard(req, res, next) {
  return isExtendedAdministratorOperation(req.path, req.method)
    ? requireVerifiedAdministrator(req, res, next) : next();
}

// Both established browser methods converge here: account JWT or the
// short-lived session exchanged from the configured administrator token.
export async function requireVerifiedAdministrator(req, res, next, forbiddenStatus = 403) {
  res.set("Cache-Control", "no-store");
  const session = req.headers["x-admin-session"];
  const authorization = req.headers.authorization;
  const token = typeof session === "string" && session
    ? session
    : typeof authorization === "string" && authorization.startsWith("Bearer ")
      ? authorization.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Administrator sign-in required" });
  let timer;
  try {
    // Current-role lookup now belongs to the shared durable boundary. Preserve
    // the administrator guard's bounded failure behavior without a second read.
    const user = await Promise.race([
      verifySessionToken(token, { allowExchangedAdmin: true }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Authorization unavailable")), 5000); }),
    ]);
    if (user.role !== "admin") return res.status(forbiddenStatus).json({ error: "Administrator access required" });
    req.user = user;
    req.dbUserId = user.id;
    req.administratorSessionVerified = true;
    // Existing downstream guards use Authorization. Never forward the static
    // administrator secret: only the verified, expiring session goes here.
    req.headers.authorization = `Bearer ${token}`;
    return next();
  } catch (error) {
    return sessionError(res, error);
  } finally { clearTimeout(timer); }
}

export function administratorNamespaceGuard(req, res, next) {
  if (req.method === "POST" && req.path === "/verify-token") return next();
  // These internal-only routes have earlier timing-safe credential guards in
  // app.mjs. Browser administrators use /browser-health instead.
  if (/^\/(health|diagnostics)(\/|$)/.test(req.path)) return next();
  // Owner overview checks the signed-in administrator account or admin session.
  if (req.method === "GET" && /^\/owner-(access|overview)$/.test(req.path)) return next();
  return requireVerifiedAdministrator(req, res, next);
}
