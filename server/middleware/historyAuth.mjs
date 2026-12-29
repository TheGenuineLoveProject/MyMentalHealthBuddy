import { requireAuth } from "./auth.mjs";
import { verifyOidcSession, sessionError } from "../services/sessionBoundary.mjs";

// Prefer an explicitly presented bearer credential; never fall through from an
// invalid bearer to a different identity. Cookie owners come from the durable,
// revocable session family, not client claims or cached profile identifiers.
export async function requireHistoryOwner(req, res, next) {
  if (req.headers.authorization) return requireAuth(req, res, next);
  try {
    req.user = await verifyOidcSession(req);
    return next();
  } catch (error) { return sessionError(res, error); }
}
