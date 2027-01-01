import express from "express";
import bcrypt from "bcrypt";
import {
  sql } from "drizzle-orm";
import db from "../db/client.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { createSession, createSessionInTransaction, rotateSession, revokePresentedSessions, sessionError } from "../services/sessionBoundary.mjs";
import { loginRateLimit, loginAccountRateLimit,
  authRateLimit } from "../middleware/rateLimit.mjs";
import { makeRefreshToken } from "../auth/tokens.mjs";
import { getRefreshCookieOptions } from "../utils/cookies.mjs";
import {
  createMfaChallengeRecord,
  verifyMfaChallenge,
  decryptMfaSecret,
  verifyTotpCode,
} from "../auth/mfa.service.mjs";
import {
  storeMfaLoginChallenge,
  consumeMfaLoginChallenge,
} from "../services/mfaChallenges.service.mjs";
import { consumeMfaRecoveryLogin } from "../services/mfaRecoveryLogin.service.mjs";
import { consumeMfaTotpLogin } from "../services/mfaTotpLogin.service.mjs";
import { sendWelcomeEmail } from "../services/email.mjs";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = express.Router();

let _usersTableEnsured = false;
async function ensureUsersTable() {
  // Idempotent boot bootstrap. The canonical Drizzle schema lives in
  // shared/schema.mjs but the drizzle-kit config currently points at the
  // empty database/schema/ files, so `drizzle-kit push` is a no-op. Until
  // that gets reconciled we make this route resilient by creating the
  // tables it depends on with IF NOT EXISTS — column shape MUST match
  // shared/schema.mjs exactly so a future migration converges cleanly.
  if (_usersTableEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(255) NOT NULL UNIQUE,
        password_hash varchar(255),
        name varchar(255) NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        role text DEFAULT 'user',
        refresh_token_hash text,
        mfa_enabled boolean DEFAULT false,
        mfa_secret text,
        mfa_backup_codes text,
        stripe_customer_id text,
        subscription_status text DEFAULT 'free',
        subscription_expires_at timestamp,
        github_id text,
        replit_id text UNIQUE,
        profile_image_url text,
        timezone varchar(100) NOT NULL DEFAULT 'UTC',
        terms_accepted_at timestamp
      )
    `);

    await db.execute(sql`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS timezone varchar(100) NOT NULL DEFAULT 'UTC'
    `);

    await db.execute(sql`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS terms_accepted_at timestamp
    `);

    await db.execute(sql`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS over_18 boolean
    `);
    await db.execute(sql`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS over_18_confirmed_at timestamp
    `);
    await db.execute(sql`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS health_data_consent_at timestamp
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        token_hash text NOT NULL,
        expires_at timestamp NOT NULL,
        created_at timestamp DEFAULT now()
      )
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS refresh_tokens_user_id_idx ON refresh_tokens(user_id)
    `);

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS refresh_tokens_token_hash_idx ON refresh_tokens(token_hash)
    `);

    _usersTableEnsured = true;
  } catch (err) {
    logger.warn("ensureUsersTable bootstrap warning", safeAiRouteError(err, "AUTH_USERS_TABLE_BOOTSTRAP_FAILED"));
  }
}

function deriveNameFromEmail(email) {
  const local = String(email || "").split("@")[0] || "user";
  return local.slice(0, 64) || "user";
}

function toPublicUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role || "user",
    createdAt: user.created_at,
    subscriptionStatus: user.subscription_status || "free",
    subscriptionExpiresAt: user.subscription_expires_at || null,
    billingFlag: user.billing_flag || null,
    profileImageUrl: user.profile_image_url || null,
    timezone: user.timezone || "UTC",
    termsAcceptedAt: user.terms_accepted_at || null,
  };
}

async function findHydratedUserById(userId) {
  const result = await db.execute(sql`
    SELECT
      id,
      email,
      name,
      role,
      created_at,
      subscription_status,
      subscription_expires_at,
      billing_flag,
      profile_image_url,
      timezone,
      terms_accepted_at
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `);

  return result.rows?.[0] || null;
}

