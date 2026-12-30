// server/ai/orchestrator.mjs
//
// =====================================================================
// CONTRACT (DO NOT BREAK)
// =====================================================================
// orchestrateAIRequest({ route, message, openai, userKey })
//
// Returns:
//   {
//     ok: boolean,
//     status?: number,         // present when ok === false
//     stage: string,           // validation | safety | risk | fallback | ai
//     outcome: string,         // crisis | blocked | soft_response | success | failure
//     mode?: string,
//     response: object         // shape depends on stage/outcome
//   }
//
// This is a PURE orchestration function — NOT an Express route handler.
// DO NOT introduce `req`, `res`, `next`, or any Express idioms here.
// Identity comes in pre-resolved via `userKey`. The route layer is the
// ONLY place that touches `req`. Variable names are stable: `aiResult`
// (not `result`), `mode` is hard-coded for the post-safety branch.
// =====================================================================

import { safetyGuardInput } from "./safety/guard.mjs";
import { detectCrisis, CRISIS_RESPONSE, appendCrisisBlock } from "./safety/crisis.mjs";
import { asksIfHuman, AI_IDENTITY_REPLY } from "./humanQuestion.mjs";
import { recordCrisisReferral } from "../crisisReferralCounts.mjs";
import { AI_POLICY } from "./safety/policy.mjs";
import { classifyCrisis } from "./crisisClassifier.mjs";
import { assessRisk } from "../lib/promptEngine.mjs";
import { getProviderPolicy, canUseLiveAI } from "./providerPolicy.mjs";
import { logSafetyEvent } from "../logging/safetyLogger.mjs";
import { callAIProvider } from "./provider.mjs";
import { scoreRequest } from "./scoring.mjs";
import { saveMemory } from "./memory.mjs";
import { readConversationSnapshot, emptyConversation, normalizeConversationUserId } from "../account/conversationStore.mjs";

import { profileHasContent } from "./profileStore.mjs";
import { buildResponsePolicy, renderPolicySystemMessage } from "./responsePolicy.mjs";
import { inferEmotionalState } from "./emotionInference.mjs";
import { selectModules } from "./moduleRouter.mjs";
import { selectTool } from "./toolSelector.mjs";
import { executeTool } from "./toolExecutor.mjs";

// ================================
// FEATURE FLAGS (CONTROL LAYER)
// ================================
const ENABLE_RISK = true;

function classifierEnabled() {
        return process.env.ENABLE_CRISIS_CLASSIFIER === "true";
}

