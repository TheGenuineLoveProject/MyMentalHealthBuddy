import { Router } from "express";
import { getSummary } from "../utils/metrics.mjs";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";


const router = Router();

router.get("/summary", (_req, res) => {
  try {
    const summary = getSummary();
    res.json({ ok: true, data: summary });
  } catch (err) {
    logger.warn("Metrics summary unavailable", { ...safeAiRouteError(err, "METRICSSUMMARY_FAILED_1") });
    res.json({ ok: true, data: { counters: {}, error: "metrics_unavailable" } });
  }
});


// Health check endpoint for admin daily tools monitoring
router.get("/", (req, res) => {
  res.json({ ok: true, module: "metricsSummary", status: "operational", timestamp: new Date().toISOString() });
});

export default router;
