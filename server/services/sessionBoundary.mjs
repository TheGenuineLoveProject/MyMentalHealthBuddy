import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { sql } from "drizzle-orm";

const ISSUER = "mmhb";
const AUDIENCE = "mmhb-access";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const rows = result => result.rows || [];
const database = async () => (await import("../db/client.mjs")).db;
// Safe rollback: retain revocations and refuse authorization/issuance. Never
// revert to signature-only authentication. Logout remains available.
function requireSessionService() {
  if (process.env.AUTH_SESSION_MAINTENANCE === "true") {
    throw new Error("Session service is in maintenance");
  }
}
export class SessionDenied extends Error {}
export class SessionConflict extends SessionDenied {}
const deny = () => { throw new SessionDenied("Invalid or ended session"); };
const key = () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("Session signing key unavailable");
  }
  return process.env.JWT_SECRET;
};

// Only logout may accept an expired signature, solely to revoke its family.
function claims(token, expired = false) {
  try {
    const value = jwt.verify(token, key(), {
      algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE,
      ignoreExpiration: expired,
    });
    if (value.purpose !== "access" || !UUID.test(value.sid) ||
        !Number.isFinite(value.exp)) deny();
    return value;
  } catch { return deny(); }
}

// Rejection-only classifier: an expired administrator bearer must never be
// silently extended using a different ordinary-account refresh cookie.
export function isAdministratorCredential(token) {
  try { return claims(token, true).role === "admin"; }
  catch { return false; }
}

async function account(executor, id, lock = false) {
  const result = await executor.execute(sql`
    SELECT id, email, role FROM users WHERE id = ${id}
    ${lock ? sql`FOR UPDATE` : sql``}
  `);
  const user = rows(result)[0];
  if (!user) deny();
  return user;
}

function sign(family, user) {
  const payload = {
    purpose: "access", sid: family.id,
    ...(user ? { id: user.id, email: user.email, role: user.role || "user" } : { role: "admin" }),
  };
  const token = jwt.sign(payload, key(), {
    algorithm: "HS256", issuer: ISSUER, audience: AUDIENCE,
    expiresIn: family.kind === "exchanged_admin" ? "4h" : (process.env.JWT_ACCESS_EXPIRES || "15m"),
  });
  const decoded = jwt.decode(token);
  const cap = Math.floor(new Date(family.expires_at).getTime() / 1000);
  if (decoded.exp <= cap) return token;
  return jwt.sign({ ...decoded, exp: cap }, key(), { algorithm: "HS256" });
}

async function activeFamily(executor, id, lock = false) {
  if (!UUID.test(id || "")) deny();
  const family = rows(await executor.execute(sql`
    SELECT * FROM auth_session_families WHERE id = ${id}
    ${lock ? sql`FOR UPDATE` : sql``}
  `))[0];
  if (!family || family.revoked_at || new Date(family.expires_at).getTime() <= Date.now()) deny();
  return family;
}

export async function createSession(options = {}) {
  requireSessionService();
  const db = await database();
  return db.transaction(tx => createSessionInTransaction(tx, options));
}

// Internal callers must own a transaction and must not expose these credentials
// until that transaction commits. Registration uses this to include the user.
export async function createSessionInTransaction(tx, { userId, kind = "account", oidcSessionId, expectedPasswordHash, expectedMfaEnabled } = {}) {
  requireSessionService();
    const user = kind === "exchanged_admin" ? null : await account(tx, userId, true);
    if (expectedPasswordHash !== undefined) {
      // A password checked before this row lock may already have changed.
      // Bind issuance to exactly the credential state that was authenticated.
      const current = rows(await tx.execute(sql`
        SELECT password_hash, mfa_enabled FROM users WHERE id = ${userId}
      `))[0];
      if (kind !== "account" || typeof expectedPasswordHash !== "string" ||
          !expectedPasswordHash || current?.password_hash !== expectedPasswordHash ||
          (expectedMfaEnabled !== undefined && Boolean(current.mfa_enabled) !== expectedMfaEnabled)) deny();
    }
    const id = crypto.randomUUID();
    const lifetime = kind === "exchanged_admin" ? 4 * 3600 : kind === "oidc" ? 7 * 86400 : 30 * 86400;
    const expires = new Date(Date.now() + lifetime * 1000);
    const family = rows(await tx.execute(sql`
      INSERT INTO auth_session_families (id, kind, user_id, oidc_session_hash, expires_at)
      VALUES (${id}, ${kind}, ${user?.id || null}, ${oidcSessionId ? hash(oidcSessionId) : null}, ${expires})
      RETURNING *
    `))[0];
    let refreshToken;
    if (kind === "account") {
      refreshToken = crypto.randomBytes(48).toString("base64url");
      await tx.execute(sql`
        INSERT INTO auth_session_refresh_credentials (token_hash, session_id, expires_at)
        VALUES (${hash(refreshToken)}, ${id}, ${expires})
      `);
    }
    return { token: kind === "oidc" ? undefined : sign(family, user), refreshToken, family, user };
}

export async function verifySessionToken(token, { allowExchangedAdmin = false } = {}) {
  requireSessionService();
  const value = claims(token);
  const db = await database();
  const family = await activeFamily(db, value.sid);
  if (family.kind === "exchanged_admin") {
    if (!allowExchangedAdmin || value.id) deny();
    return { role: "admin", sid: family.id, sessionKind: family.kind };
  }
  if (family.kind !== "account" || value.id !== family.user_id) deny();
  const user = await account(db, family.user_id);
  // Roles from signed claims are not authorization authority.
  return { ...user, sid: family.id, sessionKind: family.kind };
}

