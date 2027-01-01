import React, { useEffect, useMemo, useState } from "react";
import { sendAIMessage, getAIHistory, clearAIHistory } from "../../lib/aiChat";
import { OfficialLumi } from "@/lumi-registry";
import { detectChatSentiment, aiStateToPose } from "@/lib/buddyEmotion";
import { CRISIS_LANGUAGE_PATTERN } from "@/governance/interactions/CrisisLanguagePattern";
import { deriveGovernance } from "@/governance/interactions/deriveGovernance";
import { buildGovernanceAttrs } from "@/governance/interactions/buildGovernanceAttrs";
import CrisisCtaLinks from "@/components/CrisisCtaLinks.jsx";
import { showsCrisisCtas } from "@/lib/crisisLinks";
import CrisisReplyText from "@/components/CrisisReplyText.jsx";
import CrisisNotice from "@/components/CrisisNotice.jsx";
import { CRISIS_COPY } from "@shared/crisisCopy.mjs";
import AiRateLimitNotice from "@/components/AiRateLimitNotice.jsx";
import { readAiChatLimit, readAiChatQuotaMessage, readAiRateLimit } from "@/lib/aiRateLimit";

// HX-OS Interaction Governance — chat surface is NOT on
// HEALING_FLOW_PROTECTION_RULES.protectedHealingFlows; pinned false to preserve
// historical behavior (escalationRequired stayed false here pre-backport).
const CHAT_IS_HEALING_FLOW = false;

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function AIChatPanel() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rateLimit, setRateLimit] = useState<ReturnType<typeof readAiRateLimit>>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await getAIHistory();
        if (data?.messages) {
          setMessages(data.messages);
        }
      } catch (err) {
        console.error(err);
      }
    })();
  }, []);

  async function handleSend() {
    if (!input.trim() || loading) return;

    const text = input.trim();
    setError("");
    setRateLimit(null);
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);

    try {
      const data = await sendAIMessage(text);
      const crisis = data?.response?.isCrisis === true || data?.outcome === "crisis";
      const burstLimit = crisis ? null : readAiChatLimit(200, data);
      if (burstLimit) {
        setRateLimit(burstLimit);
        return;
      }

      const replyBase =
        data?.response?.reply ||
        data?.reply ||
        data?.message ||
        data?.error ||
        `I'm here, and I couldn't complete a reply just now. Please try again in a moment. ${CRISIS_COPY}`;
      const reply = crisis && !String(replyBase).includes("/crisis")
        ? `${replyBase}\n\nMore resources: /crisis`
        : replyBase;

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: reply }
      ]);
    } catch (err: any) {
      const limited = readAiRateLimit(err);
      const quotaReply = readAiChatQuotaMessage(err?.body);
      if (limited) {
        setRateLimit(limited);
      } else if (quotaReply) {
        setMessages((prev) => [...prev, { role: "assistant", content: quotaReply }]);
      } else {
        setError(
          `I'm having trouble connecting right now. Please try again in a moment. ${CRISIS_COPY} Open crisis resources at /crisis.`
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleClear() {
    try {
      await clearAIHistory();
      setMessages([]);
    } catch (err: any) {
      setError(err?.message || "Failed to clear history.");
    }
  }

  // HX-OS Interaction Governance — Runtime Enforcement (v5.8.119)
  // Per MMHB v7.4 Primary Law: monetization/business actions are prohibited
  // inside regulated healing flows; crisis state must hard-suspend them.
  const crisisDetected = useMemo(() => {
    const haystack = [
      input,
      ...messages
        .filter((m) => m.role === "user")
        .slice(-5)
        .map((m) => m.content),
    ].join(" ");
    return CRISIS_LANGUAGE_PATTERN.test(haystack);
  }, [input, messages]);

  // Vulnerable signal on chat surface = crisisDetected only (no independent
  // emotional-state input on this surface). Passing `vulnerable: false` keeps
  // deriveGovernance's `isVulnerable: crisisDetected || vulnerable` equal to
  // the pre-backport `isVulnerable: crisisDetected`.
  const { overrideState, monetizationGate } = useMemo(
    () =>
      deriveGovernance({
        route: "/chat",
        healingFlow: CHAT_IS_HEALING_FLOW,
        crisisDetected,
        vulnerable: false,
      }),
    [crisisDetected],
  );

  const governanceAttrs = useMemo(
    () =>
      buildGovernanceAttrs({
        surface: "chat",
        healingFlow: CHAT_IS_HEALING_FLOW,
        crisisDetected,
        vulnerable: false,
        overrideState,
        monetizationGate,
      }),
    [crisisDetected, overrideState, monetizationGate],
  );

  return (
    <div
      className="mx-auto max-w-3xl p-6"
      data-testid="ai-chat-panel"
      {...governanceAttrs}
    >
      <nav
        aria-label="Chat navigation"
        className="mb-4 flex flex-wrap items-center gap-3 text-sm"
        data-testid="nav-chat-breadcrumbs"
      >
        <a
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          data-testid="link-back-dashboard"
        >
          <span aria-hidden="true">←</span>
          <span>Back to Dashboard</span>
        </a>
        <span className="mx-1 text-gray-300" aria-hidden="true">·</span>
        <a href="/" className="text-gray-600 hover:underline" data-testid="link-chat-home">Home</a>
        <a href="/journal" className="text-gray-600 hover:underline" data-testid="link-chat-journal">Journal</a>
        <a href="/mood" className="text-gray-600 hover:underline" data-testid="link-chat-mood">Mood</a>
        <a
          href="/crisis"
          className="ml-auto inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          data-testid="link-chat-crisis"
        >
          Crisis Support
        </a>
      </nav>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">AI Companion</h1>
        <button
          onClick={handleClear}
          className="rounded-md border px-3 py-2 text-sm"
          type="button"
        >
          Clear history
        </button>
      </div>

      <div className="mb-4 rounded-xl border p-4 text-sm text-gray-600">
        Not a substitute for professional care.
        <CrisisNotice />
      </div>

      <div className="mb-4 min-h-[420px] rounded-xl border p-4">
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div
              key={`${m.role}-${i}`}
              className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {m.role === "assistant" && (() => {
                // Part 4 spec: per-bubble sentiment → colorMode + state.
                // Crisis short-circuits via detectChatSentiment.
                const s = detectChatSentiment(m.content);
                // First *assistant* turn (not first message — users often go
                // first) = greeting → waving pose; subsequent assistant turns
                // = listening pose (active-listener default for chat).
                const assistantTurnIdx = messages
                  .slice(0, i + 1)
                  .filter((mm) => mm.role === "assistant").length - 1;
                const aiState = assistantTurnIdx === 0 ? "greeting" : "listening";
                const pose = s.pose ?? aiStateToPose(aiState);
                return (
                  <div style={{ flexShrink: 0, alignSelf: "flex-start" }}>
                    <OfficialLumi
                      variant="LUMI_COMPANION"
                      scene="chat-assistant-message"
                      position="inline"
                      widthPx={32}
                      heightPx={32}
                      decorative={false}
                      motion="soft"
                      data-testid={`img-chat-assistant-${i}`}
                    />
                  </div>
                );
              })()}
              <div
                className={`rounded-xl p-3 max-w-[85%] ${
                  m.role === "user"
                    ? "bg-blue-50 text-blue-900"
                    : "bg-gray-50 text-gray-900"
                }`}
              >
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide">
                  {m.role === "user" ? "You" : "Companion"}
                </div>
                {m.role === "assistant" ? <CrisisReplyText text={m.content} /> : <div className="whitespace-pre-wrap">{m.content}</div>}
                {m.role === "assistant" && showsCrisisCtas(m.content) ? <CrisisCtaLinks className="mt-2" /> : null}
                {m.role === "assistant" && String(m.content).includes("/crisis") ? (
                  <a href="/crisis" className="mt-2 inline-block font-semibold text-rose-700 underline" data-testid="link-chat-failure-crisis">
                    Open crisis resources
                  </a>
                ) : null}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3 justify-start">
              <div style={{ flexShrink: 0, alignSelf: "flex-start" }}>
                {/* Part 4 spec: AI typing → pose="thinking". State stays
                    "anxious" so lumi-breathe motion still plays during wait. */}
                <OfficialLumi
                  variant="LUMI_COMPANION"
                  scene="chat-assistant-typing"
                  position="inline"
                  widthPx={32}
                  heightPx={32}
                  decorative={false}
                  motion="soft"
                  data-testid="img-chat-assistant-typing"
                />
              </div>
              <div className="rounded-xl bg-gray-50 p-3 text-sm text-gray-500">
                Companion is thinking...
              </div>
            </div>
          )}
        </div>
      </div>

      {rateLimit ? (
        <AiRateLimitNotice {...rateLimit} />
      ) : error ? (
        <div className="mb-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
          {showsCrisisCtas(error) ? <CrisisCtaLinks className="mt-2" /> : null}
        </div>
      ) : null}

      <div className="flex gap-3">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="What feels most present right now?"
          className="min-h-[96px] flex-1 rounded-xl border p-3"
        />
        <button
          onClick={handleSend}
          disabled={loading}
          className="rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50"
          type="button"
        >
          Send
        </button>
      </div>
    </div>
  );
}
