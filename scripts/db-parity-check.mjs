#!/usr/bin/env node
// Read-only schema parity check. SOURCE is the reference database.
// TARGET is the database that should be brought up to match SOURCE.
// The script never writes unless --apply is passed, and --apply writes only to TARGET.

import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { parse as parseConnectionString } from "pg-connection-string";
import { getPostgresConnectionString, getPostgresSslConfig } from "../server/db/sslConfig.mjs";

const APPLY = process.argv.includes("--apply");
const SOURCE_URL = process.env.SOURCE_DATABASE_URL || "";
const TARGET_URL = process.env.TARGET_DATABASE_URL || "";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const DEFAULT_PROD_DB_HOSTS = [
  "ep-flat-flower-ae4c1cb7",
  // Owner-provided production hostname recorded in docs/production-hostname-handoff.md.
  "ep-flat-flower-ae4clcb7",
];

function normalizeHost(host) {
  let value = String(host || "").trim().toLowerCase().replace(/\.$/, "");
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  if (value.endsWith(".neon.tech")) {
    const labels = value.split(".");
    if (labels[0].endsWith("-pooler")) {
      labels[0] = labels[0].slice(0, -"-pooler".length);
      value = labels.join(".");
    }
  }
  return value;
}

function lastQueryValue(url, key) {
  const values = url.searchParams.getAll(key);
  return values.length ? values[values.length - 1] : "";
}

export function databaseIdentity(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    return null;
  }
  // node-postgres lets host= and port= override the URL host and port.
  // When a key is repeated, pg-connection-string keeps the last value.
  const host = normalizeHost(lastQueryValue(url, "host") || url.hostname || "");
  const port = String(lastQueryValue(url, "port") || url.port || "5432");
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

