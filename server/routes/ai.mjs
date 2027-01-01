import express from "express";
import { sql } from "drizzle-orm";
import db from "../db/client.mjs";
import { optionalAuth, requireAuth, requireAdmin } from "../middleware/auth.mjs";
import { incrementSuccessfulSession } from "../utils/usageCounter.mjs";
import { shouldShowPaywall, getPaywallReason } from "../ai/paywallPolicy.mjs";
import { detectCrisis, CRISIS_RESPONSE } from "../ai/safety/crisis.mjs";
import { safetyGuardInput } from "../ai/safety/guard.mjs";
import {
  buildJournalSummary,
  buildCopingPlan,
} from "../engine/therapyIntelligence.mjs";
import { chatCompletion, isConfigured as aiConfigured, getOpenAIClient } from "../utils/aiClient.mjs";
import { orchestrateAIRequest } from "../ai/orchestrator.mjs";
import { CHAT_FAILURE_REPLY } from "../ai/modelConfig.mjs";
import { conversationStore, readConversationSnapshot, exportDurableConversation, normalizeConversationUserId } from "../account/conversationStore.mjs";
// v2.0 Prompt 3.2 gap closure: read-only Layer-1 awareness scan attached to req.
// Never blocks the response path — purely instrumentation. The detection event
// is later written by /api/awareness/detect; this middleware only enriches
// observability for the chat surface.
import { scanLayer1Middleware } from "../awareness/detection/pipeline.mjs";
import { withCriticalSpan, setObservabilityBaggage } from "../observability/spans.mjs";
import { alertCrisisPipelineFailure } from "../observability/safetyAlerts.mjs";

import { createChatQuota } from "../utils/chatQuota.mjs";
import { logger } from "../utils/logger.mjs";
import { redactString } from "../utils/logRedaction.mjs";

const router = express.Router();
const reserveChat = createChatQuota();

function collectRequestStrings(value, out = [], depth = 0) {
  if (depth > 6 || value == null) return out;
  if (typeof value === "string") {
    if (value.trim()) out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectRequestStrings(item, out, depth + 1);
    return out;
  }
  if (typeof value === "object") {
    for (const item of Object.values(value)) collectRequestStrings(item, out, depth + 1);
  }
  return out;
}

function redactSecrets(message) {
  return redactString(String(message ?? ""))
    .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]");
}

function safeRouteError(err, req) {
  // Redact intact secrets first. Scrubbing request-body fragments before
  // these patterns run can split an email, token, or key so the later
  // matchers miss the remainder.
  let message = redactSecrets(err?.message || "request failed");
  const needles = collectRequestStrings(req?.body);
  if (req?.user?.email) needles.push(String(req.user.email));
  const expanded = [];
  for (const needle of needles) {
    expanded.push(needle);
    const redactedNeedle = redactSecrets(needle);
    if (redactedNeedle !== needle) expanded.push(redactedNeedle);
  }
  expanded.sort((a, b) => b.length - a.length);
  for (const needle of expanded) {
    if (needle.length < 3) continue;
    if (message.includes(needle)) message = message.split(needle).join("[REDACTED]");
  }
  return redactSecrets(message).slice(0, 180);
}

async function activeChatPlan(id) {
  const { rows } = await db.execute(sql`
    SELECT subscription_status, subscription_expires_at FROM users WHERE id = ${id} LIMIT 1
  `);
  const account = rows?.[0];
  const active = account &&
    (account.subscription_expires_at == null || new Date(account.subscription_expires_at) > new Date());
  if (!active) return "free";
  if (["pro", "elite", "starter"].includes(account.subscription_status)) return account.subscription_status;
  return "free";
}
const SYSTEM_PROMPT = `
You are a gentle, supportive mental health companion.
Rules:
- Validate feelings
- Do not diagnose
- Do not shame
- Do not manipulate
- Use calm, grounded language
- If crisis risk is present, prioritize safety resources
Always end with:
"Take what serves you. You know yourself best."
`.trim();

// Guests are stateless. Headers cannot select persisted account context.

// Lightweight GET probe so browser hits don't show "Cannot GET"
router.get("/chat", (req, res) => {
  res.json({ status: "AI route is alive (use POST)" });
});