async function issueSession(res, user, proof = {}) {
  const { token, refreshToken } = await createSession({ userId: user.id, ...proof });

  res.cookie("refresh_token", refreshToken, getRefreshCookieOptions());

  return token;
}

function clearRefreshCookie(res) {
  res.clearCookie("refresh_token", {
    ...getRefreshCookieOptions(),
    maxAge: undefined,
  });
}

router.post("/register", authRateLimit, async (req, res) => {
  try {
    await ensureUsersTable();

    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "").trim();

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password required" });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    if (req.body?.acceptedAgeAndTerms !== true) {
      return res.status(400).json({ error: "Confirm that you are 18 or older and agree to the Terms and Privacy Policy." });
    }

    const { isAtLeast18, UNDER_18_MESSAGE } = await import("../ageGate.mjs");
    if (!isAtLeast18(req.body?.birthDate)) {
      return res.status(400).json({ error: UNDER_18_MESSAGE });
    }
    if (req.body?.healthDataConsent !== true) {
      return res.status(400).json({ error: "Please agree to the storage of journal, mood, and chat information before creating an account." });
    }

    const existing = await db.execute(sql`
      SELECT id, email, role
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `);

    if (existing.rows?.length) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const name = deriveNameFromEmail(email);

    const { user, token, refreshToken } = await db.transaction(async tx => {
    const created = await tx.execute(sql`
      INSERT INTO users (email, password_hash, name, role, terms_accepted_at, over_18, over_18_confirmed_at, health_data_consent_at)
      VALUES (${email}, ${passwordHash}, ${name}, 'user', NOW(), true, NOW(), NOW())
      RETURNING
        id,
        email,
        name,
        role,
        created_at,
        subscription_status,
        subscription_expires_at,
        profile_image_url,
        timezone,
        terms_accepted_at
    `);

    const user = created.rows[0];
    if (!user?.id) throw new Error("Account initialization was not confirmed");
    const session = await createSessionInTransaction(tx, { userId: user.id });
    return { user, token: session.token, refreshToken: session.refreshToken };
    });

    // No cookie or access credential is exposed before COMMIT succeeds.
    res.cookie("refresh_token", refreshToken, getRefreshCookieOptions());

    sendWelcomeEmail(user.email, user.name).then((result) => {
      if (!result?.success) {
        logger.error("[Auth] Failed to send welcome email", { errorCode: result?.error || "EMAIL_SEND_FAILED" });
      }
    }).catch((err) => {
      logger.error("[Auth] Failed to send welcome email", { errorCode: err?.code || "EMAIL_SEND_FAILED" });
    });

    return res.json({
      ok: true,
      token,
      user: toPublicUser(user)
    });
  } catch (err) {
    // Concurrent registrations are serialized by the unique email constraint.
    // Never log raw database errors: they may contain submitted identities.
    const code = err?.cause?.code || err?.code;
    if (code === "23505") {
      return res.status(409).json({ error: "Email already registered" });
    }
    console.error("register error", { category: "registration_failed" });
    return res.status(500).json({ error: "Registration failed" });
  }
});

router.post("/login", loginRateLimit, loginAccountRateLimit, async (req, res) => {
  try {
    await ensureUsersTable();

    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "").trim();

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password required" });
    }

    const result = await db.execute(sql`
      SELECT
        id,
        email,
        name,
        role,
        password_hash,
        mfa_enabled,
        created_at,
        subscription_status,
        subscription_expires_at,
        profile_image_url,
        timezone,
        terms_accepted_at
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `);

    const user = result.rows?.[0];
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    if (user.mfa_enabled) {
      const {
        challenge,
        jti,
        expiresAt,
      } = createMfaChallengeRecord(
        user.id
      );

      /*
       * Persist only SHA-256(jti) before exposing the signed
       * pre-authentication credential to the client.
       *
       * If persistence fails, no usable challenge is returned.
       */
      await storeMfaLoginChallenge({
        userId: user.id,
        jti,
        expiresAt,
      });

      res.set("Cache-Control", "no-store");

      return res.json({
        ok: true,
        mfaRequired: true,
        challenge,
      });
    }

    const token = await issueSession(res, user, { expectedPasswordHash: user.password_hash, expectedMfaEnabled: false });

    res.set("Cache-Control", "no-store");

    return res.json({
      ok: true,
      token,
      user: toPublicUser(user)
    });
  } catch (err) {
    logger.error("login error", safeAiRouteError(err, "AUTH_LOGIN_FAILED"));
    return res.status(500).json({ error: "Login failed" });
  }
});

