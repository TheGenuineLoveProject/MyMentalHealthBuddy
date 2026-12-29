import { verifySessionToken, isAdministratorCredential, SessionDenied, sessionError } from "../services/sessionBoundary.mjs";

// A privilege-bearing session requires a fresh administrator sign-in. A
// regular refresh cookie cannot silently extend either administrator method.
export async function ordinaryRefreshOnly(req, res, next) {
  try {
    const bearer = req.headers.authorization?.replace(/^Bearer /, "");
    if (bearer) {
      if (isAdministratorCredential(bearer)) return res.status(403).json({ error: "Administrator sign-in required" });
      const claims = await verifySessionToken(bearer, { allowExchangedAdmin: true });
      if (claims.role === "admin") return res.status(403).json({ error: "Administrator sign-in required" });
    }
    // The refresh transaction independently checks the family's current role.
    return next();
  } catch (error) {
    // Expired access is not authority; a still-live ordinary refresh cookie may
    // recover it. rotateSession checks its own family and current account role.
    if (error instanceof SessionDenied) return next();
    return sessionError(res, error);
  }
}
