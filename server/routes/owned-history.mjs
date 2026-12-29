// Full-content management for preexisting account-owned records. No migration.
import { Router } from "express";
import { createHash } from "node:crypto";
import { pool } from "../db/connection.mjs";
import { requireHistoryOwner as requireAuth } from "../middleware/historyAuth.mjs";
const router = Router();
const kinds = {
  gratitude: ["gratitude_entries", ["prompt", "response"]],
  daily: ["reflections", ["text"], "daily"],
  "grief-letter": ["reflections", ["text", "tags"], "grief-letter"],
  "weekly-reflection": ["reflections", ["text", "tags"], "weekly-reflection"],
  "meaning-map": ["reflections", ["text", "tags", "state_snapshot"], "meaning-map"],
  "challenge-progress": ["reflections", ["text"], "challenge-progress"],
  boundaries: ["boundary_scripts", ["situation", "boundary_type", "script", "soft_version", "practice_notes"]],
};
const version = row => createHash("sha256").update(JSON.stringify(Object.keys(row).sort().map(k => [k, row[k]]))).digest("hex");
const decorate = row => ({ ...row, version: version(row) });
router.use(requireAuth, (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.use("/:kind", (req, res, next) => {
  if (!Object.hasOwn(kinds, req.params.kind)) return res.status(404).json({ ok: false });
  req.historySpec = kinds[req.params.kind]; next();
});
router.get("/:kind", async (req, res) => {
  try {
    const [table, , mode] = req.historySpec;
    const offset = Number(req.query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ ok: false });
    const params = [req.dbUserId, offset];
    if (mode) params.push(mode);
    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE user_id=$1 ${mode ? "AND mode=$3" : ""}
      ORDER BY created_at DESC,id LIMIT 100 OFFSET $2`, params);
    res.json({ ok: true, items: rows.map(decorate), nextOffset: rows.length === 100 ? offset + 100 : null });
  } catch { res.status(503).json({ ok: false, message: "History could not be loaded." }); }
});
router.all("/:kind/:id", async (req, res) => {
  const [table, fields, mode] = req.historySpec;
  if (!["GET", "PATCH", "DELETE"].includes(req.method)) return res.sendStatus(405);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.params.id)) return res.status(400).json({ ok: false });
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const params = [req.dbUserId, req.params.id];
    if (mode) params.push(mode);
    const where = `user_id=$1 AND id=$2 ${mode ? "AND mode=$3" : ""}`;
    const { rows } = await client.query(`SELECT * FROM ${table} WHERE ${where} FOR UPDATE`, params);
    if (!rows.length) { await client.query("ROLLBACK"); return res.status(404).json({ ok: false }); }
    const item = decorate(rows[0]);
    if (req.method === "GET") { await client.query("COMMIT"); return res.json({ ok: true, item }); }
    if (req.body?.expectedVersion !== item.version) {
      await client.query("ROLLBACK"); return res.status(409).json({ ok: false, code: "REVISION_CONFLICT", item });
    }
    if (req.method === "DELETE") {
      await client.query(`DELETE FROM ${table} WHERE ${where}`, params);
      await client.query("COMMIT"); return res.json({ ok: true, id: item.id });
    }
    const changes = req.body?.changes;
    if (!changes || Array.isArray(changes) || !Object.keys(changes).length ||
        Object.entries(changes).some(([key, value]) => !fields.includes(key) || typeof value !== "string" || value.length > 100000)) {
      await client.query("ROLLBACK"); return res.status(400).json({ ok: false, message: "Invalid content fields." });
    }
    const sets = Object.keys(changes).map((key, i) => `${key}=$${params.length + i + 1}`);
    const updated = await client.query(`UPDATE ${table} SET ${sets.join(",")} WHERE ${where} RETURNING *`, [...params, ...Object.values(changes)]);
    await client.query("COMMIT");
    res.json({ ok: true, item: decorate(updated.rows[0]) });
  } catch {
    await client?.query("ROLLBACK").catch(() => {});
    res.status(503).json({ ok: false, message: "The operation was not confirmed. Reopen before retrying." });
  } finally { client?.release(); }
});
export default router;