export function isLoopbackHost(host) {
  const value = normalizeHost(host);
  return value === "localhost" || value === "127.0.0.1" || value === "::1" || value.startsWith("/");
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
           character_maximum_length, numeric_precision, numeric_scale, datetime_precision
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `);
  const identities = await client.query(`
    SELECT c.relname AS table_name,
           a.attname AS column_name,
           a.attidentity,
           s.seqstart,
           s.seqincrement,
           s.seqmin,
           s.seqmax,
           s.seqcache,
           s.seqcycle
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_depend d ON d.refobjid = c.oid AND d.refobjsubid = a.attnum AND d.deptype = 'i' AND d.classid = 'pg_class'::regclass
    LEFT JOIN pg_sequence s ON s.seqrelid = d.objid
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
  `);
  const identityByColumn = new Map(identities.rows.map((row) => [`${row.table_name}.${row.column_name}`, row]));
  for (const column of columns.rows) {
    const identity = identityByColumn.get(`${column.table_name}.${column.column_name}`);
    column.attidentity = identity?.attidentity || "";
    column.identity_options = identity && identity.attidentity && identity.seqstart != null ? identity : null;
  }
  const indexes = await client.query(`
    SELECT i.tablename,
           i.indexname,
           i.indexdef,
           ARRAY(
             SELECT a.attname
             FROM pg_class idx
             JOIN pg_namespace n ON n.oid = idx.relnamespace
             JOIN pg_index x ON x.indexrelid = idx.oid
             JOIN pg_attribute a ON a.attrelid = x.indrelid AND a.attnum = ANY(x.indkey)
             WHERE n.nspname = 'public' AND idx.relname = i.indexname
           ) AS columns
    FROM pg_indexes i
    WHERE i.schemaname = 'public'
    ORDER BY i.tablename, i.indexname
  `);
  const constraints = await client.query(`
    SELECT c.conrelid::regclass::text AS table_name,
           c.conname,
           c.contype,
           pg_get_constraintdef(c.oid) AS definition,
           ref.relname AS referenced_table,
           ARRAY(
             SELECT a.attname
             FROM unnest(c.conkey) AS cols(attnum)
             JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = cols.attnum
           ) AS columns
    FROM pg_constraint c
    LEFT JOIN pg_class ref ON ref.oid = c.confrelid
    WHERE c.connamespace = 'public'::regnamespace AND c.contype <> 'n'
    ORDER BY 1, 2
  `);
  const constraintIndexes = await client.query(`
    SELECT i.relname AS indexname
    FROM pg_constraint c
    JOIN pg_class i ON i.oid = c.conindid
    WHERE c.connamespace = 'public'::regnamespace AND c.conindid <> 0
  `);
  const sequences = await client.query(`
    SELECT seq.relname AS name,
           format_type(s.seqtypid, NULL) AS data_type,
           s.seqincrement,
           s.seqmin,
           s.seqmax,
           s.seqstart,
           s.seqcache,
           s.seqcycle,
           tbl.relname AS owned_table,
           attr.attname AS owned_column,
           dep.deptype AS ownership
    FROM pg_class seq
    JOIN pg_namespace seq_ns ON seq_ns.oid = seq.relnamespace
    JOIN pg_sequence s ON s.seqrelid = seq.oid
    LEFT JOIN pg_depend dep ON dep.objid = seq.oid AND dep.deptype IN ('a', 'i') AND dep.classid = 'pg_class'::regclass
    LEFT JOIN pg_class tbl ON tbl.oid = dep.refobjid
    LEFT JOIN pg_attribute attr ON attr.attrelid = tbl.oid AND attr.attnum = dep.refobjsubid
    WHERE seq.relkind = 'S' AND seq_ns.nspname = 'public'
    ORDER BY seq.relname
  `);
  return {
    tables: tables.rows,
    columns: columns.rows,
    indexes: indexes.rows,
    constraints: constraints.rows,
    constraintIndexes: new Set(constraintIndexes.rows.map((row) => row.indexname)),
    sequences: sequences.rows,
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
  if ((column.data_type === "numeric" || column.data_type === "decimal") && column.numeric_precision != null) {
    return column.numeric_scale != null
      ? `numeric(${column.numeric_precision},${column.numeric_scale})`
      : `numeric(${column.numeric_precision})`;
  }
  if (column.datetime_precision != null && /^(timestamp|time)\b/.test(column.data_type)) {
    const zone = /with time zone$/.test(column.data_type) ? " with time zone" : " without time zone";
    const base = column.data_type.startsWith("timestamp") ? "timestamp" : "time";
    return `${base}(${column.datetime_precision})${zone}`;
  }
  return column.data_type;
}

function sequenceNameFromDefault(columnDefault) {
  const match = String(columnDefault || "").match(/nextval\('([^']+)'(?:::regclass)?\)/i);
  return match ? match[1].replace(/"/g, "") : "";
}

function quoteQualified(name) {
  return String(name).split(".").map((part) => quoteIdent(part)).join(".");
}

function identitySql(column) {
  if (column.attidentity !== "a" && column.attidentity !== "d") return "";
  const options = column.identity_options;
  if (!options) return null;
  const generation = column.attidentity === "a" ? "ALWAYS" : "BY DEFAULT";
  const cycle = options.seqcycle ? "CYCLE" : "NO CYCLE";
  return `GENERATED ${generation} AS IDENTITY (START WITH ${options.seqstart} INCREMENT BY ${options.seqincrement} MINVALUE ${options.seqmin} MAXVALUE ${options.seqmax} CACHE ${options.seqcache} ${cycle})`;
}

function identitySignature(column) {
  if (column.attidentity !== "a" && column.attidentity !== "d") return "";
  const options = column.identity_options;
  if (!options) return "unreadable";
  return [column.attidentity, options.seqstart, options.seqincrement, options.seqmin, options.seqmax, options.seqcache, options.seqcycle].join(":");
}

function columnSql(column, { allowNotNull = true } = {}) {
  const parts = [quoteIdent(column.column_name), columnType(column)];
  const identity = identitySql(column);
  if (identity) parts.push(identity);
  else if (column.column_default) parts.push(`DEFAULT ${column.column_default}`);
  if (allowNotNull && column.is_nullable === "NO") parts.push("NOT NULL");
  return parts.join(" ");
}

function sequenceOptionsSql(sequence) {
  const increment = Number(sequence?.seqincrement ?? 1);
  const min = sequence?.seqmin ?? (increment < 0 ? "-2147483648" : 1);
  const max = sequence?.seqmax ?? (increment < 0 ? -1 : "2147483647");
  const start = sequence?.seqstart ?? (increment < 0 ? max : min);
  const cache = sequence?.seqcache ?? 1;
  const cycle = sequence?.seqcycle ? "CYCLE" : "NO CYCLE";
  return `INCREMENT BY ${increment} MINVALUE ${min} MAXVALUE ${max} START WITH ${start} CACHE ${cache} ${cycle}`;
}

function sequenceOptionsDiffer(source, target) {
  return ["seqincrement", "seqmin", "seqmax", "seqstart", "seqcache", "seqcycle"].some((key) => String(source?.[key]) !== String(target?.[key]));
}

function sequenceStartSql(sequenceName, columns, sequence, lockIncrement) {
  const seq = quoteQualified(sequenceName);
  const locks = [...new Set(columns.map(({ table }) => `LOCK TABLE ${quoteIdent(table)} IN ACCESS EXCLUSIVE MODE;`))];
  const descending = Number(sequence?.seqincrement ?? 1) < 0;
  const aggregate = descending ? "MIN" : "MAX";
  const pick = descending ? "LEAST" : "GREATEST";
  const peaks = columns.map(({ table, column }) => `(SELECT ${aggregate}(${quoteIdent(column)}) FROM ${quoteIdent(table)})`);
  const peak = peaks.length === 1 ? peaks[0] : `(SELECT ${aggregate}(value) FROM (VALUES ${peaks.map((item) => `(${item})`).join(", ")}) AS peak(value))`;
  const current = `(SELECT last_value FROM ${seq})`;
  const called = `(SELECT is_called FROM ${seq})`;
  const step = Number.isFinite(Number(lockIncrement)) ? Number(lockIncrement) : 1;
  return [
    ...locks,
    `ALTER SEQUENCE ${seq} INCREMENT BY ${step};`,
    `SELECT setval('${seq.replace(/'/g, "''")}', ${pick}(COALESCE(${peak}, ${current}), ${current}), CASE WHEN ${peak} IS NULL THEN ${called} ELSE true END);`,
  ];
}

