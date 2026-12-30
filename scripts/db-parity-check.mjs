#!/usr/bin/env node
// Read-only schema parity check. SOURCE is the reference database.
// TARGET is the database that should be brought up to match SOURCE.
// The script never writes unless --apply is passed, and --apply writes only to TARGET.

import pg from "pg";
import { getPostgresConnectionString, getPostgresSslConfig } from "../server/db/sslConfig.mjs";

const APPLY = process.argv.includes("--apply");
const SOURCE_URL = process.env.SOURCE_DATABASE_URL || "";
const TARGET_URL = process.env.TARGET_DATABASE_URL || "";

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!SOURCE_URL || !TARGET_URL) fail("SOURCE_DATABASE_URL and TARGET_DATABASE_URL are required.");

const DEFAULT_PROD_DB_HOSTS = [
  "ep-flat-flower-ae4c1cb7",
  // Owner-provided production hostname recorded in docs/production-hostname-handoff.md.
  "ep-flat-flower-ae4clcb7",
];

function normalizeHost(host) {
  let value = String(host || "").trim().toLowerCase().replace(/\.$/, "");
  if (value.endsWith(".neon.tech")) {
    const labels = value.split(".");
    if (labels[0].endsWith("-pooler")) {
      labels[0] = labels[0].slice(0, -"-pooler".length);
      value = labels.join(".");
    }
  }
  return value;
}