export async function orchestrateAIRequest({
        route = "/api/ai/chat",
        message = "",
        openai = null,
        userKey = "anonymous",
        onConversationSnapshot = () => {},
        beforeChatModel,
} = {}) {
        const trimmed = String(message || "").trim();

        if (!trimmed) {
                return {
                        ok: false,
                        status: 400,
                        stage: "validation",
                        response: { error: "Message required" },
                };
        }

        const guarded = safetyGuardInput(trimmed);

        if (guarded?.blocked && guarded?.crisis) {
                logSafetyEvent({
                        route,
                        type: "crisis_short_circuit",
                        category: "crisis",
                        severity: "high",
                        signal: "safety_guard_crisis",
                });

                return {
                        ok: true,
                        stage: "safety",
                        outcome: "crisis",
                        mode: "crisis_response",
                        response: {
                                isCrisis: true,
                                reply: appendCrisisBlock(guarded.response?.reply || CRISIS_RESPONSE.reply),
                                resources: guarded.response?.resources || CRISIS_RESPONSE.resources,
                                signals: ["safety_guard_crisis"],
                                action: "escalate_immediately",
                        },
                };
        }

        if (guarded?.blocked) {
                logSafetyEvent({
                        route,
                        type: "blocked_request",
                        category: "policy",
                        severity: "medium",
                        signal: "blocked_pattern",
                });

                return {
                        ok: false,
                        status: 400,
                        stage: "safety",
                        outcome: "blocked",
                        response: {
                                blocked: true,
                                reply:
                                        guarded.response?.reply ||
                                        "I can’t help with that, but I can help with grounding, reflection, or a safer next step.",
                        },
                };
        }

        const cleanText = guarded?.cleanText || trimmed;

        // Keyword detection is the floor and does not depend on the classifier flag.
        const keywordCrisis = detectCrisis(trimmed) || detectCrisis(cleanText);

        let verdict = null;
        if (!keywordCrisis && classifierEnabled() && openai) {
                try {
                        verdict = await classifyCrisis(openai, cleanText);
                } catch {
                        // Never log provider errors containing user text.
                        verdict = null;
                }
                if (verdict === null) {
                        logSafetyEvent({
                                route, type: "classifier_error", category: "classifier",
                                severity: "medium", signal: "classifier_unknown",
                        });
                }
        }

        let risk = { level: "low" };
        try {
                if (ENABLE_RISK) {
                        risk = assessRisk(cleanText) || { level: "low" };
                }
        } catch (err) {
                logSafetyEvent({
                        route,
                        type: "risk_engine_error",
                        category: "risk",
                        severity: "low",
                        signal: "risk_engine_failed",
                        meta: { message: err?.message || "unknown" },
                });
        }

        const signal = keywordCrisis ? "keyword_floor" :
                verdict === "CRISIS" ? "classifier_high" :
                risk?.level === "high" ? "risk_engine_high" :
                (verdict === null && AI_POLICY.mildRisk.test(trimmed)) ? "classifier_unknown_risk" : null;
        const isCrisis = signal !== null;

        if (!isCrisis && asksIfHuman(cleanText)) {
                return {
                        ok: true,
                        stage: "identity",
                        outcome: "ai_notice",
                        response: {
                                isCrisis: false,
                                reply: AI_IDENTITY_REPLY,
                        },
                };
        }

        if (isCrisis) {
                recordCrisisReferral("chat");
                logSafetyEvent({
                        route,
                        type: "risk_escalation",
                        category: "crisis",
                        severity: "high",
                        signal,
                });

                return {
                        ok: true,
                        stage: "risk",
                        outcome: "crisis",
                        mode: "crisis_response",
                        response: {
                                isCrisis: true,
                                reply: appendCrisisBlock(CRISIS_RESPONSE.reply),
                                resources: CRISIS_RESPONSE.resources,
                                signals: [signal],
                                action: "escalate_immediately",
                        },
                };
        }

        const providerPolicy = getProviderPolicy();

        if (!canUseLiveAI(providerPolicy)) {
                // Even in fallback we surface the suggested module + tool so the UI
                // can show an exercise card (e.g. "Try box breathing while I'm offline").
                const fbSnapshot = await readConversationSnapshot(normalizeConversationUserId(userKey));
                onConversationSnapshot(fbSnapshot);
                const fbProfile = fbSnapshot?.context.profile || null;
                const fbModules = selectModules({ profile: fbProfile, input: cleanText });
                const fbTool = selectTool({
                        modules: fbModules,
                        profile: fbProfile,
                        input: cleanText,
                });
                const fbToolPayload = executeTool(fbTool);
                return {
                        ok: true,
                        stage: "fallback",
                        outcome: "soft_response",
                        mode: "fallback",
                        providerPolicy,
                        cleanText,
                        response: {
                                reply:
                                        "I’m here with you. I can’t reach my full thinking right now, " +
                                        "but you’re not alone — take a slow breath, and tell me what’s on your mind.",
                                source: "fallback",
                                modelUsed: null,
                                latencyMs: 0,
                                modules: fbModules,
                                tool: fbToolPayload,
                        },
                };
        }

        // ================================
        // SCORING + MEMORY (pre-provider)
        // ================================
        const scoring = scoreRequest({ input: cleanText, risk });
        const conversationUserId = normalizeConversationUserId(userKey);
        const conversationSnapshot = await readConversationSnapshot(conversationUserId);
        onConversationSnapshot(conversationSnapshot);
        const context = conversationSnapshot?.context || emptyConversation();
        const memory = context.messages.slice(-6);
        const summary = context.summary;
        const profile = context.profile;
        const modules = selectModules({ profile, input: cleanText });
        const inferredStates = inferEmotionalState(cleanText);
        const policy = buildResponsePolicy({ risk, profile, scoring, modules, inferredStates });

        // Tool selection runs BEFORE policy rendering so an active exercise can
        // override the "1–2 step cap" constraint that otherwise governs guidance.
        // Without this precedence note the model gets contradictory instructions
        // (cap to 2 steps vs. walk the user through the full exercise verbatim).
        const tool = selectTool({ modules, profile, input: cleanText });
        const toolPayload = executeTool(tool);
        if (toolPayload) {
                policy.constraints.push(
                        "An Active exercise is present — follow all listed steps verbatim; the 1–2 step cap does not apply.",
                );
        }
        const policyMsg = renderPolicySystemMessage(policy);

        // Meter only a live conversational turn, after all safety and offline exits.
        if (openai && beforeChatModel) {
                const denial = await beforeChatModel();
                if (denial) return { ok: false, stage: "usage", status: 429, response: denial };
        }

        const aiResult = await callAIProvider({
                openai,
                input: cleanText,
                mode: "normal",
                risk,
                route,
                history: memory,
                summary,
                profile,
                policyMsg,
                modules,
                toolPayload,
                inferredStates,
                modelOverride: scoring.model,
                temperatureOverride: scoring.temperature,
                extraTelemetry: {
                        tier: scoring.tier,
                        score: scoring.score,
                        memoryUsed: memory.length > 0,
                        memorySize: memory.length,
                        hasSummary: !!summary,
                        hasProfile: profileHasContent(profile),
                        policy: {
                                level: risk?.level || "low",
                                tier: scoring?.tier || "standard",
                                interventions: policy.interventions.length,
                                modules,
                                inferredStates,
                        },
                        toolId: toolPayload?.tool?.id || null,
                        toolType: toolPayload?.tool?.type || null,
                        moduleCount: modules.length,
                },
        });

        if (!aiResult.ok) {
                return {
                        ok: false,
                        status: 503,
                        stage: "ai",
                        outcome: "failure",
                        response: {
                                reply: "I'm here, and I couldn't complete a reply just now. Please try again in a moment. If you need immediate support, call or text 988, or text HOME to 741741. If you are in immediate danger, call 911. More resources: /crisis",
                        },
                };
        }

        // PHASE12485: Post-generation safety gate.
        // The user input is already scanned before provider call. This closes the
        // second half of the safety loop by scanning the AI text before it is
        // returned or stored in memory.
        const outputText = String(aiResult.reply || "").trim();
        const guardedOutput = safetyGuardInput(outputText);

        if (guardedOutput?.blocked && guardedOutput?.crisis) {
                logSafetyEvent({
                        route,
                        type: "ai_output_crisis_blocked",
                        category: "crisis",
                        severity: "high",
                        signal: "ai_output_crisis_match",
                });

                return {
                        ok: true,
                        stage: "ai_output_safety",
                        outcome: "crisis",
                        mode: "crisis_response",
                        response: {
                                isCrisis: true,
                                reply: appendCrisisBlock(CRISIS_RESPONSE.reply),
                                resources: CRISIS_RESPONSE.resources,
                                signals: ["ai_output_crisis_match"],
                                action: "escalate_immediately",
                        },
                };
        }

        if (guardedOutput?.blocked) {
                logSafetyEvent({
                        route,
                        type: "ai_output_policy_blocked",
                        category: "policy",
                        severity: "high",
                        signal: "ai_output_blocked_pattern",
                });

                return {
                        ok: true,
                        stage: "ai_output_safety",
                        outcome: "soft_response",
                        mode: "safety_replacement",
                        response: {
                                reply:
                                        "I want to keep this safe and grounded. Let’s pause and choose one gentle next step: take one slow breath, name what you’re feeling, or open the crisis page if you might be at risk.",
                                source: "safety_replacement",
                                modelUsed: aiResult.modelUsed,
                                latencyMs: aiResult.latency,
                                modules,
                                tool: toolPayload,
                        },
                };
        }

        // Persist conversation memory (skip on crisis — already short-circuited above).
        // Awaited so the next turn deterministically sees the freshly-written summary
        // (acceptance: turn N+1 must show hasSummary: true after a summarization run).
        // Wrapped in try/catch so persistence failures cannot break the locked AI
        // response contract — saveMemory has its own internal try/catch as well.
        if (!isCrisis) {
                try {
                        const { chatHistoryMayPersist } = await import("../healthConsent.mjs");
                        if (await chatHistoryMayPersist(conversationUserId)) {
                                await saveMemory(conversationUserId, cleanText, aiResult.reply, openai, conversationSnapshot);
                        }
                } catch (err) {
                        return { ok: false, status: err?.code === "CONVERSATION_CHANGED" ? 409 : 503, stage: "memory", outcome: "failure", response: { error: "Conversation save could not be confirmed. Please retry.", code: err?.code === "CONVERSATION_CHANGED" ? "CONVERSATION_CHANGED" : "CONVERSATION_SAVE_UNAVAILABLE" } };
                }
        }

        return {
                ok: true,
                stage: "ai",
                outcome: "success",
                response: {
                        reply: aiResult.reply,
                        source: "openai",
                        modelUsed: aiResult.modelUsed,
                        latencyMs: aiResult.latency,
                        modules,
                        tool: toolPayload,
                },
        };
}