router.post("/chat", optionalAuth, scanLayer1Middleware({ field: "message", attach: "awareness" }), async (req, res) => {
  let reservedIdentity = null;
  try {
    const accountId = req.dbUserId || req.user?.id;
    const userId = normalizeConversationUserId(accountId);
    let metered = false;
    let snapshot;
    res.set("Cache-Control", "no-store");
    const result = await orchestrateAIRequest({
      route: "/api/ai/chat",
      message: req.body?.message || "",
      openai: req.app.locals.openai || getOpenAIClient(),
      userKey: userId,
      beforeChatModel: async () => {
        if (res.locals.chatBurstLimited) return { ok: false, error: "rate_limit", reply: "Please wait a moment before sending another message." };
        const plan = accountId ? await activeChatPlan(accountId) : "free";
        if (plan === "pro" || plan === "elite") return null;
        metered = plan !== "starter";
        reservedIdentity = { userId: accountId, plan, ip: req.ip, sessionId: req.sessionID || req.get("x-guest-id") };
        return reserveChat(reservedIdentity);
      },
      onConversationSnapshot: value => { snapshot = value; }
    });

    if (result.stage === "usage") return res.status(result.status).json(result.response);
    if (result.stage === "ai" && result.outcome === "failure" && reservedIdentity) {
      reserveChat.release(reservedIdentity);
    }

    // Soft paywall hint: only on successful, non-crisis responses.
    try {
      const isCrisis = Boolean(result?.response?.isCrisis);
      const hasReply = Boolean(result?.response?.reply);
      if (metered && userId && result?.ok && !isCrisis && hasReply) {
        const identity =
          userId;
        const usage = await incrementSuccessfulSession(identity);
        const decisionInput = {
          isCrisis,
          successfulSessions: usage.successfulSessions,
          dailySessions: usage.dailySessions,
        };
        result.response.paywall = {
          show: shouldShowPaywall(decisionInput),
          reason: getPaywallReason(decisionInput),
        };
      }
    } catch (e) {
      // Never break the AI response on paywall accounting failure.
      logger.error("paywall hint failed", { error: safeRouteError(e, req), requestId: req.requestId });
    }

    if(userId && snapshot && result?.ok && !result?.response?.isCrisis && !(await (await conversationStore()).current(userId,snapshot))) return res.status(409).json({ok:false,response:{error:"Your conversation changed. Please send your message again.",code:"CONVERSATION_CHANGED"}});
    return res.status(result.status || 200).json(result);

  } catch (err) {
    logger.error("AI route error", { error: safeRouteError(err, req), requestId: req.requestId });

    if (reservedIdentity) reserveChat.release(reservedIdentity);
    return res.status(503).json({
      ok: false,
      response: {
        reply: CHAT_FAILURE_REPLY,
      },
    });
  }
});

router.get('/history', optionalAuth, async (req,res)=>{
  res.set('Cache-Control','private, no-store');
  try {
    const owner=normalizeConversationUserId(req.dbUserId);
    if(!owner)return res.json({ok:true,messages:[],persisted:false,source:'stateless_guest'});
    const context=await exportDurableConversation(owner);
    return res.json({ok:true,messages:context.messages,persisted:true,source:'conversation_store'});
  }catch{return res.status(503).json({ok:false,code:'CONVERSATION_UNAVAILABLE',error:'History could not be loaded.'});}
});
router.delete('/history', optionalAuth, async (req,res)=>{
  res.set('Cache-Control','private, no-store');
  try {
    const owner=normalizeConversationUserId(req.dbUserId);
    if(!owner)return res.json({ok:true,cleared:'stateless_guest',persisted:false});
    const result=await (await conversationStore()).clear(owner);
    return res.status(result.cleanupPending?202:200).json({ok:true,cleared:'user',...result});
  }catch{return res.status(503).json({ok:false,code:'CONVERSATION_CLEAR_UNAVAILABLE',error:'Complete clearing could not be confirmed. Please retry.'});}
});

/**
 * POST /api/ai/journal-summary
 * Body: { entries: Array<string | { content }> }
 * Pure, non-destructive. No DB writes. Safe for guest + auth.
 */
router.post("/journal-summary", optionalAuth, async (req, res) => {
  try {
    const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    if (entries.length > 500) {
      return res.status(400).json({ error: "Too many entries (max 500)" });
    }
    const summary = buildJournalSummary({ entries });
    return res.json({ ok: true, summary });
  } catch (err) {
    logger.error("journal-summary error", { error: safeRouteError(err, req), requestId: req.requestId });
    return res.status(500).json({ error: "Failed to build journal summary" });
  }
});

/**
 * POST /api/ai/coping-plan
 * Body: { message?: string, mood?: string, energy?: 1-5 }
 * Routes through the unified safety guard first; on crisis, returns
 * the canonical 988/741741 response and refuses to produce a plan.
 */
