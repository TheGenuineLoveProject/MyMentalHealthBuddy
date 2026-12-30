import { Router } from "express";
import { createHash } from "node:crypto";
import { pool } from "../db/connection.mjs";
import { requireHistoryOwner as requireAuth } from "../middleware/historyAuth.mjs";
import { withCrisisFlag } from "../safety/crisisSave.mjs";

const router = Router();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validKind = value => typeof value === "string" && /^[a-zA-Z0-9_:./-]{1,200}$/.test(value);
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
function failure(res, error) {
  // Never return/log payload, SQL, or connection details.
  return res.status(503).json({
    ok: false, code: "PRIVATE_HISTORY_UNAVAILABLE",
    message: "Account history is unavailable. Your save is not confirmed; retry without changing its operation ID.",
  });
}
router.use(requireAuth, (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!uuid.test(req.dbUserId || "")) return res.status(401).json({ ok: false });
  next();
});
router.get("/", async (req, res) => {
  try {
    const offset = Number(req.query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ ok: false });
    const { rows } = await pool.query(
      `SELECT * FROM private_history_items WHERE user_id=$1
       ORDER BY tool_kind LIMIT 100 OFFSET $2`, [req.dbUserId, offset]);
    res.json({ ok: true, items: rows, nextOffset: rows.length === 100 ? offset + 100 : null });
  } catch (error) { failure(res, error); }
});
router.get("/:kind", async (req, res) => {
  if (!validKind(req.params.kind)) return res.status(400).json({ ok: false });
  try {
    const { rows } = await pool.query(
      "SELECT * FROM private_history_items WHERE user_id=$1 AND tool_kind=$2",
      [req.dbUserId, req.params.kind]);
    res.json({ ok: true, item: rows[0] || null });
  } catch (error) { failure(res, error); }
});

async function mutate(req, res) {
  // Rollback mode preserves reads and rows; it never falls back to device data.
  if (req.app.get("privateHistoryReadOnly") === true) {
    return res.status(503).json({ ok: false, code: "PRIVATE_HISTORY_READ_ONLY", message: "Account history is read-only during maintenance. No save was made." });
  }
  const { operationId, expectedRevision, payload } = req.body || {};
  const kind = req.params.kind;
  const deleting = req.method === "DELETE";
  if (!validKind(kind) || !uuid.test(operationId || "") ||
      !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 ||
      (!deleting && payload === undefined) ||
      Object.keys(req.body || {}).some(key => !["operationId", "expectedRevision", "payload"].includes(key))) {
    return res.status(400).json({ ok: false, message: "Invalid history operation" });
  }
  const encoded = canonical({ kind, deleting, expectedRevision, payload: deleting ? null : payload });
  if (Buffer.byteLength(encoded) > 512000) return res.status(413).json({ ok: false, message: "This history document is too large. Nothing was truncated." });
  const fingerprint = createHash("sha256").update(encoded).digest("hex");
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    // Serializes both concurrent retries and edits to the same owner/slot.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`private-operation:${req.dbUserId}:${operationId}`]);
    const prior = await client.query(
      "SELECT request_fingerprint,result FROM private_history_operations WHERE user_id=$1 AND operation_id=$2",
      [req.dbUserId, operationId]);
    if (prior.rows.length) {
      await client.query("ROLLBACK");
      return prior.rows[0].request_fingerprint === fingerprint
        ? res.json(prior.rows[0].result)
        : res.status(409).json({ ok: false, code: "OPERATION_CONFLICT", message: "That operation ID already belongs to different content." });
    }
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`private-item:${req.dbUserId}:${kind}`]);
    const current = await client.query(
      "SELECT * FROM private_history_items WHERE user_id=$1 AND tool_kind=$2 FOR UPDATE",
      [req.dbUserId, kind]);
    const item = current.rows[0];
    if ((item?.revision || 0) !== expectedRevision) {
      await client.query("ROLLBACK");
      return res.status(409).json({ ok: false, code: "REVISION_CONFLICT", message: "This record changed in another tab. Review the latest version before saving.", item: item || null });
    }
    let result;
    if (item) {
      result = await client.query(
        `UPDATE private_history_items SET payload=$3, revision=revision+1,
         updated_at=now(), deleted_at=CASE WHEN $4 THEN now() ELSE NULL END
         WHERE user_id=$1 AND tool_kind=$2 RETURNING *`,
        [req.dbUserId, kind, JSON.stringify(deleting ? null : payload), deleting]);
    } else {
      result = await client.query(
        `INSERT INTO private_history_items(user_id,tool_kind,payload,deleted_at)
         VALUES($1,$2,$3,CASE WHEN $4 THEN now() ELSE NULL END) RETURNING *`,
        [req.dbUserId, kind, JSON.stringify(deleting ? null : payload), deleting]);
    }
    const receipt = { ok: true, operationId, item: result.rows[0] };
    await client.query(
      `INSERT INTO private_history_operations(user_id,operation_id,request_fingerprint,target_id,operation_kind,result)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [req.dbUserId, operationId, fingerprint, receipt.item.id, deleting ? "delete" : "save", JSON.stringify(receipt)]);
    await client.query("COMMIT");
    res.json(deleting ? receipt : withCrisisFlag(receipt, payload));
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    failure(res, error);
  } finally { client?.release(); }
}
router.put("/:kind", mutate);
router.delete("/:kind", mutate);
export default router;
