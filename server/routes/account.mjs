// server/routes/account.mjs
// Account management: password reset, account deletion, data export
import express from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcrypt";
import crypto, { randomUUID } from "crypto";
import { reserveTotpStep } from "../services/mfaTotpLogin.service.mjs";
import { eq, and, gt, isNull, sql } from "drizzle-orm";
import { db, pool } from "../db/connection.mjs";
import { buildAccountExport, AccountExportError } from "../account/accountExport.mjs";
import { exportDurableConversation as exportConversationContext } from "../account/conversationStore.mjs";
import { createDeletionRequests, DeletionRequestError } from "../account/deletionRequests.mjs";
import { listOwnedSessions, revokeOwnedSession } from "../services/sessionBoundary.mjs";
import { users, passwordResetTokens, journals, moods, aiMessages, userPreferences } from "../db/schema.mjs";
import { success, badRequest } from "../utils/response.mjs";
import { authRateLimit, sensitiveRateLimit } from "../middleware/rateLimit.mjs";
import { requireAuth } from "../middleware/auth.mjs";
import { logAuditEvent, AuditActions } from "../utils/auditLogger.mjs";
import { logger } from "../utils/logger.mjs";
import { sendTransactionalEmail } from "../utils/email.mjs";
import { z } from "zod";
import { safeAiRouteError } from "../utils/logRedaction.mjs";

import {
  createMfaEnrollment,
  encryptMfaSecret,
  decryptMfaSecret,
  verifyTotpCode,
} from "../auth/mfa.service.mjs";
import {
  generateMfaRecoverySet,
  verifyMfaRecoveryCode,
} from "../auth/mfaRecovery.service.mjs";
import {
  deleteMfaLoginChallengesForUser,
} from "../services/mfaChallenges.service.mjs";
import {
  revokeAllRefreshTokens,
} from "../services/refreshTokens.service.mjs";

const router = express.Router();
const deletionRequests = createDeletionRequests(pool);
// Revocation reduces account access. Export/request quotas must not prevent it.
// requireAuth runs before this limiter, so the key is a verified account UUID.
const sessionRevocationRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.dbUserId,
  handler: (req, res) => res.status(429).json({
    ok: false, code: 'SESSION_REVOCATION_RATE_LIMITED',
    message: 'Too many revocation requests. Wait a minute and try again.',
    requestId: req.requestId,
  }),
});
router.use((req, res, next) => { res.set("Cache-Control", "private, no-store"); next(); });

// Profile update - persists to DB
router.put("/profile", requireAuth, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return badRequest(res, "Name is required");
    }

    await db
      .update(users)
      .set({ name: name.trim(), updatedAt: new Date() })
      .where(eq(users.id, req.dbUserId));

    await logAuditEvent({
      userId: req.dbUserId,
      action: AuditActions.PROFILE_UPDATE,
      metadata: { field: "name" },
      req,
    });

    return success(res, { name: name.trim() }, "Profile updated");
  } catch (error) {
    logger.error("Profile update failed", { ...safeAiRouteError(error, "ACCOUNT_FAILED_1"), requestId: req.requestId });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

// Onboarding - requires auth and persists to DB
router.post("/onboarding", requireAuth, async (req, res) => {
  try {
    const { name, goal } = req.body || {};
    if (!goal) return badRequest(res, "Missing goal");

    // Update user name if provided
    if (name && typeof name === "string" && name.trim().length > 0) {
      await db
        .update(users)
        .set({ name: name.trim(), updatedAt: new Date() })
        .where(eq(users.id, req.dbUserId));
    }

    // Update or create user preferences with onboarding data
    const existingPrefs = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, req.dbUserId))
      .limit(1);

    if (existingPrefs.length > 0) {
      await db
        .update(userPreferences)
        .set({
          wellnessGoals: goal,
          onboardingCompleted: true,
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, req.dbUserId));
    } else {
      await db.insert(userPreferences).values({
        userId: req.dbUserId,
        wellnessGoals: goal,
        onboardingCompleted: true,
      });
    }

    await logAuditEvent({
      userId: req.dbUserId,
      action: AuditActions.ONBOARDING_COMPLETE,
      metadata: { goal },
      req,
    });

    return success(res, { ok: true }, "Onboarding completed");
  } catch (error) {
    logger.error("Onboarding failed", { ...safeAiRouteError(error, "ACCOUNT_FAILED_2"), requestId: req.requestId });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

const passwordResetRequestSchema = z.object({
  email: z.string().email("Valid email required"),
});

const passwordResetConfirmSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "Invalid reset token"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1, "Current password required for confirmation"),
});

