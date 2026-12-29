import { ACCOUNT_EXPORT_POLICY, ACCOUNT_EXPORT_SCOPE } from './accountExportPolicy.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTIFIER = /^[a-zA-Z][a-zA-Z0-9_]*$/;
const DEFAULT_LIMITS = Object.freeze({ rows: 10000, bytes: 16 * 1024 * 1024 });

export class AccountExportError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = 'AccountExportError';
    this.code = code;
    this.status = status;
  }
}

function unavailable() {
  return new AccountExportError('ACCOUNT_EXPORT_UNAVAILABLE', 503,
    'Your data export could not be completed. Please try again.');
}
function tooLarge() {
  return new AccountExportError('ACCOUNT_EXPORT_TOO_LARGE', 413,
    'Your data exceeds the download limit. Please contact support for help exporting it.');
}
function identifier(value) {
  if (!IDENTIFIER.test(value)) throw new Error('Invalid fixed export identifier');
  return `"${value}"`;
}

// Identifiers come only from the reviewed source policy; owner and limit are bound values.
const QUERIES = ACCOUNT_EXPORT_POLICY.map(entry => ({
  ...entry,
  text: `SELECT ${Object.entries(entry.fields).map(([key, column]) =>
    `${identifier(column)} AS ${identifier(key)}`).join(', ')} FROM public.${identifier(entry.table)} WHERE ${identifier(entry.ownerColumn)} = $1 ORDER BY "id" LIMIT $2`,
}));

// Injectable dependencies support isolated tests; route code supplies the existing pool
// and strict conversation reader. No request value controls queries, fields or limits.
export async function buildAccountExport({ pool, userId, readConversationContext,
  limits = DEFAULT_LIMITS, now = () => new Date() }) {
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    throw new AccountExportError('ACCOUNT_EXPORT_IDENTITY_REQUIRED', 401,
      'Please sign in before exporting your data.');
  }
  if (!Number.isSafeInteger(limits.rows) || limits.rows < 1 ||
      !Number.isSafeInteger(limits.bytes) || limits.bytes < 1) throw unavailable();
  const owner = userId.toLowerCase();
  const data = { exportDate: now().toISOString() };
  let client;
  let inTransaction = false;
  let rowCount = 0;
  let bytes = 0;
  try {
    client = await pool.connect();
    // A failed acknowledgement can still leave a transaction open on the server.
    inTransaction = true;
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout = '15s'");
    for (const entry of QUERIES) {
      const remaining = limits.rows - rowCount;
      // Measure the same projected, bounded snapshot before transferring large text
      // rows into Node. This is an application download budget, not a PostgreSQL
      // resource quota; statement_timeout still bounds server-side query duration.
      const size = await client.query(`SELECT count(*)::text AS "rowCount", COALESCE(sum(octet_length(row_to_json(export_row)::text)), 0)::text AS "byteCount" FROM (${entry.text}) AS export_row`, [owner, remaining + 1]);
      const count = Number(size.rows[0]?.rowCount);
      const projectedBytes = Number(size.rows[0]?.byteCount);
      if (!Number.isSafeInteger(count) || count < 0 ||
          !Number.isSafeInteger(projectedBytes) || projectedBytes < 0) throw unavailable();
      if (count > remaining || bytes + projectedBytes + count * Object.keys(entry.fields).length * 16 > limits.bytes) throw tooLarge();
      const result = await client.query(entry.text, [owner, remaining + 1]);
      if (result.rows.length !== count) throw unavailable();
      const rows = result.rows.map(row => {
        const rowOwner = entry.section === 'user' ? row.id : row.userId;
        if (typeof rowOwner !== 'string' || rowOwner.toLowerCase() !== owner) throw unavailable();
        // Defense in depth: do not serialize driver/plugin-added fields.
        const projected = {};
        for (const field of Object.keys(entry.fields)) {
          if (!Object.hasOwn(row, field) || row[field] === undefined) throw unavailable();
          projected[field] = row[field];
        }
        return projected;
      });
      if (entry.section === 'user') {
        if (rows.length === 0) throw new AccountExportError('ACCOUNT_EXPORT_ACCOUNT_MISSING', 404,
          'This account is no longer available.');
        if (rows.length !== 1) throw unavailable();
        data.user = rows[0];
      } else data[entry.section] = rows;
      rowCount += rows.length;
      bytes += Buffer.byteLength(JSON.stringify(rows), 'utf8');
      if (bytes > limits.bytes) throw tooLarge();
    }
    await client.query('COMMIT');
    inTransaction = false;
  } catch (error) {
    if (inTransaction) {
      try { await client.query('ROLLBACK'); } catch { /* release destroys unusable connection below */ }
    }
    if (error instanceof AccountExportError) throw error;
    throw unavailable();
  } finally {
    // Do not retain a client with an aborted/uncertain transaction in the pool.
    if (client) client.release(inTransaction);
  }
  try {
    data.conversationContext = await readConversationContext(owner);
    data.exportScope = { ...ACCOUNT_EXPORT_SCOPE,
      includedDatabaseSections: ACCOUNT_EXPORT_POLICY.map(entry => entry.section) };
    if (Buffer.byteLength(JSON.stringify(data), 'utf8') > limits.bytes) throw tooLarge();
    return data;
  } catch (error) {
    if (error instanceof AccountExportError) throw error;
    throw unavailable();
  }
}
