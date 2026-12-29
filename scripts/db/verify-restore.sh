#!/usr/bin/env bash
set -euo pipefail

# WARNING: This script RESTORES before it verifies. BACKUP_FILE SQL (including
# DROP statements) runs against RESTORE_DATABASE_URL. The operator must confirm
# that target is disposable; this script cannot establish target disposability.

if [ -z "${RESTORE_DATABASE_URL:-}" ]; then
  echo "ERROR: RESTORE_DATABASE_URL is not set."
  echo "This must point to a disposable restore-test database, never production."
  exit 1
fi

if [ -z "${BACKUP_FILE:-}" ]; then
  echo "ERROR: BACKUP_FILE is not set."
  echo "Example: BACKUP_FILE=backups/db/mmhb-db-backup-YYYY.sql npm run db:restore:verify"
  exit 1
fi

if [ ! -f "$BACKUP_FILE" ] || [ ! -r "$BACKUP_FILE" ] || [ ! -s "$BACKUP_FILE" ]; then
  echo "ERROR: BACKUP_FILE must be a readable, non-empty regular file."
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql is not installed."
  exit 1
fi

echo "Restoring backup into the configured target (must be disposable)..."
# Do not expose raw restore output: SQL errors can contain credentials or private
# records. Ignore psql startup files and fail instead of prompting for passwords.
if ! psql "$RESTORE_DATABASE_URL" -X -w -v ON_ERROR_STOP=1 -f "$BACKUP_FILE" >/dev/null 2>&1; then
  echo "ERROR: Database restore failed. Raw database output was suppressed."
  exit 1
fi

# Include the durable account lifecycle and session stores in recovery checks. Keep names in one allowlist for both
# the query and comparison; query success alone does not establish completeness.
required_tables=(
  users
  journals
  moods
  subscriptions
  user_preferences
  wellness_goals
  biometric_connections
  biometric_readings
  healing_journeys
  user_journey_progress
  account_deletion_requests
  account_conversation_state
  auth_session_families
  auth_session_refresh_credentials
  private_history_items
  private_history_operations
)
required_sql="$(printf "'%s'," "${required_tables[@]}")"
required_sql="${required_sql%,}"

echo "Checking critical tables..."
if ! restored_tables="$(psql "$RESTORE_DATABASE_URL" -X -w -v ON_ERROR_STOP=1 -qAtc "
SELECT table_name
FROM information_schema.tables
WHERE table_schema='public'
AND table_type='BASE TABLE'
AND table_name IN (${required_sql})
ORDER BY table_name;
" 2>/dev/null)"; then
  echo "ERROR: Required-table verification query failed. Raw database output was suppressed."
  exit 1
fi

expected_tables="$(printf '%s\n' "${required_tables[@]}" | LC_ALL=C sort)"
actual_tables="$(printf '%s\n' "$restored_tables" | LC_ALL=C sort)"
if [ "$actual_tables" != "$expected_tables" ]; then
  echo "ERROR: Restored database does not contain exactly the required base-table query results."
  # Never print arbitrary query output; only the fixed, non-sensitive allowlist.
  for table in "${required_tables[@]}"; do
    case $'\n'"$restored_tables"$'\n' in
      *$'\n'"$table"$'\n'*) ;;
      *) echo "ERROR: Required table missing: $table" ;;
    esac
  done
  exit 1
fi

printf '%s\n' "$expected_tables"
echo "=== DATABASE RESTORE VERIFY PASS ==="
