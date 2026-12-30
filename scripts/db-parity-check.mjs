#!/usr/bin/env node
// Read-only schema parity check. SOURCE is the reference database.
// TARGET is the database that should be brought up to match SOURCE.
// The script never writes unless --apply is passed, and --apply writes only to TARGET.

import pg from "pg";

const APPLY = process.argv.includes("--apply");
const SOURCE_URL = process.env.SOURCE_DATABASE_URL || "";
const TARGET_URL = process.env.TARGET_DATABASE_URL || "";

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!SOURCE_URL || !TARGET_URL) fail("SOURCE_DATABASE_URL and TARGET_DATABASE_URL are required.");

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
  return {
    tables: tables.rows,
    columns: columns.rows,
    indexes: indexes.rows,
    constraints: constraints.rows,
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

function columnSql(column) {
  const parts = [quoteIdent(column.column_name), columnType(column)];
  if (column.column_default) parts.push(`DEFAULT ${column.column_default}`);
  if (column.is_nullable === "NO") parts.push("NOT NULL");
  return parts.join(" ");
}

function indexSql(indexdef) {
  return String(indexdef)
    .replace(/^CREATE UNIQUE INDEX /i, "CREATE UNIQUE INDEX IF NOT EXISTS ")
    .replace(/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS ");
}

function compare(source, target) {
  const report = [];
  const sql = [];
  const manual = [];
  const targetTables = new Map(target.tables.map((table) => [table.name, table]));
  const sourceTables = new Map(source.tables.map((table) => [table.name, table]));

  for (const table of source.tables) {
    const targetTable = targetTables.get(table.name);
    if (!targetTable) {
      const cols = source.columns.filter((column) => column.table_name === table.name);
      report.push(`MISSING TABLE ${table.name}`);
      sql.push(`CREATE TABLE IF NOT EXISTS ${quoteIdent(table.name)} (\n  ${cols.map(columnSql).join(",\n  ")}\n);`);
      for (const constraint of source.constraints.filter((item) => item.table_name === table.name && item.contype !== "p")) {
        sql.push(
          `DO $$ BEGIN ALTER TABLE ${quoteIdent(table.name)} ADD CONSTRAINT ${quoteIdent(constraint.conname)} ${constraint.definition}; EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;`,
        );
      }
      const pk = source.constraints.find((item) => item.table_name === table.name && item.contype === "p");
      if (pk && !sql[sql.length - 1]?.includes("PRIMARY KEY")) {
        sql.push(
          `DO $$ BEGIN ALTER TABLE ${quoteIdent(table.name)} ADD CONSTRAINT ${quoteIdent(pk.conname)} ${pk.definition}; EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;`,
        );
      }
      for (const index of source.indexes.filter((item) => item.tablename === table.name && !/_pkey$/.test(item.indexname))) {
        sql.push(`${indexSql(index.indexdef)};`);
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
      sql.push(`ALTER TABLE ${quoteIdent(column.table_name)} ADD COLUMN IF NOT EXISTS ${columnSql(column)};`);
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

  const targetIndexes = new Map(target.indexes.map((index) => [index.indexname, index]));
  for (const index of source.indexes) {
    if (!targetTables.has(index.tablename) && !sourceTables.has(index.tablename)) continue;
    const other = targetIndexes.get(index.indexname);
    if (!other) {
      if (!targetTables.has(index.tablename) && sourceTables.has(index.tablename)) {
        // Created with the missing table above, except indexes are emitted there too.
        continue;
      }
      report.push(`MISSING INDEX ${index.indexname}`);
      sql.push(`${indexSql(index.indexdef)};`);
    } else if (other.indexdef !== index.indexdef) {
      manual.push(`MANUAL REVIEW: index ${index.indexname} differs.`);
    }
  }

  const targetConstraints = new Map(target.constraints.map((item) => [`${item.table_name}.${item.conname}`, item]));
  for (const constraint of source.constraints) {
    if (!targetTables.has(constraint.table_name)) continue;
    const key = `${constraint.table_name}.${constraint.conname}`;
    const other = targetConstraints.get(key);
    if (!other) {
      report.push(`MISSING CONSTRAINT ${key}`);
      sql.push(
        `DO $$ BEGIN ALTER TABLE ${quoteIdent(constraint.table_name)} ADD CONSTRAINT ${quoteIdent(constraint.conname)} ${constraint.definition}; EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;`,
      );
    } else if (other.definition !== constraint.definition) {
      manual.push(`MANUAL REVIEW: constraint ${key} differs.`);
    }
  }

  return { report, sql, manual };
}

function assertSafe(sql) {
  for (const statement of sql) {
    if (/\bDROP\b/i.test(statement) || /\bALTER\s+TYPE\b/i.test(statement) || /\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(statement)) {
      throw new Error(`Refusing unsafe statement: ${statement}`);
    }
  }
}

const source = new pg.Client({ connectionString: SOURCE_URL });
const target = new pg.Client({ connectionString: TARGET_URL });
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
    for (const statement of result.sql) await target.query(statement);
    console.log(`APPLIED ${result.sql.length} statements to TARGET.`);
  } else {
    console.log("No changes written. Re-run with --apply to apply the additive SQL to TARGET.");
  }
} finally {
  await source.end();
  await target.end();
}