router.post("/password-reset/request", authRateLimit, async (req, res) => {
  try {
    const parsed = passwordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false, code: "RESET_INPUT_INVALID",
        message: "Valid email required", requestId: req.requestId,
      });
    }

    const { email } = parsed.data;

    await logAuditEvent({
      action: AuditActions.PASSWORD_RESET_REQUEST,
      metadata: { email },
      req,
    });

    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (userRows.length === 0) {
      return success(res, null, "If an account exists with this email, a reset link will be sent.");
    }

    const user = userRows[0];

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db.insert(passwordResetTokens).values({
      id: randomUUID(),
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const publicBaseUrl =
      process.env.PUBLIC_APP_URL ||
      process.env.APP_PUBLIC_URL ||
      process.env.FRONTEND_URL ||
      process.env.REPLIT_DOMAINS?.split(",")?.[0]?.replace(/^/, "https://") ||
      "https://mymentalhealthbuddy.com";

    const resetUrl = `${publicBaseUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;

    const emailResult = await sendTransactionalEmail({
      to: email,
      subject: "Reset your MyMentalHealthBuddy password",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; color: #2f3a3a;">
          <h1 style="color:#2F5D5D;">Password reset request</h1>
          <p>We received a request to reset your password.</p>
          <p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>
          <p style="margin: 28px 0;">
            <a href="${resetUrl}" style="background:#2F5D5D;color:#ffffff;padding:12px 18px;border-radius:8px;text-decoration:none;display:inline-block;">
              Reset password
            </a>
          </p>
          <p style="font-size:13px;color:#667;">If the button does not work, copy and paste this link into your browser:</p>
          <p style="font-size:13px;word-break:break-all;color:#2F5D5D;">${resetUrl}</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0;" />
          <p style="font-size:12px;color:#777;">
            Educational wellness support only. In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).
          </p>
        </div>
      `
    });

    // MMHB_RECOVERY_PROVIDER_ACCEPTANCE_V1: acceptance is not inbox delivery.
    if (
      emailResult?.ok === true &&
      !emailResult?.result?.error &&
      typeof emailResult?.result?.data?.id === "string" &&
      emailResult.result.data.id.trim().length > 0
    ) {
      logger.info("Password reset email accepted by provider", { requestId: req.requestId });
    } else {
      logger.warn("Password reset email not accepted by provider", {
        requestId: req.requestId,
        reason: emailResult?.skipped
          ? "EMAIL_NOT_CONFIGURED"
          : emailResult?.result?.error
            ? "EMAIL_PROVIDER_REJECTED"
            : "EMAIL_ACCEPTANCE_UNCONFIRMED",
      });
    }

    return success(res, null, "If an account exists with this email, a reset link will be sent.");
  } catch (error) {
    logger.error("Password reset request failed", { code: "RESET_REQUEST_FAILED", requestId: req.requestId });
    return res.status(500).json({ ok: false, code: "RESET_REQUEST_FAILED", message: "Server error", requestId: req.requestId });
  }
});

