import { randomUUID } from 'node:crypto';
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export class DeletionRequestError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}
const identity = id => {
  if (!UUID.test(id || '')) throw new DeletionRequestError('ACCOUNT_ID_REQUIRED', 401);
  return id.toLowerCase();
};
const columns = 'id, status, created_at AS "createdAt", updated_at AS "updatedAt"';
export function createDeletionRequests(pool) {
  async function transaction(userId, operation) {
    const owner = identity(userId), client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '5s'");
      const account = await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [owner]);
      if (account.rowCount !== 1) throw new DeletionRequestError('ACCOUNT_ID_REQUIRED', 401);
      const result = await operation(client, owner);
      await client.query('COMMIT');
      return result;
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
    finally { client.release(); }
  }
  return {
    async submit(userId, requestKey) {
      if (!UUID.test(requestKey || '')) throw new DeletionRequestError('REQUEST_KEY_REQUIRED', 400);
      return transaction(userId, async (client, owner) => {
        const prior = await client.query(`SELECT ${columns} FROM account_deletion_requests WHERE user_id=$1 AND request_key=$2`, [owner, requestKey]);
        if (prior.rowCount) return prior.rows[0];
        const active = await client.query(`SELECT ${columns} FROM account_deletion_requests WHERE user_id=$1 AND status='received'`, [owner]);
        if (active.rowCount) return active.rows[0];
        const saved = await client.query(`INSERT INTO account_deletion_requests (id,user_id,request_key) VALUES ($1,$2,$3) RETURNING ${columns}`, [randomUUID(), owner, requestKey]);
        return saved.rows[0];
      });
    },
    async list(userId) {
      const owner = identity(userId);
      const result = await pool.query(`SELECT ${columns} FROM account_deletion_requests WHERE user_id=$1 ORDER BY created_at DESC, id LIMIT 100`, [owner]);
      return result.rows;
    },
    async cancel(userId, requestId) {
      if (!UUID.test(requestId || '')) throw new DeletionRequestError('REQUEST_NOT_FOUND', 404);
      return transaction(userId, async (client, owner) => {
        const result = await client.query(`UPDATE account_deletion_requests SET status='cancelled', updated_at=CASE WHEN status='cancelled' THEN updated_at ELSE clock_timestamp() END WHERE id=$1 AND user_id=$2 RETURNING ${columns}`, [requestId, owner]);
        if (!result.rowCount) throw new DeletionRequestError('REQUEST_NOT_FOUND', 404);
        return result.rows[0];
      });
    },
  };
}
