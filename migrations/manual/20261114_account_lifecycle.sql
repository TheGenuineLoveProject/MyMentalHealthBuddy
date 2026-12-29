-- Additive only. Conversation content is lazily imported from the owner's
-- existing files under a row lock; this migration reads no private content.
BEGIN;
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  request_key uuid NOT NULL,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, request_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_one_active
  ON public.account_deletion_requests (user_id) WHERE status = 'received';
CREATE TABLE IF NOT EXISTS public.account_conversation_state (
  user_id uuid PRIMARY KEY,
  generation integer NOT NULL DEFAULT 0 CHECK (generation >= 0),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  context jsonb,
  cleanup_pending boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (context IS NULL OR jsonb_typeof(context) = 'object')
);
CREATE INDEX IF NOT EXISTS account_conversation_cleanup_pending
  ON public.account_conversation_state (user_id) WHERE cleanup_pending = true;
-- No cascading foreign keys: pending erasure work and request receipts must
-- survive any separately approved account removal.
COMMIT;