router.post("/password-reset/confirm", authRateLimit, async (req, res) => {
  try {
    const parsed = passwordResetConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      const invalidToken = parsed.error.issues.some(issue => issue.path[0] === "token");
      return res.status(400).json({
        ok: false,
        code: invalidToken ? "RESET_TOKEN_INVALID" : "RESET_PASSWORD_INVALID",
        message: invalidToken ? "Invalid reset token." : "Password must be at least 8 characters.",
        requestId: req.requestId,
      });
    }

    const { token, password } = parsed.data;
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const passwordHash = await bcrypt.hash(password, 10);
    const resetToken = await db.transaction(async (tx) => {
      // PostgreSQL rechecks this predicate after waiting for concurrent writers.
      // Claim and password replacement commit together, or neither commits.
      const now = new Date();
      const claimed = await tx.update(passwordResetTokens)
        .set({ usedAt: now })
        .where(and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now)
        ))
        .returning({ userId: passwordResetTokens.userId });
      if (claimed.length === 0) return null;
      if (claimed.length !== 1) throw new Error("Reset token integrity failure");
      const updated = await tx.update(users)
        .set({ passwordHash, updatedAt: now })
        .where(eq(users.id, claimed[0].userId))
        .returning({ id: users.id });
      if (updated.length !== 1) throw new Error("Reset account unavailable");
      await revokeAllRefreshTokens(claimed[0].userId, tx);
      await deleteMfaLoginChallengesForUser({ userId: claimed[0].userId, executor: tx });
      return claimed[0];
    });

    if (!resetToken) {
      return res.status(400).json({
        ok: false, code: "RESET_TOKEN_INVALID",
        message: "Invalid or expired reset token.", requestId: req.requestId,
      });
    }

    await logAuditEvent({
      userId: resetToken.userId,
      action: AuditActions.PASSWORD_RESET_COMPLETE,
      req,
    });

    return success(res, null, "Password has been reset successfully.");
  } catch (error) {
    logger.error("Password reset confirm failed", { code: "RESET_CONFIRM_FAILED", requestId: req.requestId });
    return res.status(500).json({ ok: false, code: "RESET_CONFIRM_FAILED", message: "Server error", requestId: req.requestId });
  }
});

// Direct deletion previously removed only a few tables and falsely claimed all
// data was gone. The durable request workflow is the supported path.
router.delete("/", requireAuth, sensitiveRateLimit, (req, res) => res.status(409).json({
  ok: false, code: "ACCOUNT_DELETION_REQUIRES_REQUEST",
  message: "Submit and track an account deletion request from Account settings.",
}));