router.post("/coping-plan", optionalAuth, async (req, res) => {
  try {
    const message = String(req.body?.message || "").trim();
    const mood = req.body?.mood;
    const energy = req.body?.energy;

    if (message) {
      // Crisis routing is the most safety-critical code path on this surface.
      // Wrap in a critical OTel span so traces flag it; alert PagerDuty if the
      // safety guard or detector throws. Stamp baggage so the child span gets
      // user/session correlation after optionalAuth has run.
      setObservabilityBaggage({
        requestId: req.requestId,
        userId: req.user?.id || req.dbUserId,
        sessionId: req.sessionID,
      });

      let decision;
      try {
        decision = await withCriticalSpan(
          "mmhb.crisis.route_check",
          { route: "/api/ai/coping-plan" },
          async (span) => {
            const guarded = safetyGuardInput(message);
            if (guarded?.blocked && guarded?.crisis) {
              span.setAttribute("crisis.triggered", true);
              span.setAttribute("crisis.source", "safety_guard");
              return { kind: "safety_guard_crisis", guarded };
            }
            if (guarded?.blocked) {
              return { kind: "blocked", guarded };
            }
            if (detectCrisis(guarded?.cleanText || message)) {
              span.setAttribute("crisis.triggered", true);
              span.setAttribute("crisis.source", "keyword_match");
              return { kind: "keyword_match_crisis", guarded };
            }
            span.setAttribute("crisis.triggered", false);
            return { kind: "safe", guarded };
          },
        );
      } catch (err) {
        void alertCrisisPipelineFailure({
          stage: "coping-plan.crisis_route_check",
          error: err,
          requestId: req.requestId,
        });
        throw err;
      }

      if (decision.kind === "safety_guard_crisis") {
        return res.json({
          isCrisis: true,
          reply: decision.guarded.response?.reply || CRISIS_RESPONSE.reply,
          resources: decision.guarded.response?.resources || CRISIS_RESPONSE.resources,
          signals: ["safety_guard_crisis"],
          action: "escalate_immediately",
        });
      }
      if (decision.kind === "blocked") {
        return res.status(400).json({
          blocked: true,
          reply:
            decision.guarded.response?.reply ||
            "I can't help with that, but I can support you with safer options.",
        });
      }
      if (decision.kind === "keyword_match_crisis") {
        return res.json({
          isCrisis: true,
          reply: CRISIS_RESPONSE.reply,
          resources: CRISIS_RESPONSE.resources,
          signals: ["keyword_match"],
          action: "escalate_immediately",
        });
      }
    }

    const plan = buildCopingPlan({ message, mood, energy });
    return res.json({ ok: true, plan });
  } catch (err) {
    logger.error("coping-plan error", { error: safeRouteError(err, req), requestId: req.requestId });
    return res.status(500).json({ error: "Failed to build coping plan" });
  }
});

router.get("/insights", requireAuth, requireAdmin, async (_req, res) => {
  return res.json({
    ok: true,
    insights: {
      guestBuckets: 0,
      mode: "minimal"
    }
  });
});

/**
 * Coerce an untrusted weekly-summary body into a safe, counts-only shape.
 * Numeric fields are clamped to non-negative bounds; `dominantEmotion` is the
 * only string field, so it is length-capped and stripped to a word-like label
 * (letters/spaces/hyphens) before it can reach the AI prompt or output. The
 * original raw emotion string is preserved separately for a crisis scan only.
 */
const EMOTION_MAX_LEN = 40;

function sanitizeWeeklySummary(raw = {}) {
  const clampCount = (v) => {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(n, 100000);
  };
  const score = Number(raw?.averageMoodScore);
  const out = {
    moodEntryCount: clampCount(raw?.moodEntryCount),
    journalCount: clampCount(raw?.journalCount),
    gratitudeCount: clampCount(raw?.gratitudeCount),
    averageMoodScore: Number.isFinite(score) ? Math.max(0, Math.min(10, score)) : null,
    dominantEmotion: null,
    dominantEmotionRaw: null,
  };
  if (typeof raw?.dominantEmotion === "string" && raw.dominantEmotion.trim()) {
    const trimmed = raw.dominantEmotion.trim().slice(0, EMOTION_MAX_LEN);
    out.dominantEmotionRaw = trimmed;
    const cleaned = trimmed.replace(/[^a-zA-Z\s-]/g, "").trim().toLowerCase();
    out.dominantEmotion = cleaned || null;
  }
  return out;
}

/**
 * Build a gentle, deterministic weekly reflection from a sanitized counts-only
 * summary. Used as the AI fallback so the endpoint always returns supportive
 * language, even when the AI client is unconfigured or unavailable. Educational
 * only, non-clinical, no diagnosis.
 */