function databaseIdentity(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    return null;
  }
  const host = normalizeHost(url.hostname || url.searchParams.get("host") || "");
  const port = String(url.port || url.searchParams.get("port") || "5432");
  let database = "";
  try {
    database = decodeURIComponent((url.pathname || "").replace(/^\//, ""));
  } catch {
    return null;
  }
  if (!host || !database) return null;
  return { host, port, database };
}

function sameDatabase(left, right) {
  return left.host === right.host && left.port === right.port && left.database === right.database;
}

function productionHostEntries(env) {
  const entries = [...DEFAULT_PROD_DB_HOSTS];
  for (const part of String(env.PROD_DB_HOST || "").split(/[,\s]+/)) {
    const value = part.trim();
    if (value) entries.push(value);
  }
  return entries;
}

function hostMatchesProduction(host, entries) {
  const normalized = normalizeHost(host);
  const label = normalized.split(".")[0];
  return entries.some((entry) => {
    const needle = normalizeHost(String(entry).replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split("/")[0].split("@").pop().split(":")[0]);
    if (!needle) return false;
    const needleLabel = needle.split(".")[0];
    return normalized === needle || label === needle || label === needleLabel || normalized.startsWith(`${needle}.`);
  });
}

function productionWriteRefusal(targetIdentity, env) {
  if (String(env.TARGET_IS_PRODUCTION || "").trim() === "1") {
    return "Refusing to write: TARGET_IS_PRODUCTION=1.";
  }
  if (env.NODE_ENV === "production") {
    return "Refusing to write: NODE_ENV=production.";
  }
  if (hostMatchesProduction(targetIdentity.host, productionHostEntries(env))) {
    return "Refusing to write: TARGET_DATABASE_URL is the production database.";
  }
  return "";
}

const sourceIdentity = databaseIdentity(SOURCE_URL);
const targetIdentity = databaseIdentity(TARGET_URL);
if (!sourceIdentity || !targetIdentity) {
  fail("SOURCE_DATABASE_URL and TARGET_DATABASE_URL must be valid database URLs.");
}
if (sameDatabase(sourceIdentity, targetIdentity)) {
  fail("Refusing: TARGET_DATABASE_URL is the same database as SOURCE_DATABASE_URL.");
}
if (APPLY) {
  const refusal = productionWriteRefusal(targetIdentity, process.env);
  if (refusal) fail(refusal);
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

async function readSchema(client) {
  const tables = await client.query(`
    SELECT c.relname AS name, c.relrowsecurity AS rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname
  `);
  const columns = await client.query(`
    SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default,
           character_maximum_length, numeric_precision, numeric_scale
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `);
  const indexes = await client.query(`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY tablename, indexname
  `);
  const constraints = await client.query(`
    SELECT conrelid::regclass::text AS table_name, conname, contype, pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
    ORDER BY 1, 2
  `);
  const constraintIndexes = await client.query(`
    SELECT i.relname AS indexname
    FROM pg_constraint c
    JOIN pg_class i ON i.oid = c.conindid
    WHERE c.connamespace = 'public'::regnamespace AND c.conindid <> 0
  `);
  return {
    tables: tables.rows,
    columns: columns.rows,
    indexes: indexes.rows,
    constraints: constraints.rows,
    constraintIndexes: new Set(constraintIndexes.rows.map((row) => row.indexname)),
  };
}

function columnType(column) {
  if (column.data_type === "ARRAY") return `${column.udt_name.replace(/^_/, "")}[]`;
  if (column.data_type === "character varying" && column.character_maximum_length) {
    return `varchar(${column.character_maximum_length})`;
  }
  if (column.data_type === "character" && column.character_maximum_length) {
    return `char(${column.character_maximum_length})`;
  }
  if (column.data_type === "USER-DEFINED") return column.udt_name;
  return column.data_type;
}

function columnSql(column, { allowNotNull = true } = {}) {
  const parts = [quoteIdent(column.column_name), columnType(column)];
  if (column.column_default) parts.push(`DEFAULT ${column.column_default}`);
  if (allowNotNull && column.is_nullable === "NO") parts.push("NOT NULL");
  return parts.join(" ");
}

function indexSql(indexdef) {
  return String(indexdef)
    .replace(/^CREATE UNIQUE INDEX /i, "CREATE UNIQUE INDEX IF NOT EXISTS ")
    .replace(/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS ");
}

function constraintSql(table, constraint) {
  return `DO $$ BEGIN ALTER TABLE ${quoteIdent(table)} ADD CONSTRAINT ${quoteIdent(constraint.conname)} ${constraint.definition}; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;
}

function compare(source, target) {
  const report = [];
  const creates = [];
  const columnsToAdd = [];
  const constraintsToAdd = [];
  const foreignKeys = [];
  const indexesToAdd = [];
  const manual = [];
  const targetTables = new Map(target.tables.map((table) => [table.name, table]));
  const sourceTables = new Map(source.tables.map((table) => [table.name, table]));
  const missingTables = new Set();

  for (const table of source.tables) {
    const targetTable = targetTables.get(table.name);
    if (!targetTable) {
      missingTables.add(table.name);
      const cols = source.columns.filter((column) => column.table_name === table.name);
      report.push(`MISSING TABLE ${table.name}`);
      creates.push(`CREATE TABLE IF NOT EXISTS ${quoteIdent(table.name)} (\n  ${cols.map((column) => columnSql(column)).join(",\n  ")}\n);`);
      for (const constraint of source.constraints.filter((item) => item.table_name === table.name)) {
        const statement = constraintSql(table.name, constraint);
        if (constraint.contype === "f") foreignKeys.push(statement);
        else constraintsToAdd.push(statement);
      }
      if (table.rls) manual.push(`MANUAL REVIEW: ${table.name} has row security enabled on the source. This tool does not change row security.`);
      continue;
    }
    if (Boolean(table.rls) !== Boolean(targetTable.rls)) {
      manual.push(`MANUAL REVIEW: row security differs on ${table.name}. source=${table.rls} target=${targetTable.rls}`);
    }
  }

  for (const table of target.tables) {
    if (!sourceTables.has(table.name)) {
      manual.push(`MANUAL REVIEW: target has extra table ${table.name}. This tool does not drop tables.`);
    }
  }

  const targetColumns = new Map(target.columns.map((column) => [`${column.table_name}.${column.column_name}`, column]));
  const sourceColumns = new Map(source.columns.map((column) => [`${column.table_name}.${column.column_name}`, column]));
  for (const column of source.columns) {
    if (!targetTables.has(column.table_name)) continue;
    const key = `${column.table_name}.${column.column_name}`;
    const other = targetColumns.get(key);
    if (!other) {
      report.push(`MISSING COLUMN ${key}`);
      const needsBackfill = column.is_nullable === "NO" && !column.column_default;
      columnsToAdd.push(`ALTER TABLE ${quoteIdent(column.table_name)} ADD COLUMN IF NOT EXISTS ${columnSql(column, { allowNotNull: !needsBackfill })};`);
      if (needsBackfill) {
        manual.push(`MANUAL REVIEW: ${key} is NOT NULL and has no default. The column is added as nullable so existing rows are kept. Set NOT NULL only after those rows have values.`);
      }
      continue;
    }
    if (columnType(column) !== columnType(other) || column.is_nullable !== other.is_nullable || String(column.column_default || "") !== String(other.column_default || "")) {
      manual.push(`MANUAL REVIEW: column ${key} differs. source=${columnType(column)} nullable=${column.is_nullable} default=${column.column_default || ""} target=${columnType(other)} nullable=${other.is_nullable} default=${other.column_default || ""}`);
    }
  }
  for (const column of target.columns) {
    const key = `${column.table_name}.${column.column_name}`;
    if (!sourceColumns.has(key) && sourceTables.has(column.table_name)) {
      manual.push(`MANUAL REVIEW: target has extra column ${key}. This tool does not drop columns.`);
    }
  }

  const targetConstraints = new Map(target.constraints.map((item) => [`${item.table_name}.${item.conname}`, item]));
  for (const constraint of source.constraints) {
    if (!targetTables.has(constraint.table_name)) continue;
    const key = `${constraint.table_name}.${constraint.conname}`;
    const other = targetConstraints.get(key);
    if (!other) {
      report.push(`MISSING CONSTRAINT ${key}`);
      const statement = constraintSql(constraint.table_name, constraint);
      if (constraint.contype === "f") foreignKeys.push(statement);
      else constraintsToAdd.push(statement);
    } else if (other.definition !== constraint.definition) {
      manual.push(`MANUAL REVIEW: constraint ${key} differs.`);
    }
  }

  const targetIndexes = new Map(target.indexes.map((index) => [index.indexname, index]));
  for (const index of source.indexes) {
    if (source.constraintIndexes.has(index.indexname)) continue;
    const other = targetIndexes.get(index.indexname);
    if (!other) {
      if (!targetTables.has(index.tablename) && !missingTables.has(index.tablename)) continue;
      report.push(`MISSING INDEX ${index.indexname}`);
      indexesToAdd.push(`${indexSql(index.indexdef)};`);
    } else if (other.indexdef !== index.indexdef) {
      manual.push(`MANUAL REVIEW: index ${index.indexname} differs.`);
    }
  }

  const sql = [...creates, ...columnsToAdd, ...constraintsToAdd, ...indexesToAdd, ...foreignKeys];
  return { report, sql, manual };
}

function assertSafe(sql) {
  for (const statement of sql) {
    if (/\bDROP\b/i.test(statement) || /\bALTER\s+TYPE\b/i.test(statement) || /\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(statement)) {
      throw new Error(`Refusing unsafe statement: ${statement}`);
    }
  }
}

const ssl = getPostgresSslConfig();
const source = new pg.Client({ connectionString: getPostgresConnectionString(SOURCE_URL), ssl });
const target = new pg.Client({ connectionString: getPostgresConnectionString(TARGET_URL), ssl });
await source.connect();
await target.connect();
try {
  await source.query("SET default_transaction_read_only = on");
  const sourceSchema = await readSchema(source);
  const targetSchema = await readSchema(target);
  const result = compare(sourceSchema, targetSchema);
  assertSafe(result.sql);
  console.log("PARITY REPORT");
  for (const line of result.report) console.log(line);
  if (!result.report.length) console.log("No missing tables, columns, indexes, or constraints.");
  console.log("ADDITIVE SQL");
  if (!result.sql.length) console.log("-- none");
  for (const statement of result.sql) console.log(statement);
  console.log("MANUAL REVIEW");
  if (!result.manual.length) console.log("None.");
  for (const line of result.manual) console.log(line);
  if (APPLY) {
    await target.query("BEGIN");
    try {
      for (const statement of result.sql) await target.query(statement);
      await target.query("COMMIT");
    } catch (error) {
      await target.query("ROLLBACK");
      throw error;
    }
    console.log(`APPLIED ${result.sql.length} statements to TARGET.`);
  } else {
    console.log("No changes written. Re-run with --apply to apply the additive SQL to TARGET.");
  }
} finally {
  await source.end();
  await target.end();
}