router.post("/mfa/verify", authRateLimit, async (req, res) => {
  try {
    await ensureUsersTable();

    const challenge = String(
      req.body?.challenge || ""
    ).trim();

    const code = String(
      req.body?.code || ""
    ).trim();

    const recoveryCode = String(
      req.body?.recoveryCode || ""
    ).trim();

    const totpSupplied =
      code.length > 0;

    const recoverySupplied =
      recoveryCode.length > 0;

    /*
     * Require exactly one second-factor mode.
     *
     * Presence and syntax are deliberately separate concepts:
     * malformed TOTP + recovery code is still "both supplied" and
     * therefore rejected rather than silently selecting recovery.
     */
    if (
      !challenge ||
      totpSupplied === recoverySupplied
    ) {
      return res.status(400).json({
        error:
          "MFA challenge and exactly one verification method required",
      });
    }

    if (
      totpSupplied &&
      !/^\d{6}$/.test(code)
    ) {
      return res.status(400).json({
        error:
          "A 6-digit authenticator code is required",
      });
    }

    /*
     * Bound pre-auth recovery input size before cryptographic parsing.
     */
    if (
      recoverySupplied &&
      recoveryCode.length > 128
    ) {
      return res.status(400).json({
        error:
          "Invalid MFA recovery credential",
      });
    }

    let claims;

    try {
      claims =
        verifyMfaChallenge(challenge);
    } catch {
      return res.status(401).json({
        error:
          "Invalid or expired MFA challenge",
      });
    }

    /*
     * RECOVERY PATH
     *
     * consumeMfaRecoveryLogin() commits the coupled PostgreSQL
     * transition:
     *
     *   recovery credential AVAILABLE -> CONSUMED
     *   challenge nonce       AVAILABLE -> CONSUMED
     *
     * or rolls both back.
     *
     * Session creation joins consumption; only post-commit credentials leave.
     */
    if (recoverySupplied) {
      const recoveryResult = await db.transaction(async tx => {
        const consumed = await consumeMfaRecoveryLogin({
          userId: claims.sub,
          jti: claims.jti,
          code: recoveryCode,
          executor: tx,
        });
        if (!consumed) return null;
        const session = await createSessionInTransaction(tx, { userId: consumed.user.id });
        return { ...consumed, session };
      });

      if (!recoveryResult) {
        return res.status(401).json({
          error:
            "Invalid, expired, or already used MFA verification credential",
        });
      }

      const { token, refreshToken } = recoveryResult.session;
      res.cookie("refresh_token", refreshToken, getRefreshCookieOptions());

      res.set(
        "Cache-Control",
        "no-store"
      );

      return res.json({
        ok: true,
        token,
        user: toPublicUser(
          recoveryResult.user
        ),
        recoveryCodeUsed: true,
        remainingRecoveryCodes:
          recoveryResult
            .remainingRecoveryCodes,
      });
    }

    const outcome = await consumeMfaTotpLogin({ userId: claims.sub, jti: claims.jti, code });
    if (!outcome) {
      return res.status(401).json({
        error:
          "Invalid, expired, or already used MFA challenge",
      });
    }

    const { token, refreshToken, user } = outcome;
    res.cookie("refresh_token", refreshToken, getRefreshCookieOptions());

    res.set(
      "Cache-Control",
      "no-store"
    );

    return res.json({
      ok: true,
      token,
      user: toPublicUser(user),
    });
  } catch (err) {
    console.error("mfa login verification error", { category: "mfa_verification_failed" });

    return res.status(500).json({
      error:
        "MFA verification failed",
    });
  }
});

