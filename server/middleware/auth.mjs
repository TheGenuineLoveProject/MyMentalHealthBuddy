import { createSession, verifySessionToken, sessionError } from "../services/sessionBoundary.mjs";

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET is required and must be at least 32 characters. Refusing to boot."
  );
}

function getBearerToken(req) {
  const auth = req.headers?.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  return auth.slice("Bearer ".length).trim();
}

export async function signUserToken(user) {
  return (await createSession({ userId: user.id })).token;
}

export async function optionalAuth(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) return next();
    const decoded = await verifySessionToken(token);
    req.user = decoded;
    req.dbUserId = decoded.id;
    return next();
  } catch (error) {
    return sessionError(res, error);
  }
}

export async function requireAuth(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const decoded = await verifySessionToken(token, {
      allowExchangedAdmin: req.administratorSessionVerified === true,
    });
    req.user = decoded;
    req.dbUserId = decoded.id;
    return next();
  } catch (error) {
    return sessionError(res, error);
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  return next();
}

export function requireStaff(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  const role = req.user.role;
  if (role !== "admin" && role !== "staff") {
    return res.status(403).json({ error: "Staff access required" });
  }
  return next();
}

// Backward-compat alias used by older routes (business, therapy, reflection, gamification, etc.)
export const authGuard = requireAuth;


// ===== STRICT_JWT_CHECK =====
export const requireAuthStrict = requireAuth;
