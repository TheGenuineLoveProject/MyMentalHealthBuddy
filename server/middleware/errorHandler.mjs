import { failWithCode } from "../utils/response.mjs";
import { logger } from "../utils/logger.mjs";
import { redactString } from "../utils/logRedaction.mjs";
import { alertUncaught } from "../observability/safetyAlerts.mjs";
import { trace, SpanStatusCode } from "../observability/otelApi.mjs";

function safeErrorMessage(err) {
  return redactString(String(err?.message || "unhandled")).slice(0, 180);
}

export function notFoundHandler(_req, res) {
  return failWithCode(res, 404, "Not found", "NOT_FOUND");
}

export function errorHandler(err, req, res, _next) {
  const safeMessage = safeErrorMessage(err);
  logger.error("Unhandled error", {
    error: safeMessage,
    requestId: req.requestId,
  });

  // Stamp the active HTTP span as failed so traces visualize the error.
  try {
    const span = trace.getActiveSpan();
    if (span) {
      span.recordException({ name: err?.name || "Error", message: safeMessage });
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: safeMessage,
      });
    }
  } catch {}

  // Fire-and-forget PagerDuty alert. Deduped by class in alerter.
  void alertUncaught({ kind: "http-500", error: err });

  if (res.headersSent) return;
  return failWithCode(res, 500, "Internal server error", "UNHANDLED_ERROR");
}
