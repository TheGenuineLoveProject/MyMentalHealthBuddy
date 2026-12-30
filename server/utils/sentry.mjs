// server/utils/sentry.mjs
// Sentry initialization for server-side error tracking

import * as Sentry from "@sentry/node";
import { logger } from "./logger.mjs";

const SENTRY_DSN = process.env.SENTRY_DSN;
const isProduction = process.env.NODE_ENV === "production" || !!process.env.REPLIT_DEPLOYMENT;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN_RE = /\b(?:Bearer\s+)?(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]+|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9._-]+/gi;
const SENSITIVE_KEY = /email|journal|chat|message|body|content|text|token|authorization|cookie|password/i;
const CONTENT_FIELD = /^(message|value|content|text)$/i;
const USER_CONTENT_ROUTE = /\/api\/(chat|journal|journals|reflection|reflections|check-?ins?|mood|moods|states|tools|wellness-tools)|\/(chat|journal|checkin|check-in|mood|tools|phq9|gad7)(\/|$|\?)/i;
const GENERIC_FAILURE = "Request failed";

export function scrubText(value) {
  if (typeof value !== "string") return value;
  return value.replace(EMAIL_RE, "[redacted-email]").replace(TOKEN_RE, "[redacted-token]");
}

export function isUserContentRoute(url) {
  return USER_CONTENT_ROUTE.test(String(url || ""));
}

function scrubRecord(record) {
  if (!record || typeof record !== "object") return record;
  for (const key of Object.keys(record)) {
    if (SENSITIVE_KEY.test(key)) {
      delete record[key];
      continue;
    }
    if (typeof record[key] === "string") record[key] = scrubText(record[key]);
    else if (record[key] && typeof record[key] === "object") scrubRecord(record[key]);
  }
  return record;
}

function stripContentFields(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    for (const item of value) stripContentFields(item);
    return value;
  }
  for (const key of Object.keys(value)) {
    if (CONTENT_FIELD.test(key)) delete value[key];
    else if (value[key] && typeof value[key] === "object") stripContentFields(value[key]);
  }
  return value;
}

function eventRoute(event) {
  return event?.request?.url || event?.transaction || event?.tags?.route || "";
}

export function scrubSentryBreadcrumb(breadcrumb) {
  if (!breadcrumb || typeof breadcrumb !== "object") return breadcrumb;
  const category = String(breadcrumb.category || "");
  const route = breadcrumb.data?.url || breadcrumb.data?.to || breadcrumb.data?.from || "";
  const redactMessage = /^(console|http|ui)/i.test(category) || isUserContentRoute(route);
  if (typeof breadcrumb.message === "string") {
    breadcrumb.message = redactMessage ? "[redacted]" : scrubText(breadcrumb.message);
  }
  if (breadcrumb.data) {
    scrubRecord(breadcrumb.data);
    if (redactMessage || isUserContentRoute(route)) stripContentFields(breadcrumb.data);
  }
  return breadcrumb;
}

export function scrubSentryEvent(event) {
  if (!event || typeof event !== "object") return event;
  const userContent = isUserContentRoute(eventRoute(event));
  if (event.request?.headers) {
    delete event.request.headers.authorization;
    delete event.request.headers.cookie;
  }
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    if (typeof event.request.query_string === "string") event.request.query_string = "";
  }
  if (event.user) {
    delete event.user.email;
    delete event.user.username;
    delete event.user.ip_address;
  }
  if (typeof event.message === "string") event.message = userContent ? GENERIC_FAILURE : scrubText(event.message);
  if (event.extra) {
    scrubRecord(event.extra);
    if (userContent) stripContentFields(event.extra);
  }
  if (event.contexts && userContent) stripContentFields(event.contexts);
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => scrubSentryBreadcrumb({ ...crumb, data: crumb.data ? { ...crumb.data } : crumb.data }));
  }
  const values = event.exception?.values;
  if (Array.isArray(values)) {
    for (const item of values) {
      if (typeof item?.value === "string") item.value = userContent ? GENERIC_FAILURE : scrubText(item.value);
    }
  }
  return event;
}

export function initSentry(_app) {
  if (!SENTRY_DSN) {
    logger.info("Sentry DSN not configured, error tracking disabled");
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: isProduction ? "production" : "development",
    release: process.env.npm_package_version || "1.0.0",
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
    beforeBreadcrumb(breadcrumb) {
      return scrubSentryBreadcrumb(breadcrumb);
    },
  });

  logger.info("Sentry initialized", { environment: isProduction ? "production" : "development" });
}

export function sentryRequestHandler() {
  if (!SENTRY_DSN) {
    return (req, res, next) => next();
  }
  return Sentry.Handlers?.requestHandler?.() || ((req, res, next) => next());
}

export function sentryErrorHandler() {
  if (!SENTRY_DSN) {
    return (err, req, res, next) => next(err);
  }
  return Sentry.Handlers?.errorHandler?.() || ((err, req, res, next) => next(err));
}

export function captureException(error, context = {}) {
  if (!SENTRY_DSN) {
    logger.error("Sentry would capture exception", { error: error.message });
    return;
  }
  
  Sentry.withScope((scope) => {
    if (context.user) {
      scope.setUser({ id: context.user.id, email: context.user.email });
    }
    if (context.requestId) {
      scope.setTag("requestId", context.requestId);
    }
    if (context.extra) {
      scope.setExtras(context.extra);
    }
    Sentry.captureException(error);
  });
}

export function addBreadcrumb(message, category = "default", data = {}) {
  if (!SENTRY_DSN) return;
  
  Sentry.addBreadcrumb({
    message,
    category,
    data,
    level: "info",
  });
}

export { Sentry };

export default {
  initSentry,
  sentryRequestHandler,
  sentryErrorHandler,
  captureException,
  addBreadcrumb,
  Sentry,
};