router.get("/export", requireAuth, sensitiveRateLimit, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Pragma", "no-cache");
  try {
    const exportData = await buildAccountExport({
      pool,
      userId: req.dbUserId,
      readConversationContext: exportConversationContext,
    });
    await logAuditEvent({ userId: req.dbUserId, action: AuditActions.DATA_EXPORT, req });
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="genuine-love-project-data-${new Date().toISOString().split("T")[0]}.json"`);
    return res.json(exportData);
  } catch (error) {
    const known = error instanceof AccountExportError;
    const code = known ? error.code : "ACCOUNT_EXPORT_UNAVAILABLE";
    logger.error("Data export failed", { code, requestId: req.requestId });
    return res.status(known ? error.status : 503).json({
      ok: false, code,
      message: known ? error.message : "Your data export could not be completed. Please try again.",
      requestId: req.requestId,
    });
  }
});

// ============================================================================
// P113: Session Management
// ============================================================================

router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const sessions = await listOwnedSessions(req.dbUserId, req.user?.sid);
    return res.json({ ok: true, sessions });
  } catch { return res.status(503).json({ ok: false, code: 'SESSIONS_UNAVAILABLE', message: 'Sessions could not be loaded.' }); }
});
router.delete('/sessions/:sessionId', requireAuth, sessionRevocationRateLimit, async (req, res) => {
  if (req.params.sessionId === req.user?.sid) return badRequest(res, 'Use Sign out to end your current session.');
  try {
    const revoked = await revokeOwnedSession(req.dbUserId, req.params.sessionId);
    if (!revoked) return res.status(404).json({ ok: false, code: 'SESSION_NOT_FOUND' });
    return res.json({ ok: true, revoked: true, sessionId: req.params.sessionId });
  } catch { return res.status(503).json({ ok: false, code: 'SESSION_REVOCATION_UNAVAILABLE', message: 'Revocation could not be confirmed. Please retry.', requestId: req.requestId }); }
});
const requestSchema = z.object({
  confirmation: z.literal('DELETE MY ACCOUNT'), requestKey: z.string().uuid(),
}).strict();
function requestFailure(res, error) {
  return res.status(error instanceof DeletionRequestError ? error.status : 503).json({
    ok: false, code: error instanceof DeletionRequestError ? error.code : 'DELETION_REQUEST_UNAVAILABLE',
    message: 'Your request could not be confirmed. Refresh its status or retry.',
  });
}
router.post('/delete-request', requireAuth, sensitiveRateLimit, async (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, 'Confirm the request and include a valid request key.');
  try {
    const request = await deletionRequests.submit(req.dbUserId, parsed.data.requestKey);
    return res.status(202).json({ ok: true, request, message: 'Request saved for review. Your account remains active; deletion is not complete or scheduled.' });
  } catch (error) { return requestFailure(res, error); }
});
router.get('/delete-requests', requireAuth, async (req, res) => {
  try { return res.json({ ok: true, requests: await deletionRequests.list(req.dbUserId) }); }
  catch (error) { return requestFailure(res, error); }
});
router.delete('/delete-requests/:requestId', requireAuth, sensitiveRateLimit, async (req, res) => {
  try { return res.json({ ok: true, request: await deletionRequests.cancel(req.dbUserId, req.params.requestId) }); }
  catch (error) { return requestFailure(res, error); }
});

router.get("/security", requireAuth, async (req, res) => {
  try {
    const userRows = await db
      .select({
        mfaEnabled: users.mfaEnabled,
        createdAt: users.createdAt,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.id, req.dbUserId))
      .limit(1);

    if (userRows.length === 0) {
      return badRequest(res, "User not found");
    }

    const user = userRows[0];
    return res.json({
      twoFactorEnabled: user.mfaEnabled || false,
      hasPassword: !!user.passwordHash,
      accountCreated: user.createdAt,
    });
  } catch (error) {
    logger.error("Security status failed", { ...safeAiRouteError(error, "ACCOUNT_FAILED_3"), requestId: req.requestId });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

router.post("/password", requireAuth, sensitiveRateLimit, async (req, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return badRequest(res, parsed.error.issues[0].message);
    }

    const { currentPassword, newPassword } = parsed.data;

    const newHash = await bcrypt.hash(newPassword, 10);
    const rejection = await db.transaction(async tx => {
      // Lock the same account row used by session issuance before checking the
      // current password, then commit the update and all revocations together.
      const [user] = await tx.select({ passwordHash: users.passwordHash })
        .from(users).where(eq(users.id, req.dbUserId)).limit(1).for("update");
      if (!user) return "User not found";
      if (!user.passwordHash) return "Account uses external authentication. Password change is not available.";
      if (!await bcrypt.compare(currentPassword, user.passwordHash)) return "Current password is incorrect";
      await tx.update(users).set({ passwordHash: newHash, updatedAt: new Date() })
        .where(eq(users.id, req.dbUserId));
      await revokeAllRefreshTokens(req.dbUserId, tx);
      await deleteMfaLoginChallengesForUser({ userId: req.dbUserId, executor: tx });
      return null;
    });
    if (rejection) return badRequest(res, rejection);

    await logAuditEvent({
      userId: req.dbUserId,
      action: AuditActions.PASSWORD_CHANGE || "PASSWORD_CHANGE",
      req,
    });

    return success(res, null, "Password updated successfully");
  } catch (error) {
    logger.error("Password change failed", { ...safeAiRouteError(error, "ACCOUNT_FAILED_4"), requestId: req.requestId });
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

router.post("/2fa/setup", requireAuth, sensitiveRateLimit, async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const currentPassword =
      typeof req.body?.currentPassword === "string"
        ? req.body.currentPassword
        : "";

    if (!currentPassword) {
      return badRequest(
        res,
        "Current password is required"
      );
    }

    const userRows = await db
      .select({
        email: users.email,
        passwordHash: users.passwordHash,
        mfaEnabled: users.mfaEnabled,
      })
      .from(users)
      .where(eq(users.id, req.dbUserId))
      .limit(1);

    if (userRows.length === 0) {
      return badRequest(res, "User not found");
    }

    const user = userRows[0];

    if (user.mfaEnabled) {
      return badRequest(
        res,
        "2FA is already enabled"
      );
    }

    /*
     * External-auth-only accounts currently have no purpose-bound
     * provider reauthentication primitive. Fail closed rather than
     * treating an existing bearer token as fresh authentication.
     */
    if (!user.passwordHash) {
      return badRequest(
        res,
        "This account requires provider reauthentication before changing two-factor authentication."
      );
    }

    const passwordMatches =
      await bcrypt.compare(
        currentPassword,
        user.passwordHash
      );

    if (!passwordMatches) {
      return badRequest(
        res,
        "Current password is incorrect"
      );
    }

    const enrollment =
      await createMfaEnrollment(
        user.email || req.dbUserId
      );

    const storedSecret =
      encryptMfaSecret(
        enrollment.secret
      );

    /*
     * Setup establishes only a pending authenticator secret.
     *
     * Recovery credentials do not exist until successful TOTP
     * verification in /2fa/verify.
     */
    const prepared = await db
      .update(users)
      .set({
        mfaEnabled: false,
        mfaSecret: storedSecret,
        mfaBackupCodes: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(
            users.id,
            req.dbUserId
          ),
          eq(
            users.mfaEnabled,
            false
          )
        )
      )
      .returning({
        id: users.id,
      });

    /*
     * Older rows may contain NULL mfa_enabled. Preserve the same
     * security semantics without permitting an enabled account to be
     * downgraded by a racing setup request.
     */
    if (prepared.length !== 1) {
      const legacyRows = await db
        .select({
          mfaEnabled:
            users.mfaEnabled,
        })
        .from(users)
        .where(
          eq(
            users.id,
            req.dbUserId
          )
        )
        .limit(1);

      if (
        legacyRows.length !== 1 ||
        legacyRows[0].mfaEnabled === true
      ) {
        return badRequest(
          res,
          "Unable to start 2FA setup because the account security state changed."
        );
      }

      const legacyMfaEnabledPredicate =
        legacyRows[0].mfaEnabled === null
          ? isNull(users.mfaEnabled)
          : eq(
              users.mfaEnabled,
              false
            );

      const legacyPrepared = await db
        .update(users)
        .set({
          mfaEnabled: false,
          mfaSecret: storedSecret,
          mfaBackupCodes: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(
              users.id,
              req.dbUserId
            ),
            legacyMfaEnabledPredicate
          )
        )
        .returning({
          id: users.id,
        });

      if (legacyPrepared.length !== 1) {
        return badRequest(
          res,
          "Unable to start 2FA setup because the account security state changed."
        );
      }
    }

    return res.json({
      ok: true,
      qrCode:
        enrollment.qrCodeDataUrl,
    });
  } catch (error) {
    logger.error(
      "2FA setup failed",
      {
        ...safeAiRouteError(error, "ACCOUNT_FAILED_5"),
        requestId: req.requestId,
      }
    );

    return res
      .status(500)
      .json({
        ok: false,
        message: "Server error",
      });
  }
});

router.post("/2fa/verify", requireAuth, sensitiveRateLimit, async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const currentPassword =
      typeof req.body?.currentPassword === "string"
        ? req.body.currentPassword
        : "";

    const code =
      typeof req.body?.code === "string"
        ? req.body.code.trim()
        : "";

    if (!currentPassword) {
      return badRequest(
        res,
        "Current password is required"
      );
    }

    if (!/^\d{6}$/.test(code)) {
      return badRequest(
        res,
        "A 6-digit verification code is required"
      );
    }

    const userRows = await db
      .select({
        passwordHash:
          users.passwordHash,
        mfaSecret:
          users.mfaSecret,
        mfaEnabled:
          users.mfaEnabled,
      })
      .from(users)
      .where(
        eq(
          users.id,
          req.dbUserId
        )
      )
      .limit(1);

    if (userRows.length === 0) {
      return badRequest(
        res,
        "User not found"
      );
    }

    const user = userRows[0];

    if (!user.passwordHash) {
      return badRequest(
        res,
        "This account requires provider reauthentication before changing two-factor authentication."
      );
    }

    if (!user.mfaSecret) {
      return badRequest(
        res,
        "2FA setup not started. Please start setup first."
      );
    }

    if (user.mfaEnabled) {
      return badRequest(
        res,
        "2FA is already enabled"
      );
    }

    const passwordMatches =
      await bcrypt.compare(
        currentPassword,
        user.passwordHash
      );

    if (!passwordMatches) {
      return badRequest(
        res,
        "Current password is incorrect"
      );
    }

    const decryptedSecret =
      decryptMfaSecret(
        user.mfaSecret
      );

    if (
      !verifyTotpCode(
        decryptedSecret,
        code
      )
    ) {
      return badRequest(
        res,
        "Invalid verification code. Please check your authenticator app and try again."
      );
    }

    /*
     * Recovery credentials are generated only after both password
     * reauthentication and pending-secret TOTP verification succeed.
     *
     * A racing loser may generate an in-memory candidate set, but
     * only the transaction winner can persist hashes or return the
     * corresponding plaintext values.
     */
    const {
      codes,
      storage,
    } = generateMfaRecoverySet({
      count: 6,
    });

    const enabled =
      await db.transaction(
        async (tx) => {
          const locked = (await tx.execute(sql`
            SELECT password_hash, mfa_enabled, mfa_secret FROM users
            WHERE id = ${req.dbUserId} FOR UPDATE
          `)).rows?.[0];
          if (!locked || locked.mfa_enabled ||
              locked.password_hash !== user.passwordHash ||
              locked.mfa_secret !== user.mfaSecret) return false;
          if (!await reserveTotpStep(tx, req.dbUserId, locked.mfa_secret, code)) return false;
          const updated = await tx
            .update(users)
            .set({
              mfaEnabled: true,
              mfaBackupCodes:
                storage,
              updatedAt:
                new Date(),
            })
            .where(
              and(
                eq(
                  users.id,
                  req.dbUserId
                ),
                eq(
                  users.mfaEnabled,
                  false
                ),
                eq(
                  users.mfaSecret,
                  user.mfaSecret
                )
              )
            )
            .returning({
              id: users.id,
            });

          if (
            updated.length !== 1
          ) {
            throw new Error("MFA enable state changed after reservation");
          }

          await deleteMfaLoginChallengesForUser({
            userId:
              req.dbUserId,
            executor: tx,
          });

          await revokeAllRefreshTokens(
            req.dbUserId,
            tx
          );

          return true;
        }
      );

    if (!enabled) {
      return badRequest(
        res,
        "Unable to enable 2FA because the account security state changed."
      );
    }

    await logAuditEvent({
      userId: req.dbUserId,
      action:
        AuditActions.MFA_ENABLE ||
        "MFA_ENABLE",
      req,
    });

    /*
     * Plaintext recovery credentials cross the response boundary
     * exactly once after the security transaction has committed.
     */
    return res.json({
      ok: true,
      backupCodes: codes,
      message:
        "Two-factor authentication enabled successfully",
    });
  } catch (error) {
    logger.error(
      "2FA verify failed",
      {
        ...safeAiRouteError(error, "ACCOUNT_FAILED_6"),
        requestId: req.requestId,
      }
    );

    return res
      .status(500)
      .json({
        ok: false,
        message: "Server error",
      });
  }
});

router.post("/2fa/disable", requireAuth, sensitiveRateLimit, async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const currentPassword =
      typeof req.body?.currentPassword === "string"
        ? req.body.currentPassword
        : "";

    const code =
      typeof req.body?.code === "string"
        ? req.body.code.trim()
        : "";

    const recoveryCode =
      typeof req.body?.recoveryCode === "string"
        ? req.body.recoveryCode.trim()
        : "";

    if (!currentPassword) {
      return badRequest(
        res,
        "Current password is required"
      );
    }

    const totpSupplied =
      code.length > 0;

    const recoverySupplied =
      recoveryCode.length > 0;

    if (
      totpSupplied ===
      recoverySupplied
    ) {
      return badRequest(
        res,
        "Provide exactly one MFA verification method."
      );
    }

    if (
      totpSupplied &&
      !/^\d{6}$/.test(code)
    ) {
      return badRequest(
        res,
        "A 6-digit verification code is required"
      );
    }

    if (
      recoverySupplied &&
      recoveryCode.length > 128
    ) {
      return badRequest(
        res,
        "Invalid MFA recovery credential"
      );
    }

    const userRows = await db
      .select({
        passwordHash:
          users.passwordHash,
        mfaEnabled:
          users.mfaEnabled,
        mfaSecret:
          users.mfaSecret,
        mfaBackupCodes:
          users.mfaBackupCodes,
      })
      .from(users)
      .where(
        eq(
          users.id,
          req.dbUserId
        )
      )
      .limit(1);

    if (userRows.length === 0) {
      return badRequest(
        res,
        "User not found"
      );
    }

    const user = userRows[0];

    if (!user.mfaEnabled) {
      return badRequest(
        res,
        "2FA is not currently enabled"
      );
    }

    if (!user.passwordHash) {
      return badRequest(
        res,
        "This account requires provider reauthentication before changing two-factor authentication."
      );
    }

    const passwordMatches =
      await bcrypt.compare(
        currentPassword,
        user.passwordHash
      );

    if (!passwordMatches) {
      return badRequest(
        res,
        "Current password is incorrect"
      );
    }

    if (totpSupplied) {
      if (!user.mfaSecret) {
        return badRequest(
          res,
          "MFA authenticator state is unavailable"
        );
      }

      const secret =
        decryptMfaSecret(
          user.mfaSecret
        );

      if (
        !verifyTotpCode(
          secret,
          code
        )
      ) {
        return badRequest(
          res,
          "Invalid MFA verification credential"
        );
      }
    } else {
      if (!user.mfaBackupCodes) {
        return badRequest(
          res,
          "MFA recovery credentials are unavailable"
        );
      }

      let recoveryValid = false;

      try {
        recoveryValid =
          verifyMfaRecoveryCode({
            stored:
              user.mfaBackupCodes,
            code:
              recoveryCode,
          });
      } catch {
        recoveryValid = false;
      }

      if (!recoveryValid) {
        return badRequest(
          res,
          "Invalid MFA verification credential"
        );
      }
    }

    const disabled =
      await db.transaction(
        async (tx) => {
          const locked = (await tx.execute(sql`
            SELECT password_hash, mfa_enabled, mfa_secret, mfa_backup_codes FROM users
            WHERE id = ${req.dbUserId} FOR UPDATE
          `)).rows?.[0];
          if (!locked || !locked.mfa_enabled ||
              locked.password_hash !== user.passwordHash ||
              locked.mfa_secret !== user.mfaSecret ||
              locked.mfa_backup_codes !== user.mfaBackupCodes) return false;
          if (totpSupplied && !await reserveTotpStep(tx, req.dbUserId, locked.mfa_secret, code)) return false;
          const updated = await tx
            .update(users)
            .set({
              mfaEnabled: false,
              mfaSecret: null,
              mfaBackupCodes:
                null,
              updatedAt:
                new Date(),
            })
            .where(
              and(
                eq(
                  users.id,
                  req.dbUserId
                ),
                eq(
                  users.mfaEnabled,
                  true
                )
              )
            )
            .returning({
              id: users.id,
            });

          if (
            updated.length !== 1
          ) {
            throw new Error("MFA disable state changed after reservation");
          }

          await deleteMfaLoginChallengesForUser({
            userId:
              req.dbUserId,
            executor: tx,
          });

          await revokeAllRefreshTokens(
            req.dbUserId,
            tx
          );

          return true;
        }
      );

    if (!disabled) {
      return badRequest(
        res,
        "Unable to disable 2FA because the account security state changed."
      );
    }

    await logAuditEvent({
      userId: req.dbUserId,
      action:
        AuditActions.MFA_DISABLE ||
        "MFA_DISABLE",
      req,
    });

    return success(
      res,
      null,
      "Two-factor authentication disabled"
    );
  } catch (error) {
    logger.error(
      "2FA disable failed",
      {
        ...safeAiRouteError(error, "ACCOUNT_FAILED_7"),
        requestId: req.requestId,
      }
    );

    return res
      .status(500)
      .json({
        ok: false,
        message: "Server error",
      });
  }
});

function parseDeviceName(userAgent) {
  if (!userAgent) return 'Unknown Device';
  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/Android/i.test(userAgent)) return 'Android Device';
  if (/Windows/i.test(userAgent)) return 'Windows PC';
  if (/Macintosh/i.test(userAgent)) return 'Mac';
  if (/Linux/i.test(userAgent)) return 'Linux PC';
  return 'Unknown Device';
}


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "account", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