function buildWeeklyReflectionInsight(summary = {}) {
  const moodCount = summary.moodEntryCount || 0;
  const journalCount = summary.journalCount || 0;
  const gratitudeCount = summary.gratitudeCount || 0;
  const emotion = summary.dominantEmotion || null;
  const avg = summary.averageMoodScore;
  const hasAvg = Number.isFinite(avg) && avg > 0;
  const total = moodCount + journalCount + gratitudeCount;

  if (total === 0) {
    return "This week was quiet here, and that's okay. There's no pace you're supposed to keep. Whenever you're ready, even one small check-in is a gentle way to come back to yourself.";
  }

  const parts = [];
  parts.push(
    `This week you showed up for yourself ${total} ${total === 1 ? "time" : "times"} — that steadiness matters more than it might feel like in the moment.`,
  );
  if (emotion) {
    parts.push(
      `"${emotion}" came through most often. That's worth noticing with kindness, not judgment — feelings are information, not verdicts.`,
    );
  }
  if (journalCount > 0) {
    parts.push(
      `You gave words to your inner world ${journalCount} ${journalCount === 1 ? "time" : "times"}; naming what's there is its own quiet form of care.`,
    );
  }
  if (gratitudeCount > 0) {
    parts.push(
      `You also paused for gratitude ${gratitudeCount} ${gratitudeCount === 1 ? "time" : "times"} — small noticings like these tend to add up.`,
    );
  }
  if (hasAvg) {
    parts.push(
      `Your mood averaged around ${avg}/10 this week. Wherever that lands, it's a snapshot, not a measure of your worth.`,
    );
  }
  parts.push("Take what serves you. You know yourself best.");
  return parts.join(" ");
}

/**
 * POST /api/ai/weekly-reflection
 * Body: { summary: { moodEntryCount, journalCount, gratitudeCount,
 *                    dominantEmotion, averageMoodScore } }
 * Returns: { ok: true, insight: string, source: "ai" | "reflection" | "crisis" }
 * The body is sanitized to a counts-only shape so no untrusted free-text can
 * reach the AI prompt or output. As a BHCE safeguard (asymmetric risk), the
 * single string field is crisis-scanned first; on a signal we return supportive
 * text with the canonical crisis resources instead of a generic reflection.
 * Always returns 200 with a supportive `insight`; AI-enhanced when available.
 */
router.post("/weekly-reflection", optionalAuth, async (req, res) => {
  const summary = sanitizeWeeklySummary(
    req.body && typeof req.body.summary === "object" && req.body.summary
      ? req.body.summary
      : {},
  );
  const fallback = buildWeeklyReflectionInsight(summary);

  try {
    // BHCE safeguard: the only free-text-ish field is dominantEmotion. Scan the
    // raw value for crisis signals before it is used anywhere. Err toward
    // resource provision — surface 988 / 741741 / /crisis in the insight itself.
    const weeklyText = [
      summary.dominantEmotionRaw,
      summary.dominantEmotion,
      req.body?.summary?.dominantEmotion,
      req.body?.summary?.dominantEmotionRaw,
      req.body?.summary?.notes,
      req.body?.summary?.highlights,
      req.body?.notes,
      req.body?.highlights,
      ...(Array.isArray(req.body?.summary?.entries) ? req.body.summary.entries : []),
      ...(Array.isArray(req.body?.entries) ? req.body.entries : []),
    ].map((value) => (typeof value === "string" ? value : value?.content || value?.text || "")).join("\n");
    if (weeklyText && detectCrisis(weeklyText)) {
      return res.json({
        ok: true,
        source: "crisis",
        insight: CRISIS_RESPONSE.reply,
      });
    }

    if (!aiConfigured()) {
      return res.json({ ok: true, insight: fallback, source: "reflection" });
    }

    const userContent = [
      "Here is a gentle weekly wellness summary (counts only, no clinical data):",
      `- Mood check-ins: ${summary.moodEntryCount}`,
      `- Journal entries: ${summary.journalCount}`,
      `- Gratitude reflections: ${summary.gratitudeCount}`,
      summary.dominantEmotion ? `- Most frequent feeling: ${summary.dominantEmotion}` : null,
      Number.isFinite(summary.averageMoodScore) && summary.averageMoodScore > 0
        ? `- Average mood: ${summary.averageMoodScore}/10`
        : null,
      "",
      "Write a short (3-5 sentence), warm, non-clinical reflection on this week. Validate feelings, do not diagnose, do not give medical advice, use calm grounded language.",
    ]
      .filter(Boolean)
      .join("\n");

    const result = await chatCompletion({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      temperature: 0.8,
      maxTokens: 320,
    });

    if (result?.success && typeof result.content === "string" && result.content.trim()) {
      return res.json({ ok: true, insight: result.content.trim(), source: "ai" });
    }
    return res.json({ ok: true, insight: fallback, source: "reflection" });
  } catch (err) {
    logger.error("weekly-reflection error", { error: safeRouteError(err, req), requestId: req.requestId });
    return res.json({ ok: true, insight: fallback, source: "reflection" });
  }
});

export default router;
