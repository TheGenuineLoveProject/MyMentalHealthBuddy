import { failWithCode } from "../utils/response.mjs";
import { logger } from "../utils/logger.mjs";
import { safeAiRouteError } from "../utils/logRedaction.mjs";
import { alertUncaught } from "../observability/safetyAlerts.mjs";
import { trace, SpanStatusCode } from "../observability/otelApi.mjs";

export function notFoundHandler(_req, res) {
  return failWithCode(res, 404, "Not found", "NOT_FOUND");
}

export function errorHandler(err, req, res, _next) {
  const safeError = safeAiRouteError(err, err?.code || "UNHANDLED_ERROR");
  logger.error("Unhandled error", {
    ...safeError,
    requestId: req.requestId,
  });

  // Stamp the active HTTP span as failed so traces visualize the error.
  try {
    const span = trace.getActiveSpan();
    if (span) {
      span.recordException({ name: err?.name || "Error", message: "unhandled" });
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: "unhandled",
      });
    }
  } catch {}

  // Fire-and-forget PagerDuty alert. Deduped by class in alerter.
  void alertUncaught({
    kind: "http-500",
    error: { name: safeError.error, code: safeError.code },
  });

  if (res.headersSent) return;
  return failWithCode(res, 500, "Internal server error", "UNHANDLED_ERROR");
}