function sequenceCompatible(column) {
  return ["smallint", "integer", "bigint"].includes(column?.data_type);
}

function asNameList(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value) return [];
  return String(value).replace(/^{|}$/g, "").split(",").map((item) => item.replace(/^"|"$/g, "")).filter(Boolean);
}

function columnsUsingSequence(columns, sequenceName) {
  return columns
    .filter((column) => sequenceNameFromDefault(column.column_default).split(".").pop() === sequenceName)
    .map((column) => ({ table: column.table_name, column: column.column_name }));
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
  const sequences = [];
  const sequenceStarts = [];
  const sequenceOwners = [];
  const skippedTables = new Set();
  const skippedColumns = new Set();
  const createdSequences = new Set();
  const seenSequences = new Set();
  const creates = [];
  const columnsToAdd = [];
  const sourceSequences = new Map((source.sequences || []).map((sequence) => [sequence.name, sequence]));
  const targetSequences = new Map((target.sequences || []).map((sequence) => [sequence.name, sequence]));
  const rememberSequence = (column) => {
    if (column.attidentity === "a" || column.attidentity === "d") return;
    const rawName = sequenceNameFromDefault(column.column_default);
    if (!rawName) return;
    const name = rawName.split(".").pop();
    if (seenSequences.has(name)) return;
    seenSequences.add(name);
    const sourceSequence = sourceSequences.get(name);
    const sequenceType = sourceSequence?.data_type || (column.data_type === "bigint" || column.data_type === "smallint" ? column.data_type : "integer");
    const targetSequence = targetSequences.get(name);
    if (!targetSequence) {
      sequences.push(`CREATE SEQUENCE IF NOT EXISTS ${quoteQualified(rawName)} AS ${sequenceType} ${sequenceOptionsSql(sourceSequence)};`);
      createdSequences.add(name);
    } else if (targetSequence.data_type !== sequenceType || sequenceOptionsDiffer(sourceSequence, targetSequence)) {
      manual.push(`MANUAL REVIEW: sequence ${name} differs. source=${sequenceType} target=${targetSequence.data_type}`);
    }
    if (sourceSequence?.ownership === "i" || targetSequence?.ownership === "i") {
      manual.push(`MANUAL REVIEW: sequence ${name} is an identity sequence. This tool does not change identity ownership.`);
      return;
    }
    const ownedTable = sourceSequence?.owned_table || "";
    const ownedColumn = sourceSequence?.owned_column || "";
    const targetOwnedTable = targetSequence?.owned_table || "";
    const targetOwnedColumn = targetSequence?.owned_column || "";
    if (ownedTable !== targetOwnedTable || ownedColumn !== targetOwnedColumn) {
      if (ownedTable && !targetOwnedTable) {
        sequenceOwners.push(`ALTER SEQUENCE ${quoteQualified(rawName)} OWNED BY ${quoteIdent(ownedTable)}.${quoteIdent(ownedColumn)};`);
      } else if (targetSequence) {
        manual.push(`MANUAL REVIEW: sequence ${name} ownership differs. source=${ownedTable || "unowned"}.${ownedColumn || ""} target=${targetOwnedTable || "unowned"}.${targetOwnedColumn || ""}`);
      } else if (!ownedTable) {
        // Source sequence is intentionally unowned. Create it without OWNED BY.
      }
    }
  };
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
      const unreproducible = cols.filter((column) => identitySql(column) === null);
      if (unreproducible.length) {
        skippedTables.add(table.name);
        missingTables.delete(table.name);
        for (const column of unreproducible) {
          manual.push(`MANUAL REVIEW: ${table.name}.${column.column_name} is an identity column whose sequence options could not be read. The table was not created.`);
        }
        continue;
      }
      for (const column of cols) rememberSequence(column);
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
      if (identitySql(column) === null) {
        skippedColumns.add(key);
        manual.push(`MANUAL REVIEW: ${key} is an identity column whose sequence options could not be read. The column was not created.`);
        continue;
      }
      rememberSequence(column);
      const identity = column.attidentity === "a" || column.attidentity === "d";
      const needsBackfill = !identity && column.is_nullable === "NO" && !column.column_default;
      columnsToAdd.push(`ALTER TABLE ${quoteIdent(column.table_name)} ADD COLUMN IF NOT EXISTS ${columnSql(column, { allowNotNull: identity || !needsBackfill })};`);
      if (needsBackfill) {
        manual.push(`MANUAL REVIEW: ${key} is NOT NULL and has no default. The column is added as nullable so existing rows are kept. Set NOT NULL only after those rows have values.`);
      }
      continue;
    }
    if (columnType(column) !== columnType(other) || column.is_nullable !== other.is_nullable || String(column.column_default || "") !== String(other.column_default || "") || identitySignature(column) !== identitySignature(other)) {
      manual.push(`MANUAL REVIEW: column ${key} differs. source=${columnType(column)} nullable=${column.is_nullable} default=${column.column_default || ""} identity=${identitySignature(column) || "none"} target=${columnType(other)} nullable=${other.is_nullable} default=${other.column_default || ""} identity=${identitySignature(other) || "none"}`);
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
    if (!targetTables.has(constraint.table_name) || skippedTables.has(constraint.table_name)) continue;
    if (constraint.referenced_table && skippedTables.has(constraint.referenced_table)) continue;
    if (asNameList(constraint.columns).some((column) => skippedColumns.has(`${constraint.table_name}.${column}`))) continue;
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
      if (skippedTables.has(index.tablename)) continue;
      if (asNameList(index.columns).some((column) => skippedColumns.has(`${index.tablename}.${column}`))) continue;
      if (!targetTables.has(index.tablename) && !missingTables.has(index.tablename)) continue;
      report.push(`MISSING INDEX ${index.indexname}`);
      indexesToAdd.push(`${indexSql(index.indexdef)};`);
    } else if (other.indexdef !== index.indexdef) {
      manual.push(`MANUAL REVIEW: index ${index.indexname} differs.`);
    }
  }

  for (const sequence of source.sequences || []) {
    if (seenSequences.has(sequence.name)) continue;
    const ownerReady = !sequence.owned_table || targetTables.has(sequence.owned_table) || missingTables.has(sequence.owned_table);
    const usedByPresentColumn = columnsUsingSequence(source.columns, sequence.name).some((column) => targetTables.has(column.table) && !skippedTables.has(column.table));
    if (!ownerReady && !usedByPresentColumn) continue;
    const other = targetSequences.get(sequence.name);
    if (!other) {
      report.push(`MISSING SEQUENCE ${sequence.name}`);
      if (sequence.ownership === "i") {
        manual.push(`MANUAL REVIEW: identity sequence ${sequence.name} is missing on ${sequence.owned_table}. This tool does not rewrite identity columns.`);
        continue;
      }
      sequences.push(`CREATE SEQUENCE IF NOT EXISTS ${quoteIdent(sequence.name)} AS ${sequence.data_type} ${sequenceOptionsSql(sequence)};`);
      createdSequences.add(sequence.name);
      if (sequence.owned_table && ownerReady) {
        sequenceOwners.push(`ALTER SEQUENCE ${quoteIdent(sequence.name)} OWNED BY ${quoteIdent(sequence.owned_table)}.${quoteIdent(sequence.owned_column)};`);
      }
      continue;
    }
    if (sequence.ownership === "i" || other.ownership === "i") {
      if (sequence.ownership !== other.ownership || other.owned_table !== sequence.owned_table || other.owned_column !== sequence.owned_column) {
        manual.push(`MANUAL REVIEW: identity sequence ${sequence.name} differs.`);
      }
      continue;
    }
    if (other.data_type !== sequence.data_type || sequenceOptionsDiffer(sequence, other)) {
      manual.push(`MANUAL REVIEW: sequence ${sequence.name} differs. source=${sequence.data_type} increment=${sequence.seqincrement} target=${other.data_type} increment=${other.seqincrement}`);
    }
    const sourceOwner = `${sequence.owned_table || ""}.${sequence.owned_column || ""}`;
    const targetOwner = `${other.owned_table || ""}.${other.owned_column || ""}`;
    if (sourceOwner !== targetOwner) {
      if (sequence.owned_table && !other.owned_table && ownerReady && !skippedTables.has(sequence.owned_table) && !skippedColumns.has(`${sequence.owned_table}.${sequence.owned_column}`)) {
        sequenceOwners.push(`ALTER SEQUENCE ${quoteIdent(sequence.name)} OWNED BY ${quoteIdent(sequence.owned_table)}.${quoteIdent(sequence.owned_column)};`);
      } else {
        manual.push(`MANUAL REVIEW: sequence ${sequence.name} ownership differs. source=${sequence.owned_table || "unowned"} target=${other.owned_table || "unowned"}`);
      }
    }
  }

  for (const sequence of target.sequences || []) {
    if (sourceSequences.has(sequence.name)) continue;
    manual.push(`MANUAL REVIEW: target has extra sequence ${sequence.name}. This tool does not drop sequences.`);
  }

  for (const sequence of source.sequences || []) {
    if (sequence.ownership === "i") continue;
    if (!targetSequences.has(sequence.name) && !createdSequences.has(sequence.name)) continue;
    const users = columnsUsingSequence(source.columns, sequence.name);
    if (sequence.owned_table && !users.some((column) => column.table === sequence.owned_table && column.column === sequence.owned_column)) {
      users.push({ table: sequence.owned_table, column: sequence.owned_column });
    }
    const present = users.filter((column) => {
      if (skippedTables.has(column.table) || skippedColumns.has(`${column.table}.${column.column}`)) return false;
      if (targetColumns.has(`${column.table}.${column.column}`)) return true;
      return columnsToAdd.some((statement) => statement.startsWith(`ALTER TABLE ${quoteIdent(column.table)} ADD COLUMN IF NOT EXISTS ${quoteIdent(column.column)} `));
    });
    const compatible = present.filter((column) => {
      const targetColumn = targetColumns.get(`${column.table}.${column.column}`);
      const sourceColumn = sourceColumns.get(`${column.table}.${column.column}`);
      return sequenceCompatible(targetColumn || sourceColumn);
    });
    if (compatible.length !== present.length) {
      manual.push(`MANUAL REVIEW: sequence ${sequence.name} is used by a column that is not an integer type. The sequence was not advanced.`);
      continue;
    }
    const targetSequence = targetSequences.get(sequence.name);
    if (targetSequence && sequenceOptionsDiffer(sequence, targetSequence)) {
      manual.push(`MANUAL REVIEW: sequence ${sequence.name} options differ. The sequence was not advanced.`);
      continue;
    }
    if (compatible.length) {
      const lockIncrement = targetSequence?.seqincrement ?? sequence.seqincrement;
      sequenceStarts.push(...sequenceStartSql(sequence.name, compatible, sequence, lockIncrement));
    }
  }

  const sql = [...sequences, ...creates, ...columnsToAdd, ...sequenceStarts, ...sequenceOwners, ...constraintsToAdd, ...indexesToAdd, ...foreignKeys];
  return { report, sql, manual };
}

