// client/src/lib/sentry.js
// Sentry initialization for client-side error tracking

import * as Sentry from "@sentry/react";

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
const isProduction = import.meta.env.PROD;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN_RE = /\b(?:Bearer\s+)?(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]+|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9._-]+/gi;
const SENSITIVE_KEY = /email|journal|chat|message|body|content|text|token|authorization|cookie|password/i;

function scrubText(value) {
  if (typeof value !== "string") return value;
  return value.replace(EMAIL_RE, "[redacted-email]").replace(TOKEN_RE, "[redacted-token]");
}

function scrubRecord(record) {
  if (!record || typeof record !== "object") return record;
  for (const key of Object.keys(record)) {
    if (SENSITIVE_KEY.test(key)) {
      delete record[key];
      continue;
    }
    if (typeof record[key] === "string") record[key] = scrubText(record[key]);
  }
  return record;
}

export function scrubSentryBreadcrumb(breadcrumb) {
  if (!breadcrumb || typeof breadcrumb !== "object") return breadcrumb;
  if (typeof breadcrumb.message === "string") breadcrumb.message = scrubText(breadcrumb.message);
  if (breadcrumb.data) scrubRecord(breadcrumb.data);
  return breadcrumb;
}

export function scrubSentryEvent(event) {
  if (!event || typeof event !== "object") return event;
  if (event.request?.headers) {
    delete event.request.headers.authorization;
    delete event.request.headers.cookie;
  }
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
  }
  if (event.user) {
    delete event.user.email;
    delete event.user.username;
    delete event.user.ip_address;
  }
  if (typeof event.message === "string") event.message = scrubText(event.message);
  if (event.extra) scrubRecord(event.extra);
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => scrubSentryBreadcrumb({ ...crumb, data: crumb.data ? { ...crumb.data } : crumb.data }));
  }
  const values = event.exception?.values;
  if (Array.isArray(values)) {
    for (const item of values) {
      if (typeof item?.value === "string") item.value = scrubText(item.value);
    }
  }
  return event;
}

export function initSentry() {
  if (!SENTRY_DSN) {
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: isProduction ? "production" : "development",
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
    beforeBreadcrumb(breadcrumb) {
      return scrubSentryBreadcrumb(breadcrumb);
    },
  });

}

export function captureException(error, context = {}) {
  if (!SENTRY_DSN) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context.user) {
      scope.setUser({ id: context.user.id, email: context.user.email });
    }
    if (context.extra) {
      scope.setExtras(context.extra);
    }
    Sentry.captureException(error);
  });
}

export function setUser(user) {
  if (!SENTRY_DSN) return;
  
  if (user) {
    Sentry.setUser({ id: user.id, email: user.email });
  } else {
    Sentry.setUser(null);
  }
}

export function addBreadcrumb(message, category = "ui", data = {}) {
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
  captureException,
  setUser,
  addBreadcrumb,
  Sentry,
};
