-- Approved for disposable qualification ONLY. Not part of startup/ensureSchema.
-- Rollback: disable new writes, retain both tables and all rows; no DROP/backfill.
BEGIN;
CREATE TABLE IF NOT EXISTS private_history_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tool_kind varchar(200) NOT NULL,
  schema_version integer NOT NULL DEFAULT 1 CHECK (schema_version = 1),
  payload jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE(user_id, tool_kind)
);
CREATE INDEX IF NOT EXISTS private_history_owner_updated
  ON private_history_items(user_id, updated_at DESC, id);
CREATE TABLE IF NOT EXISTS private_history_operations (
  user_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  request_fingerprint text NOT NULL,
  target_id uuid NOT NULL,
  operation_kind varchar(16) NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, operation_id)
);
COMMIT;