function assertSafe(sql) {
  for (const statement of sql) {
    if (/\bDROP\b/i.test(statement) || /\bALTER\s+TYPE\b/i.test(statement) || /\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(statement)) {
      throw new Error(`Refusing unsafe statement: ${statement}`);
    }
  }
}

export function connectionStringForPg(connectionString) {
  const cleaned = getPostgresConnectionString(connectionString);
  const url = new URL(cleaned);
  // `ssl` is not stripped by the shared helper, and pg lets it replace the explicit TLS config.
  url.searchParams.delete("ssl");
  const hosts = url.searchParams.getAll("host");
  const ports = url.searchParams.getAll("port");
  const rawHost = (hosts.length ? hosts[hosts.length - 1] : url.hostname) || "";
  if (hosts.length > 1) {
    url.searchParams.delete("host");
    url.searchParams.set("host", rawHost);
  }
  if (ports.length > 1) {
    url.searchParams.delete("port");
    url.searchParams.set("port", ports[ports.length - 1]);
  }
  const hostForPg = url.searchParams.get("host") || rawHost;
  if (hostForPg.startsWith("[") && hostForPg.endsWith("]")) {
    // pg-connection-string 2.14.0 leaves IPv6 brackets in the host, and DNS lookup then fails.
    url.searchParams.set("host", hostForPg.slice(1, -1));
  }
  return url.toString();
}

