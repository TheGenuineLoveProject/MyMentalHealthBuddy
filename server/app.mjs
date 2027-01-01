import adminPublishingRoutes from "./routes/admin-publishing.mjs";
import { administratorNamespaceGuard, extendedAdministratorGuard } from "./middleware/adminAccess.mjs";
import { ordinaryRefreshOnly } from "./middleware/ordinaryRefresh.mjs";
import socialEnterpriseRoutes from "./routes/social-enterprise.mjs";
import adminSecurityRoutes from "./routes/admin-security.mjs";
import auditLogRoutes from "./routes/audit-logs.mjs";
import authRoutes from "./routes/auth.mjs";
import { setupAuth } from "./replit_integrations/auth/index.mjs";
import billingRoutes from "./routes/billing.mjs";
import { injectCrawlerMeta } from "./seo/crawlerMeta.mjs";
import { injectBlogCrisisHtml } from "../shared/blogNextStep.mjs";
import { injectContactSafetyHtml } from "../shared/safetyNote.mjs";
import { resolveSupportEmail } from "../shared/supportEmail.mjs";
import { canonicalRedirect, rewritePublicHost } from "./canonicalHost.mjs";
import { crisisFirst } from "./middleware/crisisFirst.mjs";
import { crisisRefusedSave } from "./middleware/crisisRefusedSave.mjs";
import { publicOrigin } from "../shared/publicOrigin.mjs";
import { publicAuthorName } from "./blog/publicAuthor.mjs";
import webhookRoutes from "./routes/webhook.mjs";
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT ERROR:', err);
  // Fire-and-forget PagerDuty alert. Dynamic import avoids circular boot
  // ordering and keeps the handler safe even if the alerter fails to load.
  import('./observability/safetyAlerts.mjs')
    .then(({ alertUncaught }) => alertUncaught({ kind: 'uncaughtException', error: err }))
    .catch(() => { });
  // Observability O3: after alert dispatch, force exit so the Replit supervisor
  // can restart cleanly rather than leaving Node in a corrupted state. Timer is
  // .unref()'d so it never holds the loop open on its own.
  setTimeout(() => {
    process.exit(1);
  }, 1000).unref();
});

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED PROMISE:', err);
  import('./observability/safetyAlerts.mjs')
    .then(({ alertUncaught }) => alertUncaught({ kind: 'unhandledRejection', error: err }))
    .catch(() => { });
  // Observability O3: after alert dispatch, force exit so the Replit supervisor
  // can restart cleanly rather than leaving Node in a corrupted state. Timer is
  // .unref()'d so it never holds the loop open on its own.
  setTimeout(() => {
    process.exit(1);
  }, 1000).unref();
});
import express from "express";
import compression from "compression";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { advertiseHeadCompression, shouldCompressHttpResponse } from "./middleware/httpCompression.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ✅ ROUTES (FIXES aiRoutes error)
import aiRoutes from "./routes/ai.mjs";
import aiHealingRoutes from "./routes/ai.healing.mjs";
import aiBusinessRoutes from "./routes/ai.business.mjs";
import healthRoutes from "./routes/health.mjs";
import streaksRoutes from "./routes/streaks.mjs";
import telemetryRoutes from "./routes/telemetry.mjs";
import buddyRoutes from "./routes/buddy.mjs";
import userRoutes from "./routes/user.mjs";

// ✅ OPTIONAL AUTH (FIXES authMiddleware error)
import { optionalAuth, requireAuth, requireAdmin } from "./middleware/auth.mjs";
import { apiRateLimit } from "./middleware/rateLimit.mjs";
import { processDueDeletionRequests } from "./account/processDeletionRequests.mjs";
import adminRoutes from "./routes/admin.mjs";
import adminBillingRoutes from "./routes/adminBilling.mjs";
import platformEvolutionRoutes from "./routes/platform-evolution.mjs";
import pathwaysRoutes from "./routes/pathways.mjs";
import integrationHealthRoutes from "./routes/integrationHealth.mjs";
import sessionBoundaryRoutes from "./routes/session-boundary.mjs";
import { csrfProtection, issueCsrfToken } from "./security/csrf.mjs";
import db from "./db/client.mjs";
import { ensureSchema } from "./db/ensureSchema.mjs";
import { createStartupReadiness } from "./startupReadiness.mjs";
import { blogPosts as blogPostsTable, users as usersTable } from "../shared/schema.mjs";
import { eq, and, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { verifySessionToken } from "./services/sessionBoundary.mjs";

// Expose to session-boundary helpers without touching working modules.
globalThis.issueCsrfToken = issueCsrfToken;
if (db) globalThis.db = db;

// ----------------------------
// APP INIT
// ----------------------------
const app = express();

// MMHB_SENSITIVE_PATH_GUARD_V1_BEGIN
// Reject hidden-file probes before any router, static handler or SPA fallback.
// Root .well-known remains available for public verification documents.
app.use(function mmhbSensitivePathGuard(req, res, next) {
  const reject = (status) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(status).type("text/plain").send(
      status === 404 ? "Not found" : "Bad request"
    );
  };
  let pathname = (req.originalUrl || req.url || "/").split("?")[0];
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    return reject(400);
  }
  // Inspect repeated encodings without rewriting the URL used by other routes.
  for (let depth = 0; depth <= 4; depth += 1) {
    const segments = pathname.split(/[\\/]+/).filter(Boolean);
    if (segments.some((segment, index) =>
      segment.startsWith(".") && !(index === 0 && segment === ".well-known")
    )) return reject(404);
    const decoded = pathname.replace(/%(25|2e|2f|5c)/gi,
      (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    if (decoded === pathname) return next();
    pathname = decoded;
  }
  return reject(400);
});
// MMHB_SENSITIVE_PATH_GUARD_V1_END

const startupReadiness = createStartupReadiness({schemaBootstrap: ensureSchema});
app.use(startupReadiness.middleware);

// PHASE116Z43_INTERNAL_INTELLIGENCE_SERVER_REGISTRATION
registerInternalIntelligenceServer(app);

// PHASE113JG_V3B_PRE_ROUTE_ADMIN_DIAGNOSTIC_EXACT_PATH_BLOCK: exact-path block for internal admin diagnostic APIs.
// This must run before any later admin route definitions.

app.use("/api/crisis", crisisRouter);
app.use("/api/disclaimer", disclaimerRouter);

app.use((req, res, next) => {
  const blockedAdminDiagnosticPaths = new Set([
    "/api/admin/health",
    "/api/admin/diagnostics"
  ]);

  if (!blockedAdminDiagnosticPaths.has(req.path)) {
    return next();
  }

  const configuredToken =
    process.env.ADMIN_API_TOKEN ||
    process.env.ADMIN_SECRET ||
    process.env.ADMIN_TOKEN ||
    "";

  const providedToken =
    req.get("x-admin-token") ||
    req.get("x-internal-admin-token") ||
    "";

  if (configuredToken && providedToken && providedToken === configuredToken) {
    return next();
  }

  return res.status(404).json({
    ok: false,
    error: "not_found"
  });
});



// PHASE113JG_V2_ADMIN_DIAGNOSTIC_API_GUARD: block unauthenticated public access to admin diagnostic APIs.
// These endpoints are operational/internal only and must not return 200 publicly.
const phase113jgV2AdminDiagnosticGuard = (req, res, next) => {
  const configuredToken =
    process.env.ADMIN_API_TOKEN ||
    process.env.ADMIN_SECRET ||
    process.env.ADMIN_TOKEN ||
    "";

  const providedToken =
    req.get("x-admin-token") ||
    req.get("x-internal-admin-token") ||
    "";

  if (configuredToken && providedToken && providedToken === configuredToken) {
    return next();
  }

  return res.status(404).json({
    ok: false,
    error: "not_found"
  });
};

app.use("/api/admin/health", phase113jgV2AdminDiagnosticGuard);
app.use("/api/admin/diagnostics", phase113jgV2AdminDiagnosticGuard);



// Phase 113EK: universal earliest runtime health alias responder.
// This must remain before canonical guards, routers, and static handlers.
// It normalizes runtime health aliases used by Replit, deployment probes, and internal audits.
app.use((req, res, next) => {
  const rawUrl = String(req.originalUrl || req.url || req.path || "").split("?")[0].replace(/\/+$/, "") || "/";
  const path = String(req.path || "").split("?")[0].replace(/\/+$/, "") || "/";

  const runtimeHealthAliases = new Set([
    "/health",
    "/api/health",
    "/healthz",
    "/api/healthz",
    "/live",
    "/api/live",
    "/ready",
    "/api/ready"
  ]);

  const isRuntimeHealthAlias =
    runtimeHealthAliases.has(rawUrl) ||
    runtimeHealthAliases.has(path);

  const isRuntimeHealthMethod =
    req.method === "GET" ||
    req.method === "HEAD";

  if (!isRuntimeHealthAlias || !isRuntimeHealthMethod) {
    return next();
  }

  res.set("Cache-Control", "no-store");

  if (req.method === "HEAD") {
    return res.status(200).end();
  }

  return res.status(200).json({
    ok: true,
    status: rawUrl.includes("ready") || path.includes("ready") ? "ready" : "healthy",
    service: "tglp-mmmb-runtime",
    endpoint: rawUrl,
    normalizedPath: path,
    timestamp: new Date().toISOString()
  });
});


// Phase 113EI: earliest runtime health responder before routers, canonical guards, and static handlers.
app.use((req, res, next) => {
  const isRuntimeHealthPath = req.path === "/health" || req.path === "/api/health";
  const isRuntimeHealthMethod = req.method === "GET" || req.method === "HEAD";

  if (!isRuntimeHealthPath || !isRuntimeHealthMethod) {
    return next();
  }

  res.set("Cache-Control", "no-store");

  if (req.method === "HEAD") {
    return res.status(200).end();
  }

  return res.status(200).json({
    ok: true,
    status: "healthy",
    service: "tglp-mmmb-runtime",
    endpoint: req.path,
    timestamp: new Date().toISOString()
  });
});


// Phase 113ED: public /health must return 200 for Replit/runtime health checks.
// Keep this before canonical /health guard routes, API mounts, and static catch-alls.
app.head("/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).end();
});

