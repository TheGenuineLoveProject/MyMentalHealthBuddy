# Database Migrations Guide

## Overview

The Genuine Love Project uses Drizzle ORM with PostgreSQL. Schema is declared in `shared/schema.mjs` and re-exported by `database/schema/index.ts`.

Do **not** run `npm run db:push` or `drizzle-kit push` against a configured database. Those commands can propose destructive changes, including dropping undeclared tables. This repository has no `db:push` script.

## Safe schema changes

1. Take a verified backup (`npm run db:backup`, then `npm run db:restore:verify` when a restore check is required).
2. Compare the live schema with `shared/schema.mjs` and `server/db/schema.canonical.sql`.
3. Write or select a reviewed migration, usually under `migrations/manual/`.
4. Apply that migration only after explicit owner approval.
5. Configured databases and production still need separate approval even when a migration file is marked for disposable fixtures.

Boot SQL and `IF NOT EXISTS` helpers may add missing objects. They are not a substitute for a reviewed migration.

## Schema Location

```
shared/schema.mjs
database/schema/index.ts
```

## Manual migrations

Reviewed files currently live in:

- `migrations/manual/20261008_revocable_sessions.sql`
- `migrations/manual/20261114_account_lifecycle.sql`
- `migrations/manual/20261117_mfa_totp_replay.sql`
- `migrations/manual/20261229_contact_messages.sql`

Read each file header before applying it. Several files say configured databases and deployment still require separate approval.

## Tables

Canonical table declarations live in `shared/schema.mjs`. Do not treat this short list as a complete inventory.

## Adding a New Table or Column

1. Define the change in `shared/schema.mjs`.
2. Add a reviewed SQL migration that matches that declaration.
3. Take a backup.
4. Apply the reviewed migration only after owner approval.
5. Update any storage helpers that read or write the new shape.

## Removing a Column

1. Confirm the column is unused.
2. Take a backup.
3. Apply a reviewed migration only after owner approval.
4. Column data will be lost.

## Backups

- Use `npm run db:backup` before schema changes.
- Use `npm run db:restore:verify` to check that a backup can be restored.
- Production backup and restore still need owner approval.

## Recovery

Restore from a verified backup. Do not recover schema by running `drizzle-kit push`.

## Best Practices

1. Always backup before schema changes
2. Test migrations on a disposable database first
3. Use additive changes when possible
4. Document breaking changes
5. Use reviewed migrations; do not push schema with drizzle-kit
6. Require owner approval before applying migrations to a configured database
