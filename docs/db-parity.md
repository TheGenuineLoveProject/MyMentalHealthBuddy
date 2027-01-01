# Database parity check before publish

Replit publish compares the workspace development database with production. If development is missing a table or column that production has, the publish preview can propose a DROP. Run this check before every publish.

## Who runs it

Lupe runs this before every publish.

## Steps

1. Set `SOURCE_DATABASE_URL` to the production database. Use a read-only login. The check verifies the database certificate. Do not add `sslmode=no-verify`. `DATABASE_SSL=false` is allowed only when both hosts are local. A `host` or `port` query parameter is the host and port the check uses, matching node-postgres.
2. Set `TARGET_DATABASE_URL` to the workspace development database.
3. Run `npm run db:parity`.
4. Read the report. The additive SQL only adds what development lacks. It never drops a table or column, never changes a column type, and never turns row security off. A missing sequence is created with the source options. The check never changes an existing sequence value, never runs `ALTER SEQUENCE`, and never locks a table for a sequence. A sequence whose value, options, or ownership differ is listed under MANUAL REVIEW with a suggested statement that is not executed. If the login cannot read a sequence value, that value is listed as unreadable instead of unused. Identity sequence values are compared the same way.
5. If the additive SQL is not empty, apply it to development with `npm run db:parity -- --apply`. Set `APPLY_TARGET_HOST` to the exact development host. The check refuses `--apply` unless that value matches the target host after lowercasing and stripping a `-pooler` suffix and port. It also refuses when the target is the same database as the source, when the target matches `PROD_DB_HOST`, when the target endpoint ID matches a committed production hash, or when `TARGET_IS_PRODUCTION=1` or `NODE_ENV=production`. Keep the real production host in the private environment, not in this repository.
6. Run `npm run db:parity` again. The report should show no missing tables, columns, indexes, or constraints.
7. Open the Replit publish preview. Publish only if that preview shows no DROP and no DISABLE RLS.
8. If the report lists MANUAL REVIEW, stop and ask before publishing. Those differences are not safe to apply automatically.

## What the check compares

Public tables, columns, indexes, constraints, and whether row security is on. Catalog reads run in a read-only transaction. It writes only when `--apply` is passed, and only to the development database.