app.get("/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({
    ok: true,
    status: "healthy",
    service: "tglp-mmmb-runtime",
    endpoint: "/health",
    canonicalApi: "/api/health",
    timestamp: new Date().toISOString()
  });
});


// Phase 113EG: /api/health must return 200 for API/runtime health checks.
// Keep this before /api/health router mounts and canonical health guards.
app.head("/api/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).end();
});

app.get("/api/health", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({
    ok: true,
    status: "healthy",
    service: "tglp-mmmb-runtime",
    endpoint: "/api/health",
    publicHealth: "/health",
    timestamp: new Date().toISOString()
  });
});


// Trust the immediate proxy (Replit autoscale / load balancer) so that
// req.ip and X-Forwarded-For are honoured by express-rate-limit. Without
// this, rate limiters can either silently misfire (counting all traffic
// against the proxy IP) or trigger ValidationError in production logs.
// Value `1` means trust ONE proxy hop — narrowest correct setting for
// Replit autoscale; do NOT set to `true` (would trust spoofed headers).
app.set("trust proxy", 1);

// ===== FAST-PATH HEALTH CHECK =====
// Mounted BEFORE any heavy middleware (CORS, helmet, body parser, session,
// rate-limit, DB) so the deployment platform's port-open / liveness probe
// receives a 200 within microseconds even if the rest of the boot chain is
// still warming up. Belt-and-suspenders for cold-start health-check timeouts
// on Autoscale; no-op overhead on Reserved VM. Do NOT add logic here — it
// must stay synchronous and dependency-free to keep its purpose intact.
app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).type("text/plain").send("ok");
});
app.head("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).end();
});

// ===== MIDDLEWARE =====
// Only explicit, serialized HTTP(S) origins receive credentialed CORS access.
// Same-origin clients do not need CORS headers. This does not replace CSRF checks.
const browserCors = cors({
  origin: (origin, cb) => {
    const allowed = (process.env.CORS_ORIGIN || "")
      .split(",").map(s => s.trim()).filter(Boolean);
    let validOrigin = false;
    if (typeof origin === "string") {
      try {
        const parsed = new URL(origin);
        validOrigin = (parsed.protocol === "https:" || parsed.protocol === "http:")
          && parsed.origin === origin;
      } catch {}
    }
    return cb(null, validOrigin && allowed.includes(origin));
  },
  credentials: true,
});
app.use((req, res, next) => {
  // Include denied and no-Origin responses in cache variant selection too.
  res.vary("Origin");
  return browserCors(req, res, next);
});
// ===== STRIPE WEBHOOK — MUST mount BEFORE express.json so the router's
// route-level express.raw() can read the raw byte stream for HMAC
// signature verification. Server-to-server only; no cookies/CSRF needed.
app.use("/api/webhooks", webhookRoutes);
app.use((req, res, next) => {
  const location = canonicalRedirect(req);
  if (!location) return next();
  res.set("Cache-Control", "no-store");
  return res.redirect(301, location);
});
app.use(express.json({
  limit: "512kb",
  // v2.0 Prompt 3.4 — capture raw bytes for HMAC-signed webhooks
  // (HealthKit). Other handlers continue using req.body unchanged.
  verify: (req, _res, buf) => { if (buf?.length) req.rawBody = buf; },
}));
app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ ok: false, error: "Malformed JSON" });
  }
  return next(err);
});

