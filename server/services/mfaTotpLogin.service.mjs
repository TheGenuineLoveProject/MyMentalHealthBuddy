import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import db from "../db/client.mjs";
import { decryptMfaSecret, matchedTotpStep } from "../auth/mfa.service.mjs";
import { consumeMfaLoginChallenge } from "./mfaChallenges.service.mjs";
import { createSessionInTransaction } from "./sessionBoundary.mjs";

class FactorDenied extends Error {}

// Caller owns the transaction and authoritative user-row lock. Keep the
// account-wide fence across replacement, reset and disable; never store OTPs.
export async function reserveTotpStep(tx, userId, encryptedSecret, code) {
  let secret;
  try { secret = decryptMfaSecret(encryptedSecret); } catch { return false; }
  const step = matchedTotpStep(secret, code);
  if (step === null) return false;
  const enrollment = crypto.createHash("sha256").update(encryptedSecret).digest("hex");
  const accepted = (await tx.execute(sql`
    INSERT INTO mfa_totp_replay(user_id, enrollment_digest, last_step)
    VALUES (${userId}, ${enrollment}, ${step})
    ON CONFLICT(user_id) DO UPDATE
      SET enrollment_digest = EXCLUDED.enrollment_digest, last_step = EXCLUDED.last_step
      WHERE mfa_totp_replay.last_step < EXCLUDED.last_step
    RETURNING user_id
  `)).rows;
  return accepted?.length === 1;
}

export async function consumeMfaTotpLogin({ userId, jti, code }) {
  try {
    return await db.transaction(async tx => {
      const user = (await tx.execute(sql`
        SELECT id, email, name, role, mfa_enabled, mfa_secret, created_at,
               subscription_status, subscription_expires_at, profile_image_url, timezone
        FROM users WHERE id = ${userId} FOR UPDATE
      `)).rows?.[0];
      if (!user?.mfa_enabled || !user.mfa_secret) throw new FactorDenied();
      if (!await reserveTotpStep(tx, user.id, user.mfa_secret, code)) throw new FactorDenied();
      if (!await consumeMfaLoginChallenge({ userId: user.id, jti, executor: tx })) throw new FactorDenied();
      const session = await createSessionInTransaction(tx, { userId: user.id });
      return { ...session, user };
    });
  } catch (error) {
    if (error instanceof FactorDenied) return null;
    throw error; // Storage/signing failures roll back, never fall back to acceptance.
  }
}
