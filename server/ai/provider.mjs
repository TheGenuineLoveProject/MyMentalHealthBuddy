// server/ai/provider.mjs
import { logAICall } from "./aiTelemetry.mjs";
import { formatProfileForPrompt } from "./profileStore.mjs";
import { MODULE_REGISTRY } from "./moduleRouter.mjs";
import { getEmotionHint } from "./emotionPhrases.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { resolveChatModel, resolveFallbackModel, chatModelRequestOptions } from "./modelConfig.mjs";

// Base system prompt: the reviewed safety + UX prompt (not therapy; 988 / 741741 / 911
// escalation). Loaded once at startup. If the file is missing, the short prompt below is used.
const BASE_PROMPT_FALLBACK = "You are a supportive, emotionally intelligent assistant.";
function loadBaseSystemPrompt() {
        const candidates = [];
        try {
                candidates.push(path.join(path.dirname(fileURLToPath(import.meta.url)), "system-prompts", "mental-health-ux.txt"));
        } catch {}
        candidates.push(path.join(process.cwd(), "server", "ai", "system-prompts", "mental-health-ux.txt"));
        for (const file of candidates) {
                try {
                        const text = readFileSync(file, "utf8").trim();
                        if (text.length > 200) return text;
                } catch {}
        }
        console.warn("[ai/provider] mental-health-ux.txt not found; using the short fallback system prompt");
        return BASE_PROMPT_FALLBACK;
}
const BASE_SYSTEM_PROMPT = loadBaseSystemPrompt();

const DEFAULT_MODEL = resolveChatModel();
const FALLBACK_MODEL = resolveFallbackModel();

const TIMEOUT_MS = 12000;
const MAX_RETRIES = 2;

/**
 * Core provider call with timeout
 */
async function callOpenAIWithTimeout(openai, payload) {
        return Promise.race([
                openai.chat.completions.create(payload),
                new Promise((_, reject) =>
                        setTimeout(() => reject(new Error("AI timeout")), TIMEOUT_MS)
                )
        ]);
}

/**
 * Main provider function
 */