// ===== SECURITY LAYER =====
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import cookieParser from "cookie-parser";
import gamificationRoutes from "./routes/gamification.mjs";
import analyticsEventsRoutes from "./routes/analytics-events.mjs";
import funnelRoutes from "./routes/funnel.mjs";
import blogRoutes from "./routes/blog.mjs";
import reflectionRoutes from "./routes/reflection.mjs";
import communityRoutes from "./routes/community.mjs";
import progressRoutes from "./routes/progress.mjs";
import biometricsRoutes from "./routes/biometrics.mjs";
import protocolsRoutes from "./routes/protocols.mjs";
import statesRoutes from "./routes/states.mjs";
import badgesRoutes from "./routes/badges.mjs";
import invitesRoutes from "./routes/invites.mjs";
import leadsRoutes from "./routes/leads.mjs";
import contactRoutes, { listContactMessages } from "./routes/contact.mjs";
import mirrorRoutes from "./routes/mirror.mjs";
import onboardingRoutes from "./routes/onboarding.mjs";
import contentRoutes from "./routes/content.mjs";
import moodRoutes from "./routes/mood.mjs";
import wellnessToolsRoutes from "./routes/wellness-tools.mjs";
import privateHistoryRoutes from "./routes/private-history.mjs";
import ownedHistoryRoutes from "./routes/owned-history.mjs";
import journalRoutes from "./routes/journal.mjs";
import accountRoutes from "./routes/account.mjs";
import healthConsentRoutes from "./routes/healthConsent.mjs";
import educationalAckRoutes from "./routes/educationalAck.mjs";
import { gateToolWrites } from "./educationalAck.mjs";
import gratitudeRoutes from "./routes/gratitude.mjs";
import discernmentRoutes from "./routes/discernment.mjs";
import favoritesRoutes from "./routes/favorites.mjs";
import narrativeDraftsRoutes from "./routes/narrative-drafts.mjs";
import canvaOauthRoutes from "./routes/canva-oauth.mjs";
import productsRoutes from "./routes/products.mjs";
import perplexityRoutes from "./routes/perplexity.mjs";
import insightsRoutes from "./routes/insights.mjs";
import emailRoutes from "./routes/email.mjs";
import peacescapeRoutes from "./routes/peacescape.mjs";
import metricsRoutes from "./routes/metrics.mjs";
import feedbackRoutes from "./routes/feedback.mjs";
import feedRoutes from "./routes/feed.mjs";
import wisdomRoutes from "./routes/wisdom.mjs";
import socialPostingRoutes from "./routes/social-posting.mjs";
import newsletterRoutes from "./routes/newsletter.mjs";
import meaningRoutes from "./routes/meaning.mjs";
import healingModalitiesRoutes from "./routes/healing-modalities.mjs";
import wisdomTraditionsRoutes from "./routes/wisdom-traditions.mjs";
import wisdomSynthesisRoutes from "./routes/wisdom-synthesis.mjs";
import valuesRoutes from "./routes/values.mjs";
import wisdomEngineRoutes from "./routes/wisdom-engine.mjs";
import healingIntelligenceRoutes from "./routes/healing-intelligence.mjs";
import cognitiveMasteryRoutes from "./routes/cognitive-mastery.mjs";
import objectStorageRoutes from "./routes/object-storage.mjs";
import userSettingsRoutes from "./routes/user-settings.mjs";
import dashboardRoutes from "./routes/dashboard.mjs";
import socialRoutes from "./routes/social.mjs";
import systemRoutes from "./routes/system.mjs";
import { isClientPath } from "./utils/spaPaths.mjs";
import kernelRoutes from "./routes/kernel.mjs";
import growthJourneyRoutes from "./routes/growth-journey.mjs";
import journalsRoutes from "./routes/journals.mjs";
import { existsSync } from "node:fs";
import { registerInternalIntelligenceServer } from "./internal-intelligence-server.mjs";
import crisisRouter from "./routes/crisis.mjs";
import disclaimerRouter from "./routes/disclaimer.mjs";

// PHASE115E3_EXISTSSYNC_IMPORT_FIX

const IS_DEV = process.env.NODE_ENV !== "production";
app.use((_req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString("base64");
  next();
});
console.log(`[boot] mode=${IS_DEV ? "development" : "production"} (NODE_ENV=${process.env.NODE_ENV || "<unset>"})`);
app.use(helmet({
  // The Replit workspace preview (and canvas webview) embed this app in an
  // iframe from a replit.com origin. helmet's defaults (X-Frame-Options:
  // SAMEORIGIN + CSP frame-ancestors 'self') make the browser show
  // "refused to connect" in that preview. Frame embedding is governed by the
  // frame-ancestors directives below (which modern browsers prefer over XFO);
  // the legacy X-Frame-Options header can't express an allow-list, so it is
  // disabled rather than emitting a conflicting SAMEORIGIN.
  frameguard: { action: "sameorigin" },
  contentSecurityPolicy: IS_DEV
    ? {
      useDefaults: true,
      directives: {
        "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cloud.umami.is"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "connect-src": ["'self'", "ws:", "wss:", "http:", "https:"],
        "img-src": ["'self'", "data:", "blob:", "https:"],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net"],
        // Dev preview is proxied through changing Replit origins — allow framing.
        "frame-ancestors": ["*"],
      },
    }
    : {
      useDefaults: true,
      directives: {
        // 'unsafe-inline' required for the inline theme-bootstrap IIFE in client/index.html
        // (prevents FOUC / dark-mode flicker on a mental-wellness surface). External JS
        // is still locked to 'self' + Stripe.
        // cloud.umami.is: optional, consent-gated Umami analytics (client/src/lib/umami.js).
        "script-src": ["'self'", (_req, res) => `'nonce-${res.locals.cspNonce}'`, "https://js.stripe.com", "https://cloud.umami.is"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "connect-src": ["'self'", "https://api.stripe.com", "https://api.openai.com", "https://r.stripe.com", "https://cloud.umami.is", "https://gateway.umami.is", "https://api-gateway.umami.dev"],
        "img-src": ["'self'", "data:", "blob:", "https:"],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net"],
        "frame-src": ["'self'", "https://js.stripe.com", "https://hooks.stripe.com", "https://m.stripe.network"],
        // Prod stays locked down except the Replit workspace webview.
        "frame-ancestors": ["'self'"],
      },
    },
}));
app.use(cookieParser());
app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.get("/.well-known/security.txt", (_req, res) => {
  res.type("text/plain").send("Contact: mailto:positivetalkspace@gmail.com\nPreferred-Languages: en\n");
});

// Canonical authentication/session owner.
// Must run after cookie parsing and before routes
// that depend on req.session, req.user, or Passport.
await setupAuth(app); // ✅ MUST COME BEFORE CSRF

// ===== OBSERVABILITY: requestId + OTel baggage =====
// requestId stamps req.requestId (uuid) on every request. observabilityContext
// then mirrors that into the active OpenTelemetry span as baggage so child
// spans (custom orchestrator/awareness/protocol/crisis spans) inherit the
// same correlation context. Both are no-op safe when OTel is disabled.
{
  const { requestId, requestLogger } = await import("./middleware/requestId.mjs");
  const { observabilityContext } = await import("./middleware/observabilityContext.mjs");
  app.use(requestId);
  app.use(observabilityContext);
  app.use(requestLogger);
}

// Compress HTML, CSS, JS, JSON, and SVG after request IDs and security headers.
// Skip SSE, webhook raw-body routes, and explicit x-no-compression requests.
app.use(advertiseHeadCompression);
app.use(compression({
  threshold: 1024,
  filter: shouldCompressHttpResponse,
}));

// ===== SESSION BOUNDARY FIRST (NO CSRF) =====
app.use('/api/session-boundary', sessionBoundaryRoutes);
app.use("/api/health/metrics", (req, res, next) => {
  const token = process.env.METRICS_TOKEN;
  if (token && req.get("x-metrics-token") === token) return next();
  if (!req.headers.authorization && !req.cookies?.refresh_token) return res.status(404).json({ error: "Not found" });
  return requireAuth(req, res, () => {
    if (req.user?.role !== "admin") return res.status(404).json({ error: "Not found" });
    return next();
  });
});
app.use("/api/health", healthRoutes);

// Crisis detection runs before CSRF and rate limits so a crisis message
// still receives 988 / 741741 / 911 / /crisis when those checks would fail.
app.use(crisisFirst);
// Detect crisis text before acknowledgement and consent gates so a refused
// save can still return the resource block.
app.use(crisisRefusedSave);

// ===== THEN APPLY CSRF GLOBALLY =====
app.use(csrfProtection);

// ===== AI RATE LIMIT (single source of truth) =====
// Signed-out visitors get a lower ceiling to limit anonymous abuse and cost.
// Signed-in users keep a higher, still bounded, per-minute allowance.
const AI_GUEST_RATE_LIMIT_PER_MIN = Number(process.env.AI_GUEST_RATE_LIMIT_PER_MIN || 8);
const AI_AUTH_RATE_LIMIT_PER_MIN = Number(process.env.AI_AUTH_RATE_LIMIT_PER_MIN || 30);

function aiRateLimitKey(req) {
  if (req.dbUserId) return `user:${req.dbUserId}`;
  if (req.user?.id) return `user:${req.user.id}`;
  if (req.session?.userId) return `user:${req.session.userId}`;
  return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
}

function isSignedInAiRequest(req) {
  return Boolean(req.dbUserId || req.user?.id || req.session?.userId || req.session?.user?.id);
}

// Defer chat burst denials until after the orchestrator's safety checks so
// crisis messages still receive 988 / 741741 / 911 resources.
function deferChatBurstLimit(req, res, next, options) {
  if (req.method === "POST" && /^\/chat\/?$/i.test(req.path)) {
    res.locals.chatBurstLimited = true;
    return next();
  }
  return res.status(options.statusCode).send(options.message);
}

const aiGuestLimiter = rateLimit({
  handler: deferChatBurstLimit,
  windowMs: 60 * 1000,
  max: AI_GUEST_RATE_LIMIT_PER_MIN,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: aiRateLimitKey,
  skip: (req) => isSignedInAiRequest(req),
});

const aiAuthLimiter = rateLimit({
  handler: deferChatBurstLimit,
  windowMs: 60 * 1000,
  max: AI_AUTH_RATE_LIMIT_PER_MIN,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: aiRateLimitKey,
  skip: (req) => !isSignedInAiRequest(req),
});

app.use("/api/ai", optionalAuth, aiGuestLimiter, aiAuthLimiter);

// ===== ADMIN RATE LIMITS =====
// Two limiters, intentionally split:
//
//   adminLoginLimiter — STRICT, IP-keyed, applied ONLY to /api/admin/verify-token
//     (the one PUBLIC admin entrypoint where credentials are submitted).
//     Keeps brute-force surface tight: 10 attempts / minute / IP.
//
//   adminLimiter      — RELAXED, identity-keyed, applied to the AUTHENTICATED
//     admin dashboard mounts (which fan out to 8–12 panel queries on first
//     paint and would otherwise trip 429s during a normal load). Identity
//     keying (user.id → user.email) means two admins behind the same NAT
//     do not share a single bucket. The auth middleware runs BEFORE this
//     limiter on every protected mount, so req.user is reliably populated.
const adminLoginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({
      ok: false,
      error: "Too many admin login attempts. Please wait a moment and try again.",
    }),
});

