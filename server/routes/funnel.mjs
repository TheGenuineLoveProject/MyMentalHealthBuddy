import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../db/client.mjs";
import { analyticsEnabled, analyticsRequestAllowed, parseFunnelEvent, FUNNEL_EVENTS } from "../funnelEvents.mjs";
import { administratorNamespaceGuard } from "../middleware/adminAccess.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";
import { logger } from "../utils/logger.mjs";



const router = Router();

router.get("/config", (_req, res) => {
  res.json({ enabled: analyticsEnabled() });
});

router.post("/event", async (req, res) => {
  if (!analyticsRequestAllowed(req)) return res.status(204).end();
  const parsed = parseFunnelEvent(req.body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });
  try {
    await db.execute(sql`
      INSERT INTO analytics_events (event_name, event_category, path, privacy_level)
      VALUES (${parsed.event}, ${"funnel"}, ${parsed.path}, ${"minimal"})
    `);
    return res.json({ ok: true });
  } catch (err) {
    logger.error("Funnel event error", safeAiRouteError(err, "FUNNEL_EVENT_FAILED"));
    return res.status(500).json({ error: "Failed to record event" });
  }
});

router.get("/admin", administratorNamespaceGuard, async (_req, res) => {
  try {
    const counts = {};
    for (const event of FUNNEL_EVENTS) counts[event] = 0;
    const rows = await db.execute(sql`
      SELECT event_name, COUNT(*)::int AS total
      FROM analytics_events
      WHERE event_category = 'funnel'
      GROUP BY event_name
    `);
    for (const row of rows.rows || []) {
      if (FUNNEL_EVENTS.has(row.event_name)) counts[row.event_name] = row.total;
    }
    return res.json({ enabled: analyticsEnabled(), counts });
  } catch (err) {
    logger.error("Funnel summary error", safeAiRouteError(err, "FUNNEL_SUMMARY_FAILED"));
    return res.status(500).json({ error: "Failed to load funnel counts" });
  }
});

export default router;
