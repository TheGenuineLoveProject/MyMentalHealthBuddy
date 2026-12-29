-- MANUAL ONLY. Owner-approved for disposable synthetic fixtures.
-- Configured databases and deployment still require separate approval.
BEGIN;
CREATE TABLE public.auth_session_families (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('account', 'exchanged_admin', 'oidc')),
  user_id uuid,
  oidc_session_hash text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK (
    (kind = 'account' AND user_id IS NOT NULL AND oidc_session_hash IS NULL)
    OR (kind = 'exchanged_admin' AND user_id IS NULL AND oidc_session_hash IS NULL)
    OR (kind = 'oidc' AND user_id IS NOT NULL AND oidc_session_hash IS NOT NULL)
  )
);
CREATE INDEX auth_session_families_user_id_idx ON public.auth_session_families (user_id);
CREATE INDEX auth_session_families_expires_at_idx ON public.auth_session_families (expires_at);
CREATE TABLE public.auth_session_refresh_credentials (
  token_hash text PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.auth_session_families(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX auth_session_refresh_credentials_session_id_idx
  ON public.auth_session_refresh_credentials (session_id);
COMMIT;