const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    if (req.user?.id) return `admin:id:${req.user.id}`;
    if (req.user?.email) return `admin:email:${req.user.email}`;
    try {
      return `admin:ip:${ipKeyGenerator(req.ip)}`;
    } catch {
      return `admin:ip:${req.ip || "unknown"}`;
    }
  },
  handler: (_req, res) =>
    res.status(429).json({
      ok: false,
      error: "Admin rate limit reached. Try again in a moment.",
    }),
});

// ===== ROUTE MOUNTS (P1-B3.1 restoration cycle) =====
// Mounts 7 verified-safe route modules that were imported at file top
// but never registered with app.use. Each module has been audited for
// internal auth gating, CSRF compatibility (CSRF middleware is already
// global above), and mount-path uniqueness against the existing
// /api/session-boundary and /api/health mounts.
//
// DEFERRED (not mounted in this cycle, pending separate audit):
//   - adminSecurityRoutes  (mounted P2.1.1 with external requireAuth+requireAdmin wrap)
//   - aiBusinessRoutes     (mounted P2.2.1 — internally gated BUSINESS-domain sibling of aiHealingRoutes)
//   - buddyRoutes          (mounted P2.3.1 at /api prefix; canonical POST /api/buddy; anonymous-by-design BHCE flow)
//   - streaksRoutes        (mounted P2.4.2 at /api/streaks with optionalAuth wrap; PLATFORM-domain engagement counter; GET /me anon-safe, POST /checkin internal 401)
//
// Limiter scoping for admin:
//   adminLoginLimiter → ONLY /api/admin/verify-token (strict brute-force)
//   adminLimiter      → all other authenticated admin surfaces
app.use("/api/admin/verify-token", adminLoginLimiter);
app.use("/api/admin", administratorNamespaceGuard);
app.use(extendedAdministratorGuard);
app.use("/api/admin", adminLimiter);
app.get("/api/admin/contact-messages", listContactMessages);
app.post("/api/admin/deletion-requests/process", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { pool } = await import("./db/client.mjs");
    const results = await processDueDeletionRequests(pool);
    res.json({ ok: true, processed: results.length, results });
  } catch (error) {
    res.status(500).json({ ok: false, error: "Deletion processing failed" });
  }
});

app.use("/api/auth/refresh", ordinaryRefreshOnly);
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path.startsWith("/health/") || req.path.startsWith("/webhooks")) return next();
  return apiRateLimit(req, res, next);
});
app.use("/api/auth", authRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/ai/healing", aiHealingRoutes);
app.use("/api/ai/business", aiBusinessRoutes);
app.use("/api/integrations", requireAuth, requireAdmin, integrationHealthRoutes);
app.use("/api/admin/billing", adminBillingRoutes);
app.use("/api/admin/publishing", adminPublishingRoutes);
app.use("/api/admin/social/enterprise", requireAuth, requireAdmin, socialEnterpriseRoutes);
app.use("/api/admin/security", requireAuth, requireAdmin, adminSecurityRoutes);
app.use("/api/admin/platform-evolution", requireAuth, requireAdmin, platformEvolutionRoutes);
app.use("/api/admin/audit-logs", requireAuth, requireAdmin, auditLogRoutes);
app.use("/api/pathways", pathwaysRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/telemetry", telemetryRoutes);

// Buddy anonymous healing flow limiter
const buddyGuestLimiter = rateLimit({
  windowMs: 60_000,
  max: AI_GUEST_RATE_LIMIT_PER_MIN,
  keyGenerator: aiRateLimitKey,
  skip: (req) => isSignedInAiRequest(req),
});
const buddyAuthLimiter = rateLimit({
  windowMs: 60_000,
  max: AI_AUTH_RATE_LIMIT_PER_MIN,
  keyGenerator: aiRateLimitKey,
  skip: (req) => !isSignedInAiRequest(req),
});

app.use("/api/buddy", optionalAuth, buddyGuestLimiter, buddyAuthLimiter);
app.use("/api", buddyRoutes);

// Streaks engagement counter — optionalAuth populates req.user for the
// router's hand-rolled identity read; POST /checkin self-gates with 401.
const streaksLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
});

app.use("/api/streaks", streaksLimiter, optionalAuth, gateToolWrites, streaksRoutes);
app.use("/api/billing", billingRoutes);
app.use("/api/user", userRoutes);
// Serve built React app in prod; in dev, attach Vite middleware for HMR/transform.