export function connectHostForPg(connectionString) {
  return parseConnectionString(connectionStringForPg(connectionString)).host;
}

async function main() {
  if (!SOURCE_URL || !TARGET_URL) fail("SOURCE_DATABASE_URL and TARGET_DATABASE_URL are required.");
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
  if (String(process.env.DATABASE_SSL || "").trim().toLowerCase() === "false") {
    if (!isLoopbackHost(sourceIdentity.host) || !isLoopbackHost(targetIdentity.host)) {
      fail("Refusing: DATABASE_SSL=false cannot be used for a remote database. The check verifies the database certificate.");
    }
  }

  const ssl = getPostgresSslConfig();
  const source = new pg.Client({ connectionString: connectionStringForPg(SOURCE_URL), ssl });
  const target = new pg.Client({ connectionString: connectionStringForPg(TARGET_URL), ssl });
  await source.connect();
  await target.connect();
  try {
    await source.query("BEGIN READ ONLY");
    let sourceSchema;
    try {
      sourceSchema = await readSchema(source);
      await source.query("COMMIT");
    } catch (error) {
      await source.query("ROLLBACK");
      throw error;
    }
    await target.query("BEGIN READ ONLY");
    let targetSchema;
    try {
      targetSchema = await readSchema(target);
      await target.query("COMMIT");
    } catch (error) {
      await target.query("ROLLBACK");
      throw error;
    }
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
}

function launchedAsMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === pathToFileURL(process.argv[1]).href;
  }
}

if (launchedAsMain()) {
  await main();
}
