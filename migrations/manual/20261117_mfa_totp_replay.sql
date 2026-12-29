-- PREPARED ONLY: configured application requires separately approved activation.
-- Retain across disable, password reset and factor replacement.
-- Never roll back to application code that ignores this fence.
CREATE TABLE IF NOT EXISTS mfa_totp_replay (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enrollment_digest text NOT NULL,
  last_step bigint NOT NULL CHECK (last_step >= 0)
);