/* =========================================================
   FINAL VERIFIED SPA FALLBACK
========================================================= */

// Resolve from this module's own location (NOT process.cwd()). The deployment
// VM does not guarantee the process working directory is the repo root, so a
// cwd-relative path can point at a non-existent dir and make every SPA route
// 404 even though the built assets exist. __dirname is cwd-independent.
// PHASE115D6_DEPLOY_PACKAGED_CLIENT_DIST_PREFERENCE
const PACKAGED_CLIENT_DIST = path.join(__dirname, "client", "dist");
const SOURCE_CLIENT_DIST = path.join(__dirname, "..", "client", "dist");
const CLIENT_DIST = existsSync(PACKAGED_CLIENT_DIST) ? PACKAGED_CLIENT_DIST : SOURCE_CLIENT_DIST;

console.log("[SPA] CLIENT_DIST =", CLIENT_DIST);

// ===== OBSERVABILITY O5: BARE HEALTH-PATH GUARD =====
// Prevents the SPA fallback below from returning 200 + index.html for the
// bare /health, /ready, /live, /metrics paths. Canonical endpoints are
// /healthz and /api/health/* — these guards return 404 + JSON pointing to
// the correct canonical path. Additive only; does not affect SPA routing
// for any other path, does not touch express.static, does not touch the
// canonical health endpoints.
// /health and /live remain 404 canonical-guards (point clients at /api/health/*).
// /ready and /metrics are exposed as bare 200 aliases per Phase 9A spec, while
// the canonical /api/health/ready and /api/health/metrics continue to serve
// their richer payloads unchanged.
const BARE_HEALTH_CANONICALS = {
  "/health": "/api/health",
  "/live": "/api/health/live",
};
for (const [barePath, canonical] of Object.entries(BARE_HEALTH_CANONICALS)) {
  app.get(barePath, (_req, res) => {
    res.status(404).json({ error: "Not Found", canonical });
  });
}



// PHASE152_BARE_HEALTH_ALIAS

  app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'MyMentalHealthBuddy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});


app.get("/api/ready", (_req, res) => {
  res.status(200).json({
    status: "ready",
    environment: process.env.NODE_ENV || "development",
    version: process.env.npm_package_version || "1.0.0",
    timestamp: new Date().toISOString()
  });
});


app.get("/ready", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({ status: "ready", timestamp: new Date().toISOString() });
});

app.get("/readyz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({ status: "ready", timestamp: new Date().toISOString() });
});

