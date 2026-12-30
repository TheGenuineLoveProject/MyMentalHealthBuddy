#!/usr/bin/env node
// Source-review gate only. Never connects to a database or derives runtime exports.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
function requireCondition(condition, code) { if (!condition) throw new Error(code); }
function same(left, right) { return JSON.stringify(left) === JSON.stringify(right); }
function sorted(values) { return [...values].sort(); }
function sourcePath(root, file) {
  requireCondition(typeof file === 'string' && !path.isAbsolute(file) && !file.split('/').includes('..'), 'INVALID_INVENTORY_SOURCE_PATH');
  return path.join(root, file);
}
function filesUnder(root, directory) {
  const base = sourcePath(root, directory);
  if (!fs.existsSync(base)) return [];
  const out = [];
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`;
    requireCondition(!entry.isSymbolicLink(), `UNREVIEWED_SCHEMA_SYMLINK:${file}`);
    if (entry.isDirectory()) out.push(...filesUnder(root, file));
    else if (entry.isFile()) out.push(file);
  }
  return out;
}

// This parser only accepts the reviewed literal JSON projection inside the
// separately pinned JS wrapper. It does not evaluate/import the policy module.
export function parseReviewedPolicy(source) {
  const marker = 'export const ACCOUNT_EXPORT_POLICY = Object.freeze(';
  const anchor = source.indexOf(marker);
  requireCondition(anchor >= 0 && source.indexOf(marker, anchor + marker.length) === -1, 'POLICY_DECLARATION_INVALID');
  let start = anchor + marker.length;
  while (/\s/.test(source[start] || '') && start < source.length) start++;
  requireCondition(source[start] === '[', 'POLICY_MUST_BE_LITERAL_JSON_ARRAY');
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '[') depth++;
    else if (char === ']' && --depth === 0) { end = i + 1; break; }
  }
  requireCondition(end > start, 'POLICY_ARRAY_UNTERMINATED');
  const scope = source.indexOf('export const ACCOUNT_EXPORT_SCOPE', end);
  requireCondition(scope > end, 'POLICY_SCOPE_DECLARATION_MISSING');
  let entries;
  try { entries = JSON.parse(source.slice(start, end)); }
  catch { throw new Error('POLICY_MUST_BE_LITERAL_JSON_ARRAY'); }
  return { entries, envelopeSha256: digest(source.slice(0, start) + '<REVIEWED_JSON>' + source.slice(end, scope)) };
}

function drizzleTables(source) {
  const starts = [...source.matchAll(/export const (\w+) = pgTable\(\s*"([^"]+)"/g)];
  return starts.map((match, i) => {
    const chunk = source.slice(match.index, starts[i + 1]?.index ?? source.length);
    const fields = [...chunk.matchAll(/^[ \t]+(\w+):\s*(uuid|text|varchar|integer|boolean|timestamp|jsonb|date|bigint)\("([^"]+)"/gm)];
    return { name: match[2], fields: Object.fromEntries(fields.map(field => [field[3], field[2]])) };
  });
}
function sqlTables(source) {
  const starts = [...source.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/g)];
  return starts.map((match, i) => {
    const chunk = source.slice(match.index, starts[i + 1]?.index ?? source.length).split(/\n\);/)[0];
    const fields = [...chunk.matchAll(/^[ \t]*"?([a-z_][a-z0-9_]*)"?\s+(uuid|varchar(?:\(\d+\))?|text|jsonb|integer|boolean|timestamp(?:tz)?|timestamptz|numeric(?:\([^)]*\))?|date|bigint)(?:\[\])?/gm)];
    return { name: match[1], fields: Object.fromEntries(fields.map(field => [field[1], field[2]])) };
  });
}
function reconcile(actual, reviewed, prefix) {
  requireCondition(new Set(actual.map(t => t.name)).size === actual.length, `${prefix}_DUPLICATE_TABLE`);
  requireCondition(same(sorted(actual.map(t => t.name)), sorted(Object.keys(reviewed))), `${prefix}_TABLE_SET_DRIFT`);
  for (const table of actual) {
    const entry = reviewed[table.name];
    requireCondition(same(sorted(Object.keys(table.fields)), sorted(Object.keys(entry.fields))), `${prefix}_FIELD_SET_DRIFT:${table.name}`);
    for (const [field, type] of Object.entries(table.fields)) requireCondition(type === entry.fields[field], `${prefix}_FIELD_TYPE_DRIFT:${table.name}.${field}`);
    for (const owner of entry.owners) {
      if (['direct', 'account-root', 'join', 'email-associated-unverified', 'person-reference-not-owner', 'indirect-credential-session'].includes(owner.kind)) {
        requireCondition(table.fields[owner.column] === owner.type, `${prefix}_OWNER_DRIFT:${table.name}`);
      }
    }
  }
}

export function verifyAccountDataInventory(rootOrOptions = defaultRoot) {
  const root = typeof rootOrOptions === 'string' ? rootOrOptions : (rootOrOptions?.root || defaultRoot);
  const reviewFile = 'server/account/accountDataInventory.reviewed.json';
  const inventory = JSON.parse(fs.readFileSync(sourcePath(root, reviewFile), 'utf8'));
  requireCondition(inventory.version === 1 && inventory.reviewKind === 'source-pins-and-explicit-projections', 'UNSUPPORTED_INVENTORY');
  const source = new Map();
  for (const item of inventory.sources) {
    const bytes = fs.readFileSync(sourcePath(root, item.path));
    requireCondition(digest(bytes) === item.sha256, `SOURCE_REVIEW_REQUIRED:${item.path}`);
    source.set(item.path, bytes.toString('utf8'));
  }
  const schemaDeclarations = inventory.schemaDirectories.flatMap(dir => filesUnder(root, dir))
    .filter(file => /\.(mjs|js|ts)$/.test(file) && /\bpgTable\s*\(/.test(fs.readFileSync(sourcePath(root, file), 'utf8')));
  requireCondition(same(sorted(schemaDeclarations), sorted(inventory.drizzleSources)), 'SCHEMA_DECLARATION_FILE_SET_DRIFT');
  const migrationFiles = inventory.migrationDirectories.flatMap(dir => filesUnder(root, dir)).filter(file => file.endsWith('.sql'));
  requireCondition(same(sorted(migrationFiles), sorted(inventory.migrationSources)), 'MIGRATION_FILE_SET_DRIFT');
  const canonical = inventory.drizzleSources.flatMap(file => drizzleTables(source.get(file)));
  const additive = inventory.additiveSources.flatMap(file => sqlTables(source.get(file)));
  reconcile(canonical, inventory.canonicalTables, 'CANONICAL');
  reconcile(additive, inventory.additiveTables, 'ADDITIVE');
  const bootstrap = sqlTables(source.get(inventory.canonicalSqlSource));
  requireCondition(same(sorted(bootstrap.map(t => t.name)), sorted(canonical.map(t => t.name))), 'BOOTSTRAP_TABLE_SET_DRIFT');
  for (const table of bootstrap) requireCondition(same(sorted(Object.keys(table.fields)), sorted(Object.keys(inventory.canonicalTables[table.name].fields))), `BOOTSTRAP_FIELD_SET_DRIFT:${table.name}`);

  const policy = parseReviewedPolicy(fs.readFileSync(sourcePath(root, 'server/account/accountExportPolicy.mjs'), 'utf8'));
  requireCondition(policy.envelopeSha256 === inventory.policyEnvelopeSha256, 'POLICY_WRAPPER_REVIEW_REQUIRED');
  requireCondition(Array.isArray(policy.entries) && policy.entries.length === 14, 'POLICY_SECTION_COUNT_DRIFT');
  requireCondition(new Set(policy.entries.map(e => e.section)).size === 14, 'POLICY_DUPLICATE_SECTION');
  requireCondition(new Set(policy.entries.map(e => e.table)).size === 14, 'POLICY_DUPLICATE_TABLE');
  for (const entry of policy.entries) {
    requireCondition(same(sorted(Object.keys(entry)), ['fields', 'ownerColumn', 'section', 'table']), 'POLICY_ENTRY_SHAPE_DRIFT');
    const table = (inventory.canonicalTables[entry.table] || inventory.additiveTables[entry.table]);
    requireCondition(table && table.owners.some(owner => ['direct', 'account-root'].includes(owner.kind) && owner.column === entry.ownerColumn && owner.type === 'uuid'), `POLICY_OWNER_NOT_APPROVED:${entry.section}`);
    requireCondition(entry.fields && !Array.isArray(entry.fields) && Object.keys(entry.fields).length > 0, 'POLICY_FIELDS_INVALID');
    for (const [alias, field] of Object.entries(entry.fields)) {
      requireCondition(/^[A-Za-z][A-Za-z0-9]*$/.test(alias) && typeof field === 'string' && Object.hasOwn(table.fields, field), `POLICY_FIELD_NOT_DECLARED:${entry.section}`);
      requireCondition(!inventory.forbiddenFields.includes(field) && !/(?:password|token|secret|nonce)/i.test(field), `POLICY_FORBIDDEN_FIELD:${entry.section}`);
    }
  }
  requireCondition(same(policy.entries, inventory.approvedProjections), 'POLICY_PROJECTION_REVIEW_REQUIRED');
  return { status: 'ACCOUNT_DATA_INVENTORY_VERIFY_PASS', sourceFiles: inventory.sources.length,
    canonicalTables: canonical.length, additiveTables: additive.length, projections: policy.entries.length,
    evidence: 'source pins, source inventory, and static field projections only',
    behaviorTested: false, liveDatabaseQueried: false };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try { console.log(JSON.stringify(verifyAccountDataInventory())); }
  catch (error) {
    // Error codes and relative source paths only; never print source text or data.
    console.error(`ACCOUNT_DATA_INVENTORY_VERIFY_FAIL: ${error?.code === 'ENOENT' ? 'REQUIRED_SOURCE_MISSING' : error.message}`);
    process.exitCode = 1;
  }
}