router.post("/accept-terms", requireAuth, async (req, res) => {
  try {
    await ensureUsersTable();
    if (req.body?.acceptedAgeAndTerms !== true) {
      return res.status(400).json({ error: "Confirm that you are 18 or older and agree to the Terms and Privacy Policy." });
    }
    const updated = await db.execute(sql`
      UPDATE users
      SET terms_accepted_at = COALESCE(terms_accepted_at, NOW()), updated_at = NOW()
      WHERE id = ${req.dbUserId}
      RETURNING
        id,
        email,
        name,
        role,
        created_at,
        subscription_status,
        subscription_expires_at,
        profile_image_url,
        timezone,
        terms_accepted_at
    `);
    const user = updated.rows?.[0];
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json({ ok: true, user: toPublicUser(user) });
  } catch (err) {
    console.error("accept terms error:", { category: "accept_terms_failed" });
    return res.status(500).json({ error: "Unable to save acceptance" });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    await ensureUsersTable();
    const user = await findHydratedUserById(req.dbUserId);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      ok: true,
      user: toPublicUser(user),
    });
  } catch (err) {
    logger.error("auth me error", safeAiRouteError(err, "AUTH_ME_FAILED"));
    return res.status(500).json({ error: "Unable to load user profile" });
  }
});

router.get("/user", requireAuth, async (req, res) => {
  try {
    await ensureUsersTable();
    const user = await findHydratedUserById(req.dbUserId);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json(toPublicUser(user));
  } catch (err) {
    logger.error("auth user error", safeAiRouteError(err, "AUTH_USER_FAILED"));
    return res.status(500).json({ error: "Unable to load user profile" });
  }
});
// ─────────────────────────────────────────────────────────────────────────────
// Round 3 (Apr-26 user-approved unlock): /refresh + /logout
//
// Design notes (read before extending):
//   • The acceptance criteria for this task explicitly require that
//     /login and /register remain unchanged. /login therefore does NOT
//     issue an opaque refresh token today.
//   • /refresh implements a "sliding session" model: client presents a
//     still-valid access JWT (typically called shortly before expiry) and
//     receives a fresh JWT with extended expiry. requireAuth handles the
//     signature/expiry check, so we only re-sign on success.
//   • The schema column `refresh_token_hash` is reserved for a future
//     opaque-rotation flow; /logout defensively clears it so any latent
//     enrollment is invalidated cleanly.
//   • Error copy follows the trauma-informed wellness microcopy guideline:
//     calm, blame-free, action-oriented.
// ─────────────────────────────────────────────────────────────────────────────

// Anti-abuse window for sliding-session refresh (architect review Apr-26).
// Only re-issue when the current token is within REFRESH_WINDOW_MS of expiry.
// This stops a stolen token from being extended indefinitely on every minute,
// while still allowing a real user to keep their session alive near rollover.
const REFRESH_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

router.post("/refresh", async (req, res) => {
  // Only the durable boundary may issue a successor. Legacy cookies are not
  // converted and stale responses must not clear a winning tab's cookie.
  try {
    const result = await rotateSession(req.cookies?.refresh_token);
    const user = await findHydratedUserById(result.user.id);
    if (!user) return res.status(401).json({ error: "User not found" });
    res.set("Cache-Control", "no-store");
    res.cookie("refresh_token", result.refreshToken, getRefreshCookieOptions());
    return res.json({ ok: true, refreshed: true, token: result.token, user: toPublicUser(user) });
  } catch (error) { return sessionError(res, error); }
});

router.post("/logout", async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    await revokePresentedSessions({
      tokens: [req.headers.authorization?.replace(/^Bearer /, ""), req.headers["x-admin-session"]],
      refreshToken: req.cookies?.refresh_token,
      oidcSessionId: req.sessionID,
    });
    if (req.session) await new Promise((resolve, reject) =>
      req.session.destroy(error => error ? reject(error) : resolve()));
  } catch (err) {
    return sessionError(res, err);
  }

  try {
    clearRefreshCookie(res);
    res.clearCookie("authToken");
    res.clearCookie("refreshToken");
    res.clearCookie("connect.sid", { path: "/", httpOnly: true, secure: true, sameSite: "none" });
  } catch {}

  return res.json({
    ok: true,
    message: "You're signed out. Take care of yourself.",
  });
});

export default router;