app.get("/metrics", (req, res, next) => {
  const token = process.env.METRICS_TOKEN;
  if (token && req.get("x-metrics-token") === token) return next();
  if (!req.headers.authorization && !req.cookies?.refresh_token) return res.status(404).json({ error: "Not found" });
  return requireAuth(req, res, () => {
    if (req.user?.role !== "admin") return res.status(404).json({ error: "Not found" });
    return next();
  });
}, (_req, res) => {
  const mem = process.memoryUsage();
  res.set("Cache-Control", "no-store");
  res.status(200).json({
    uptime: Math.floor(process.uptime()),
    memory: {
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
      rssMB: Math.round(mem.rss / 1024 / 1024),
    },
    node_version: process.version,
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});
// Phase 87C: mounted previously orphaned API route modules.
app.use("/api/gamification", gamificationRoutes);
app.use("/api/analytics", analyticsEventsRoutes);
app.use("/api/funnel", funnelRoutes);
app.use("/api/blog", blogRoutes);
// Mount route modules the frontend already calls but that were never wired
// (verified live 404s: route file exists + exports a router, but no app.use).
app.use("/api/reflection", gateToolWrites, reflectionRoutes);
app.use("/api/community", gateToolWrites, communityRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/biometrics", biometricsRoutes);
app.use("/api/protocols", gateToolWrites, protocolsRoutes);
app.use("/api/states", gateToolWrites, statesRoutes);
app.use("/api/badges", badgesRoutes);
app.use("/api/invites", invitesRoutes);
app.use("/api/leads", leadsRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/mirror", mirrorRoutes);
app.use("/api/onboarding", onboardingRoutes);
app.use("/api/content", contentRoutes);
// Batch 2: additional frontend-called routers (verified import-safe + auth-audited).
app.use("/api/mood", gateToolWrites, moodRoutes);
app.use("/api/moods", gateToolWrites, moodRoutes);
app.use("/api/wellness-tools", gateToolWrites, wellnessToolsRoutes);
app.use("/api/private-history", gateToolWrites, privateHistoryRoutes);
app.use("/api/owned-history", gateToolWrites, ownedHistoryRoutes);
app.use("/api/journal", gateToolWrites, journalRoutes);
app.use("/api/account", accountRoutes);
app.use("/api/health-consent", healthConsentRoutes);
app.use("/api/educational-ack", educationalAckRoutes);
app.use("/api/gratitude", gateToolWrites, gratitudeRoutes);
app.use("/api/discernment", gateToolWrites, discernmentRoutes);
app.use("/api/favorites", favoritesRoutes);
app.use("/api/narrative-drafts", narrativeDraftsRoutes);
app.use("/api/canva-oauth", canvaOauthRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/perplexity", perplexityRoutes);
app.use("/api/insights", insightsRoutes);
app.use("/api/email", emailRoutes);
app.use("/api/peacescape", peacescapeRoutes);
app.use("/api/metrics", (req, res, next) => {
  const token = process.env.METRICS_TOKEN;
  if (token && req.get("x-metrics-token") === token) return next();
  if (!req.headers.authorization && !req.cookies?.refresh_token) return res.status(404).json({ error: "Not found" });
  return requireAuth(req, res, () => {
    if (req.user?.role !== "admin") return res.status(404).json({ error: "Not found" });
    return next();
  });
}, metricsRoutes);

app.use("/api/feedback", feedbackRoutes);
app.use("/api/feed", feedRoutes);
app.use("/api/wisdom", wisdomRoutes);
app.use("/api/social-posting", socialPostingRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/meaning", meaningRoutes);
app.use("/api/healing-modalities", healingModalitiesRoutes);
app.use("/api/wisdom-traditions", wisdomTraditionsRoutes);
app.use("/api/wisdom-synthesis", wisdomSynthesisRoutes);
app.use("/api/values", valuesRoutes);
app.use("/api/wisdom-engine", wisdomEngineRoutes);
app.use("/api/healing-intelligence", healingIntelligenceRoutes);
app.use("/api/cognitive-mastery", cognitiveMasteryRoutes);
// Batch 3: previously file-less prefixes — object storage (existing module), plus new user-settings/dashboard/social backends.
app.use("/api/uploads", objectStorageRoutes);
app.use("/api/user-settings", userSettingsRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/social", socialRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/kernel", kernelRoutes);
app.use("/api/growth", optionalAuth, growthJourneyRoutes);
app.use("/api/journals", gateToolWrites, journalsRoutes);
app.use("/api", (_req, res) => res.status(404).json({ ok: false, error: "Not found" }));


// Vite content-hashed assets are immutable: their filename changes on every
// build, so a cached copy can never be stale. The HTML shell and the service
// worker are the opposite — they are stable-URL entry points that gate every
// deploy's freshness, so they must NEVER be cached or returning users get a
// stale app. Mirror the service worker's own hashed-asset test exactly.
const HASHED_ASSET_RE = /^\/assets\/.+-[A-Za-z0-9_-]{8,}\.[^/]+$/;
const HTML_SW_NO_STORE = "no-store, no-cache, must-revalidate";

// Legacy worker retirement: clients that registered the pre-rename kebab-case
// "/service-worker.js" (which called skipWaiting() on install — uncontrolled
// auto-reload) are migrated onto the canonical consent-based worker by serving
// serviceWorker.js bytes at that URL. no-store so the update is never blocked by
// a cached copy. Must sit BEFORE express.static so it wins over the stale kebab
// file still present in the build. Non-destructive: the old file is left on disk.
app.get("/service-worker.js", (req, res) => {
  res.setHeader("Cache-Control", HTML_SW_NO_STORE);
  res.sendFile(path.join(CLIENT_DIST, "serviceWorker.js"), { cacheControl: false }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

app.get("/sitemap.xml", async (_req, res, next) => {
  const file = path.join(CLIENT_DIST, "sitemap.xml");
  if (!fs.existsSync(file)) return next();
  let xml = fs.readFileSync(file, "utf8");
  if (db) {
    try {
      const { appendPublishedBlogUrls } = await import("./blog/sitemapPosts.mjs");
      const posts = await db
        .select({
          slug: blogPostsTable.slug,
          status: blogPostsTable.status,
          visibility: blogPostsTable.visibility,
          publishedAt: blogPostsTable.publishedAt,
          updatedAt: blogPostsTable.updatedAt,
        })
        .from(blogPostsTable)
        .where(and(eq(blogPostsTable.status, "published"), eq(blogPostsTable.visibility, "public")));
      xml = appendPublishedBlogUrls(xml, posts);
    } catch (err) {
      console.error("[sitemap] published blog urls unavailable", err?.message || err);
    }
  }
  res.type("application/xml").send(rewritePublicHost(xml));
});
const serveClientDist = express.static(CLIENT_DIST, {
  index: false,
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    const rel = "/" + path.relative(CLIENT_DIST, filePath).split(path.sep).join("/");
    if (rel === "/index.html" || rel === "/serviceWorker.js") {
      // Entry points that gate freshness — never cache them.
      res.setHeader("Cache-Control", HTML_SW_NO_STORE);
      return;
    }
    if (HASHED_ASSET_RE.test(rel)) {
      // Content-addressed + immutable → cache hard for speed.
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return;
    }
    // Stable-URL public files (avatars, fonts, logos): always revalidate so a
    // redeploy is reflected immediately; the SW is network-first for these too.
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  }
});
app.use((req, res, next) => {
  // The homepage shell must pass through the SPA handler so the CSP nonce is
  // written onto the inline theme script. Static index.html has no nonce.
  if (req.method === "GET" && (req.path === "/" || req.path === "/index.html")) return next();
  return serveClientDist(req, res, next);
});

// ===== SERVER-SIDE META INJECTION =====
// Injects route-specific title, description, canonical, and Open Graph/Twitter
// tags into the initial HTML response so social crawlers and AI crawlers receive
// the correct metadata without waiting for JavaScript execution.

const SITE_ORIGIN = publicOrigin();
const BRAND_FULL = "MyMentalHealthBuddy";
const BRAND_OG_IMAGE = `${SITE_ORIGIN}/brand/og-image.png`;

const ROUTE_META = {
  "/disclaimer": {
    title: "Disclaimer and AI limitations | MyMentalHealthBuddy",
    description: "Learn what MyMentalHealthBuddy's AI wellness companion can and cannot do, when to seek professional care, and where to get urgent help in the US.",
    canonical: `${SITE_ORIGIN}/disclaimer`,
  },
  "/about": {
    title: `About | ${BRAND_FULL}`,
    description: "The mission of MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC — fostering self-love, healing, and emotional growth.",
    canonical: `${SITE_ORIGIN}/about`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/features": {
    title: `Features | ${BRAND_FULL}`,
    description: "Explore MyMentalHealthBuddy features — AI-assisted guidance, mood tracking, journaling, and gentle daily practices.",
    canonical: `${SITE_ORIGIN}/features`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/pricing": {
    title: `Pricing | ${BRAND_FULL}`,
    description: "Simple, compassionate pricing for mental wellness support. Start free, upgrade when you're ready.",
    canonical: `${SITE_ORIGIN}/pricing`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/healing": {
    title: `Healing | ${BRAND_FULL}`,
    description: "Trauma-informed healing tools — gentle reflection prompts, recovery practices, and compassionate guidance.",
    canonical: `${SITE_ORIGIN}/healing`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/trust": {
    title: `Trust Center | ${BRAND_FULL}`,
    description: "How we protect your privacy, handle your data, and keep MyMentalHealthBuddy safe and transparent.",
    canonical: `${SITE_ORIGIN}/trust`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/ai-transparency": {
    title: `AI Transparency | ${BRAND_FULL}`,
    description: "How our AI works, its limitations, and how we keep you safe. Full transparency about MyMentalHealthBuddy's AI.",
    canonical: `${SITE_ORIGIN}/ai-transparency`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/faq": {
    title: `FAQ | ${BRAND_FULL}`,
    description: "Frequently asked questions about MyMentalHealthBuddy — mental wellness, trauma healing, wellness tools, and getting started.",
    canonical: `${SITE_ORIGIN}/faq`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/blog": {
    title: `Blog | ${BRAND_FULL}`,
    description: "Educational reflections, wellness articles, and healing insights from MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC.",
    canonical: `${SITE_ORIGIN}/blog`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/mental-wellness": {
    title: `Mental Wellness | ${BRAND_FULL}`,
    description: "Supportive mental wellness practices — non-clinical, trauma-informed, and gently paced.",
    canonical: `${SITE_ORIGIN}/mental-wellness`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/self-love": {
    title: `Self-Love | ${BRAND_FULL}`,
    description: "Gentle self-love practices — compassion, acceptance, and tender self-care for emotional wellbeing.",
    canonical: `${SITE_ORIGIN}/self-love`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/wellbeing": {
    title: `Wellbeing | ${BRAND_FULL}`,
    description: "Holistic wellbeing resources — emotional regulation, relational health, and self-care practices.",
    canonical: `${SITE_ORIGIN}/wellbeing`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/depression": {
    title: `Depression Support | ${BRAND_FULL}`,
    description: "Gentle, trauma-informed support for low moods — recovery resources, reflection, and compassionate guidance. Educational, never clinical.",
    canonical: `${SITE_ORIGIN}/depression`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/anxiety": {
    title: `Anxiety Support | ${BRAND_FULL}`,
    description: "Supportive anxiety resources — guided breathing, grounding, and calming practices. Trauma-informed, never clinical.",
    canonical: `${SITE_ORIGIN}/anxiety`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/mindfulness": {
    title: `Mindfulness | ${BRAND_FULL}`,
    description: "Accessible mindfulness practices — grounding, present-moment awareness, and gentle meditation for emotional regulation.",
    canonical: `${SITE_ORIGIN}/mindfulness`,
    ogImage: BRAND_OG_IMAGE,
  },
  "/growth": {
    title: `Growth | ${BRAND_FULL}`,
    description: "Gentle, trauma-informed practices for personal growth, mindset shifts, and emotional expansion.",
    canonical: `${SITE_ORIGIN}/growth`,
    ogImage: BRAND_OG_IMAGE,
  },
};

function escAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Serialize JSON for safe inline <script> embedding.
// Escapes `<`, `>`, and `&` so user-supplied values cannot break out of
// the script tag (stored-XSS mitigation). JSON.stringify alone is not
// sufficient because `</script>` in a string value terminates the tag.
function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

function injectMeta(html, { title, description, canonical, ogType = "website", ogImage, articleJsonLd }) {
  const t = escAttr(title);
  const d = escAttr(description);
  const c = escAttr(canonical);
  const img = escAttr(ogImage || BRAND_OG_IMAGE);

  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${d}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${t}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${d}$2`)
    .replace(/(<meta\s+property="og:type"\s+content=")[^"]*(")/i, `$1${ogType}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${c}$2`)
    .replace(/(<meta\s+property="og:image"\s+content=")[^"]*(")/i, `$1${img}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${t}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${d}$2`)
    .replace(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/i, `$1${img}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${c}$2`);

  if (articleJsonLd) {
    const tag = `<script type="application/ld+json">${safeJsonLd(articleJsonLd)}</script>`;
    out = out.replace("</head>", `${tag}\n</head>`);
  }

  return out;
}

let _indexHtmlCache = null;
let _indexHtmlMtimeMs = null;

function getIndexHtml() {
  const f = path.join(CLIENT_DIST, "index.html");

  try {
    const mtimeMs = fs.statSync(f).mtimeMs;

    if (!_indexHtmlCache || _indexHtmlMtimeMs !== mtimeMs) {
      _indexHtmlCache = fs.readFileSync(f, "utf-8");
      _indexHtmlMtimeMs = mtimeMs;
    }

    return _indexHtmlCache;
  } catch {
    return null;
  }
}

function withCspNonce(html, nonce) {
  if (!html || !nonce) return html;
  return html.replace(/<script(?![^>]*nonce=)/g, `<script nonce="${nonce}"`);
}

const BLOG_SLUG_RE = /^\/blog\/([^/]+)$/;

async function eliteMemberFromRequest(req) {
  let userId = null;
  const auth = req.headers?.authorization || "";
  if (auth.startsWith("Bearer ")) {
    const decoded = await verifySessionToken(auth.slice("Bearer ".length).trim());
    userId = decoded.id;
  } else if (req.cookies?.refresh_token && db) {
    const tokenHash = crypto.createHash("sha256").update(req.cookies.refresh_token).digest("hex");
    const session = await db.execute(sql`
      SELECT f.user_id
      FROM auth_session_refresh_credentials c
      JOIN auth_session_families f ON f.id = c.session_id
      WHERE c.token_hash = ${tokenHash}
        AND c.consumed_at IS NULL
        AND c.expires_at > clock_timestamp()
        AND f.revoked_at IS NULL
        AND f.expires_at > clock_timestamp()
      LIMIT 1
    `);
    userId = session.rows?.[0]?.user_id || null;
  }
  if (!userId || !db) return { status: 401 };
  const userResult = await db.execute(sql`
    SELECT subscription_status, billing_flag FROM users WHERE id = ${userId} LIMIT 1
  `);
  const user = userResult.rows?.[0];
  const flag = user?.billing_flag || "";
  if (!user || user.subscription_status !== "elite" || flag === "revoked" || flag.startsWith("disputed:")) {
    return { status: 403 };
  }
  return { status: 200 };
}

app.get("/elite/onboarding", async (req, res, next) => {
  try {
    const gate = await eliteMemberFromRequest(req);
    if (gate.status === 401) return res.status(401).json({ error: "Authentication required" });
    if (gate.status !== 200) return res.status(403).json({ error: "Elite onboarding is available to active Elite members." });
    return next();
  } catch {
    return res.status(401).json({ error: "Authentication required" });
  }
});

app.get("*", async (req, res, next) => {

  if (req.path.startsWith("/api/")) {
    return next();
  }

  if (req.path.startsWith("/assets/")) {
    return next();
  }

  // Every response from this SPA handler is the HTML shell (optionally with
  // injected meta) — never cache it, so the entry point that references the
  // content-hashed bundles is always fresh on every navigation/redeploy.
  res.setHeader("Cache-Control", HTML_SW_NO_STORE);

  console.log("[SPA ROUTE]", req.path);

  const unknownPath = !isClientPath(req.path);
  if (unknownPath) res.status(404);
  const baseHtml = getIndexHtml();

  if (!baseHtml) {
    const indexFile = path.join(CLIENT_DIST, "index.html");
    // cacheControl:false so sendFile doesn't overwrite the no-store header above.
    const rawHtml = fs.readFileSync(indexFile, "utf8");
    return res.status(unknownPath ? 404 : 200).type("html").send(withCspNonce(rawHtml, res.locals.cspNonce));
  }

  const staticMeta = ROUTE_META[req.path] || null;

  if (staticMeta) {
    return res.type("html").send(withCspNonce(rewritePublicHost(injectCrawlerMeta(injectMeta(baseHtml, staticMeta), req.path)), res.locals.cspNonce));
  }

  const blogSlugMatch = req.path.match(BLOG_SLUG_RE);
  if (blogSlugMatch && db) {
    try {
      const slug = blogSlugMatch[1];
      const rows = await db
        .select({
          title: blogPostsTable.title,
          slug: blogPostsTable.slug,
          excerpt: blogPostsTable.excerpt,
          featuredImage: blogPostsTable.featuredImage,
          publishedAt: blogPostsTable.publishedAt,
          updatedAt: blogPostsTable.updatedAt,
          authorName: usersTable.name,
          authorRole: usersTable.role,
        })
        .from(blogPostsTable)
        .leftJoin(usersTable, eq(blogPostsTable.authorId, usersTable.id))
        .where(
          and(
            eq(blogPostsTable.slug, slug),
            eq(blogPostsTable.status, "published"),
            eq(blogPostsTable.visibility, "public"),
          ),
        )
        .limit(1);

      if (rows.length > 0) {
        const post = rows[0];
        const canonicalUrl = `${SITE_ORIGIN}/blog/${post.slug}`;
        const publishedIso = post.publishedAt ? new Date(post.publishedAt).toISOString() : null;
        const modifiedIso = post.updatedAt ? new Date(post.updatedAt).toISOString() : publishedIso;
        const postImage = post.featuredImage || BRAND_OG_IMAGE;

        const articleJsonLd = {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          "headline": post.title,
          "description": post.excerpt || `Read "${post.title}" on MyMentalHealthBuddy.`,
          "url": canonicalUrl,
          "image": postImage,
          ...(publishedIso && { "datePublished": publishedIso }),
          ...(modifiedIso && { "dateModified": modifiedIso }),
          "author": {
            "@type": "Person",
            "name": publicAuthorName({
              slug: post.slug,
              authorName: post.authorName,
              authorRole: post.authorRole,
            }),
          },
          "publisher": {
            "@type": "Organization",
            "name": BRAND_FULL,
            "url": SITE_ORIGIN,
          },
          "isPartOf": {
            "@type": "WebSite",
            "name": BRAND_FULL,
            "url": SITE_ORIGIN,
          },
        };

        return res.type("html").send(withCspNonce(rewritePublicHost(
          injectBlogCrisisHtml(injectMeta(baseHtml, {
            title: `${post.title} | MyMentalHealthBuddy Blog`,
            description: post.excerpt || `Read "${post.title}" — insights from MyMentalHealthBuddy.`,
            canonical: canonicalUrl,
            ogType: "article",
            ogImage: postImage,
            articleJsonLd,
          })),
        ), res.locals.cspNonce));
      }
    } catch (err) {
      console.warn("[SPA META] Blog meta lookup failed:", err.message);
    }
  }

  const fallbackHtml = injectCrawlerMeta(baseHtml, req.path);
  const withBlogCrisis = BLOG_SLUG_RE.test(req.path) ? injectBlogCrisisHtml(fallbackHtml) : fallbackHtml;
  const publicSupportEmail = resolveSupportEmail(process.env.VITE_SUPPORT_EMAIL || process.env.SUPPORT_EMAIL);
  const html = req.path === "/contact" ? injectContactSafetyHtml(withBlogCrisis, publicSupportEmail) : withBlogCrisis;
  return res.status(unknownPath ? 404 : 200).type("html").send(withCspNonce(rewritePublicHost(html), res.locals.cspNonce));
});

/* =========================================================
   FINAL CANONICAL SERVER BOOT
========================================================= */

const PORT = process.env.PORT || 5000;
const BIND_HOST = process.env.BIND_HOST || "0.0.0.0";

// ===== PHASE 9A: CENTRALIZED ERROR HANDLER =====
// Mounted last so any throw from earlier middleware/routes funnels through
// the central logger (req.requestId-stamped) and returns a safe 500 JSON
// envelope without leaking stacks to the client. Existing route responses
// are preserved — this only catches unhandled throws.
{
  const { errorHandler } = await import("./middleware/errorHandler.mjs");
  app.use(errorHandler);
}

// ===== PHASE 9A: ROUTE REGISTRATION SUMMARY =====
// Counts top-level routers/middlewares registered on the app stack for the
// startup diagnostic line. Read-only inspection of express internals; safe
// fallback to 0 if the shape ever changes.
function countRegisteredRoutes() {
  try {
    const stack = app?._router?.stack || [];
    return {
      total: stack.length,
      routes: stack.filter((l) => l.route).length,
      routers: stack.filter((l) => l.name === "router").length,
    };
  } catch {
    return { total: 0, routes: 0, routers: 0 };
  }
}
function shutdown(signal) {
  startupReadiness.stop();
  console.log(`[SERVER] ${signal} received — shutting down`);
  shuttingDown = true;
  if (relistenTimer) clearTimeout(relistenTimer);

  server?.close(() => {
    console.log("[SERVER] shutdown complete");
    process.exit(0);
  });

  // Immediately drop keep-alive/idle sockets (the Replit proxy holds persistent
  // connections) so server.close() resolves at once and port 5000 is released
  // without waiting for the force timeout. This is what prevents the recurring
  // EADDRINUSE when the next process starts during a restart/redeploy.
  server?.closeAllConnections?.();

  setTimeout(() => {
    console.error("[SERVER] forced shutdown");
    process.exit(1);
  }, 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
const SERVER_START_ISO = new Date().toISOString();

// A restart handoff can briefly leave the port occupied. Retry for a bounded
// window without assuming who owns the port or signalling other processes.
// The workflow/supervisor owns process replacement; persistent conflicts fail
// startup visibly after the retry budget is exhausted.
const MAX_LISTEN_RETRIES = 15;
const RELISTEN_DELAY_MS = 400;
let listenRetries = 0;
let relistenTimer = null;
let shuttingDown = false;

const server = app.listen(PORT, BIND_HOST);

server.on("listening", () => {
  const r = countRegisteredRoutes();
  console.log(`[SERVER] Listening on port ${PORT}`);
  import("./ai/modelConfig.mjs").then(({ logChatModelStartup }) => logChatModelStartup()).catch(() => {});
  console.log(`[SERVER] http://${BIND_HOST}:${PORT}`);
  console.log(`[SERVER] NODE_ENV=${process.env.NODE_ENV || "development"}`);
  console.log(`[SERVER] started_at=${SERVER_START_ISO} uptime=${process.uptime().toFixed(3)}s`);
  console.log(`[SERVER] routes registered: ${r.total} (direct=${r.routes}, routers=${r.routers})`);

  // Self-heal schema AFTER the port is open, non-blocking. A fresh database or a
  // disaster-recovery restore gets the full canonical schema (IF NOT EXISTS, so a
  // healthy DB is all no-ops). Fully isolated: it can never block port-open or
  // crash boot — any failure is logged and swallowed inside ensureSchema().
  setImmediate(() => {
    startupReadiness.start().catch((err) => {
      console.warn("[SERVER] ensureSchema bootstrap skipped:", err?.message || err);
    });
  });
  if (process.env.NODE_ENV !== "test") {
    const runDeletionSweep = () => {
      import("./db/client.mjs").then(({ pool }) => processDueDeletionRequests(pool)).catch((err) => {
        console.warn("[SERVER] deletion sweep skipped:", err?.message || err);
      });
    };
    setTimeout(runDeletionSweep, 30_000).unref();
    setInterval(runDeletionSweep, 60 * 60 * 1000).unref();
  }
  setTimeout(() => {
    import("./account/retentionJobs.mjs")
      .then(({ startRetentionJobs }) => startRetentionJobs())
      .catch((err) => {
        console.warn("[SERVER] retention jobs skipped:", err?.message || err);
      });
  }, 8000).unref();
  setTimeout(() => {
    Promise.all([
      import("./billing/annualRenewalJob.mjs"),
      import("./db/client.mjs"),
      import("./services/email.mjs"),
      import("stripe"),
    ]).then(([{ startAnnualRenewalReminderJob }, { pool }, { sendAnnualRenewalReminder }, stripeModule]) => {
      if (!process.env.STRIPE_SECRET_KEY || !pool) return;
      const Stripe = stripeModule.default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" });
      startAnnualRenewalReminderJob({
        pool,
        sendReminder: sendAnnualRenewalReminder,
        listSubscriptions: async () => {
          const found = [];
          let startingAfter;
          for (let page = 0; page < 20; page += 1) {
            const batch = await stripe.subscriptions.list({
              status: "active",
              limit: 100,
              ...(startingAfter ? { starting_after: startingAfter } : {}),
            });
            found.push(...batch.data);
            if (!batch.has_more || batch.data.length === 0) break;
            startingAfter = batch.data[batch.data.length - 1].id;
          }
          return found;
        },
      });
    }).catch((err) => {
      console.warn("[SERVER] annual renewal reminder job skipped:", err?.message || err);
    });
  }, 8000).unref();
});

server.on("error", (err) => {
  if (!shuttingDown && err && err.code === "EADDRINUSE" && listenRetries < MAX_LISTEN_RETRIES) {
    listenRetries++;
    console.warn(
      `[SERVER] port ${PORT} busy (EADDRINUSE) — holder unconfirmed; retry ${listenRetries}/${MAX_LISTEN_RETRIES} in ${RELISTEN_DELAY_MS}ms`,
    );
    relistenTimer = setTimeout(() => server.listen(PORT, BIND_HOST), RELISTEN_DELAY_MS);
    return;
  }
  console.error("[SERVER] fatal listen error:", err);
  process.exit(1);
});

// Durable legacy-file cleanup retries after restarts.
import { startConversationCleanup } from "./account/conversationStore.mjs";
startConversationCleanup();