export async function rotateSession(token) {
  requireSessionService();
  if (!token || typeof token !== "string") deny();
  const db = await database();
  return db.transaction(async tx => {
    const credential = rows(await tx.execute(sql`
      SELECT * FROM auth_session_refresh_credentials WHERE token_hash = ${hash(token)}
    `))[0];
    if (!credential) deny();
    const family = await activeFamily(tx, credential.session_id, true);
    if (family.kind !== "account") deny();
    const user = await account(tx, family.user_id);
    if (user.role === "admin") deny();
    const consumed = rows(await tx.execute(sql`
      UPDATE auth_session_refresh_credentials SET consumed_at = clock_timestamp()
      WHERE token_hash = ${hash(token)} AND consumed_at IS NULL AND expires_at > clock_timestamp()
      RETURNING session_id
    `));
    if (consumed.length !== 1) {
      if (credential.consumed_at || new Date(credential.expires_at).getTime() > Date.now())
        throw new SessionConflict("Refresh credential already consumed");
      deny();
    }
    const refreshToken = crypto.randomBytes(48).toString("base64url");
    await tx.execute(sql`
      INSERT INTO auth_session_refresh_credentials (token_hash, session_id, expires_at)
      VALUES (${hash(refreshToken)}, ${family.id}, ${family.expires_at})
    `);
    return { token: sign(family, user), refreshToken, user, family };
  });
}

export async function verifyOidcSession(req) {
  requireSessionService();
  if (!req.sessionID || !req.session?.authFamilyId) deny();
  const db = await database();
  const family = await activeFamily(db, req.session.authFamilyId);
  if (family.kind !== "oidc" || family.oidc_session_hash !== hash(req.sessionID)) deny();
  const user = await account(db, family.user_id);
  req.dbUserId = user.id;
  return user;
}

// Revocation accepts expired/consumed credentials, never unverified JWT IDs.
// Sorting ensures mixed-credential logout requests lock families consistently.
export async function revokePresentedSessions({ tokens = [], refreshToken, oidcSessionId } = {}) {
  const ids = [];
  for (const token of tokens.filter(Boolean)) {
    try { ids.push(claims(token, true).sid); } catch (err) {
      if (!(err instanceof SessionDenied)) throw err;
    }
  }
  const db = await database();
  return db.transaction(async tx => {
    if (refreshToken) {
      ids.push(...rows(await tx.execute(sql`
        SELECT session_id FROM auth_session_refresh_credentials WHERE token_hash = ${hash(refreshToken)}
      `)).map(row => row.session_id));
    }
    if (oidcSessionId) {
      ids.push(...rows(await tx.execute(sql`
        SELECT id FROM auth_session_families WHERE oidc_session_hash = ${hash(oidcSessionId)}
      `)).map(row => row.id));
    }
    for (const id of [...new Set(ids)].sort()) {
      await tx.execute(sql`
        UPDATE auth_session_families SET revoked_at = COALESCE(revoked_at, clock_timestamp())
        WHERE id = ${id}
      `);
    }
  });
}

// Session management exposes only durable, owner-bound family metadata.
export async function listOwnedSessions(userId, currentSessionId, executor) {
  requireSessionService();
  if (!UUID.test(userId || "")) deny();
  const db = executor || await database();
  const result = await db.execute(sql`
    SELECT id, kind, created_at, expires_at FROM auth_session_families
    WHERE user_id = ${userId} AND revoked_at IS NULL AND expires_at > clock_timestamp()
    ORDER BY created_at DESC, id
  `);
  return rows(result).map(family => ({
    id: family.id,
    kind: family.kind,
    createdAt: family.created_at,
    expiresAt: family.expires_at,
    isCurrent: family.id === currentSessionId,
  }));
}

export async function revokeOwnedSession(userId, sessionId, executor) {
  if (!UUID.test(userId || "") || !UUID.test(sessionId || "")) return false;
  const db = executor || await database();
  // One atomic update also locks against refresh rotation. Retaining revoked
  // rows makes retries idempotent without revealing another owner's sessions.
  const result = await db.execute(sql`
    UPDATE auth_session_families SET revoked_at = COALESCE(revoked_at, clock_timestamp())
    WHERE id = ${sessionId} AND user_id = ${userId}
    RETURNING id
  `);
  return rows(result).length === 1;
}

export async function revokeAccountSessions(userId, executor) {
  const db = executor || await database();
  const revoke = async tx => {
    // Serializes new sign-in against account-wide security events.
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    await tx.execute(sql`
      UPDATE auth_session_families SET revoked_at = COALESCE(revoked_at, clock_timestamp())
      WHERE user_id = ${userId}
    `);
  };
  return executor ? revoke(db) : db.transaction(revoke);
}

export function sessionError(res, error) {
  if (error instanceof SessionConflict) return res.status(409).json({
    error: "Refresh already completed in another request", retryable: true,
  });
  return res.status(error instanceof SessionDenied ? 401 : 503).json({
    error: error instanceof SessionDenied
      ? "Your session has ended. Please sign in again."
      : "Session verification is unavailable. Please try again.",
  });
}