export async function callAIProvider({
        openai,
        input,
        mode = "normal",
        risk = { level: "low" },
        route = "/api/ai/chat",
        history = [],
        summary = "",
        profile = null,
        policyMsg = "",
        modules = [],
        toolPayload = null,
        inferredStates = [],
        modelOverride = null,
        temperatureOverride = null,
        extraTelemetry = {}
}) {
        if (!openai) {
                throw new Error("OpenAI client not available");
        }

        let lastError = null;
        const overallStart = Date.now();

        const primaryModel = modelOverride || DEFAULT_MODEL;
        const modelsToTry = [
                primaryModel,
                ...(primaryModel !== FALLBACK_MODEL ? [FALLBACK_MODEL] : [])
        ];
        let lastModel = primaryModel;

        const temperature =
                temperatureOverride != null
                        ? temperatureOverride
                        : risk.level === "high"
                                ? 0.2
                                : 0.6;

        const systemPrompt =
                mode === "crisis"
                        ? "You are a calm, supportive crisis assistant. Be brief, grounding, and prioritize safety.\n\n" + BASE_SYSTEM_PROMPT
                        : BASE_SYSTEM_PROMPT;

        // Sanitize history → only well-formed {role, content} entries
        const safeHistory = Array.isArray(history)
                ? history.filter(
                          (m) =>
                                  m &&
                                  typeof m.content === "string" &&
                                  (m.role === "user" || m.role === "assistant")
                  )
                : [];

        for (const model of modelsToTry) {
                lastModel = model;
                for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
                        try {
                                const start = Date.now();

                                const response = await callOpenAIWithTimeout(openai, {
                                        model,
                                        ...chatModelRequestOptions(model),
                                        messages: [
                                                { role: "system", content: systemPrompt },
                                                ...(summary
                                                        ? [
                                                                  {
                                                                          role: "system",
                                                                          content: `Known user context:\n${summary}`,
                                                                  },
                                                          ]
                                                        : []),
                                                ...(profile && formatProfileForPrompt(profile)
                                                        ? [
                                                                  {
                                                                          role: "system",
                                                                          content: formatProfileForPrompt(profile),
                                                                  },
                                                          ]
                                                        : []),
                                                // Active exercise: a structured tool the model should walk the
                                                // user through concretely (steps surfaced verbatim) rather than
                                                // mention abstractly. Placed before the framework hint so the
                                                // policy and framework labels can shape the delivery style.
                                                ...(toolPayload
                                                        ? [
                                                                  {
                                                                          role: "system",
                                                                          content:
                                                                                  `Active exercise:\n` +
                                                                                  `Title: ${toolPayload.tool.title}\n` +
                                                                                  `Type: ${toolPayload.tool.type}\n` +
                                                                                  `Intro: ${toolPayload.exercise.intro}\n` +
                                                                                  `Steps: ${
                                                                                          Array.isArray(toolPayload.exercise.steps) &&
                                                                                          toolPayload.exercise.steps.length
                                                                                                  ? toolPayload.exercise.steps.join(" | ")
                                                                                                  : "Follow the intro instructions."
                                                                                  }\n` +
                                                                                  `Closing: ${toolPayload.exercise.closing}\n` +
                                                                                  `When appropriate, guide the user through this exercise concretely instead of speaking only in general advice.`,
                                                                  },
                                                          ]
                                                        : []),
                                                // Internal-only framework hint just before the policy. We map
                                                // module ids → human-readable tags (so the model sees a clinically
                                                // sensible label, not the raw registry key) and explicitly tell the
                                                // model not to surface this label to the user — prevents replies
                                                // like "I'm using my anxiety_regulation module to help you."
                                                ...(Array.isArray(modules) && modules.length > 0
                                                        ? [
                                                                  {
                                                                          role: "system",
                                                                          content: `Internal context (do not mention to the user): supporting frameworks active for this turn — ${modules
                                                                                  .map((id) => MODULE_REGISTRY[id]?.tag || id)
                                                                                  .join(", ")
                                                                                  .replace(/_/g, " ")}.`,
                                                                  },
                                                          ]
                                                        : []),
                                                // Emotion-tone hint (vary naturally — NOT forced output).
                                                // The phrase bank seeds texture so consecutive responses don't
                                                // recycle the same validation line. Placed before the policy
                                                // so the policy's "vary phrasing" constraint can govern usage.
                                                ...((() => {
                                                        const hint = getEmotionHint(inferredStates);
                                                        return hint
                                                                ? [{
                                                                          role: "system",
                                                                          content:
                                                                                  `Possible emotional tones for the opening (vary naturally; do not quote verbatim, do not reuse the same phrasing as recent turns): ${hint}`,
                                                                  }]
                                                                : [];
                                                })()),
                                                // Response policy LAST among system messages so it wins
                                                // instruction precedence over generic assistant guidance.
                                                ...(policyMsg
                                                        ? [{ role: "system", content: policyMsg }]
                                                        : []),
                                                ...safeHistory,
                                                { role: "user", content: input }
                                        ],
                                        temperature
                                });

                                const latency = Date.now() - start;

                                logAICall({
                                        route,
                                        model,
                                        latencyMs: latency,
                                        inputTokens: response.usage?.prompt_tokens || 0,
                                        outputTokens: response.usage?.completion_tokens || 0,
                                        success: true,
                                        extra: extraTelemetry
                                });

                                return {
                                        ok: true,
                                        modelUsed: model,
                                        latency,
                                        reply: response.choices?.[0]?.message?.content || ""
                                };

                        } catch (err) {
                                lastError = err;

                                const redacted = String(err?.message || "provider failed")
                                        .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]")
                                        .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
                                        .slice(0, 180);
                                console.warn(`AI attempt failed (model=${model}, try=${attempt})`, redacted);
                                const status = err?.status || err?.statusCode;
                                const missingModel = status === 404 || /model_not_found|does not exist|permission|not have access/i.test(String(err?.message || ""));
                                if (missingModel) break;

                                // retry same model first
                                if (attempt < MAX_RETRIES) continue;

                                // otherwise break to try next model
                                break;
                        }
                }
        }

        // total failure
        logAICall({
                route,
                model: lastModel,
                latencyMs: Date.now() - overallStart,
                inputTokens: 0,
                outputTokens: 0,
                success: false,
                extra: extraTelemetry
        });

        return {
                ok: false,
                error: lastError?.message || "AI provider failed"
        };
}
