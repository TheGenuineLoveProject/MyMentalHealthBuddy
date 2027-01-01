/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_CHAT_BURST_BODY, AI_RATE_LIMIT_BODY, AI_RATE_LIMIT_CRISIS_LINE } from "../../shared/aiRateLimit.mjs";

const sendAIMessage = vi.hoisted(() => vi.fn());
const getAIHistory = vi.hoisted(() => vi.fn());

const apiRequest = vi.hoisted(() => vi.fn());

vi.mock("@/lib/queryClient", () => ({
  apiRequest,
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/lib/queryClient.js", () => ({
  apiRequest,
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/hooks/usePrivateFormState", () => ({
  usePrivateFormState: () => React.useState,
}));
vi.mock("@/hooks/usePrivateHistory", () => ({
  usePrivateHistory: () => ({ pending: null, value: null, save: vi.fn() }),
  useUnsavedPrivateWarning: () => {},
}));
vi.mock("../../client/src/hooks/usePrivateHistory", () => ({
  usePrivateHistory: () => ({ pending: null, value: null, save: vi.fn() }),
  useUnsavedPrivateWarning: () => {},
}));

vi.mock("@/lumi-registry", () => ({
  OfficialLumi: () => null,
}));
vi.mock("@/components/avatar/BuddyPanel", () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock("@/components/FeedbackPrompt", () => ({
  default: () => null,
}));
vi.mock("../../client/src/components/UpsellModal", () => ({
  default: () => null,
}));
vi.mock("@/lib/csrf", () => ({
  csrfHeaders: async () => ({}),
}));
vi.mock("@/lib/api", () => ({
  getAuthToken: () => null,
}));
vi.mock("../../client/src/lib/aiChat", () => ({
  sendAIMessage,
  getAIHistory,
  clearAIHistory: vi.fn(),
}));
vi.mock("../../client/src/lib/aiChat.ts", () => ({
  sendAIMessage,
  getAIHistory,
  clearAIHistory: vi.fn(),
}));

import { readAiChatLimit, readAiChatQuotaMessage, readAiChatQuotaNotice, readAiChatQuotaReply, readAiRateLimit } from "../../client/src/lib/aiRateLimit.js";
import AiRateLimitNotice from "../../client/src/components/AiRateLimitNotice.jsx";
import Reflection from "../../client/src/pages/Reflection.jsx";
import AIChatPanel from "../../client/src/components/chat/AIChatPanel.tsx";
import Start from "../../client/src/pages/Start.tsx";
import AICompanion from "../../client/src/components/AICompanion.jsx";
import JournalAI from "../../client/src/components/wellness/JournalAI.jsx";
import { guestLimitDenial } from "../../server/utils/chatQuota.mjs";

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
    HTMLDialogElement.prototype.close = function close() { this.open = false; };
  }
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  apiRequest.mockReset();
  sendAIMessage.mockReset();
  getAIHistory.mockReset();
  getAIHistory.mockResolvedValue({ messages: [] });
  sendAIMessage.mockResolvedValue(AI_CHAT_BURST_BODY);
  apiRequest.mockImplementation(async (method, url) => {
    if (method === "GET") return [];
    if (url === "/api/reflection/prompt") {
      const error = new Error(`429: ${JSON.stringify(AI_RATE_LIMIT_BODY)}`);
      error.status = 429;
      error.body = AI_RATE_LIMIT_BODY;
      throw error;
    }
    return {};
  });
});

afterEach(() => {
  cleanup();
});

describe("AI 429 crisis notice", () => {
  it("renders the crisis line and /crisis link", () => {
    render(
      <AiRateLimitNotice
        message={AI_RATE_LIMIT_BODY.message}
        crisisLine={AI_RATE_LIMIT_BODY.crisisLine}
        resourcesUrl={AI_RATE_LIMIT_BODY.resourcesUrl}
      />,
    );
    expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
  });

  it("renders tappable tel and sms links for the crisis numbers", () => {
    render(
      <AiRateLimitNotice
        message={AI_RATE_LIMIT_BODY.message}
        crisisLine={AI_RATE_LIMIT_BODY.crisisLine}
        resourcesUrl={AI_RATE_LIMIT_BODY.resourcesUrl}
      />,
    );
    const hrefs = [...screen.getByTestId("ai-rate-limit-notice").querySelectorAll("a")]
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toContain("tel:988");
    expect(hrefs).toContain("tel:911");
    expect(hrefs).toContain("sms:741741?&body=HOME");
    expect(hrefs).toContain("sms:838255");
    expect(hrefs).toContain("sms:988?&body=AYUDA");
  });

  it("shows the crisis line on Daily Reflection after a 429", async () => {
    renderWithQuery(<Reflection />);
    fireEvent.click(screen.getByTestId("button-get-ai-prompt"));
    await waitFor(() => {
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain("988");
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    });
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
  });

  it("does not treat a daily chat quota denial as the minute rate limit", () => {
    const quota = {
      ok: false,
      error: "guest_limit",
      reply: "You've reached today's free guest limit. Create a free account to keep chatting.",
      limit: 3,
      crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
      resourcesUrl: "/crisis",
    };
    expect(readAiChatLimit(429, quota)).toBeNull();
    expect(readAiRateLimit({ status: 429, body: quota })).toBeNull();
    expect(readAiChatQuotaReply(quota)).toContain("guest limit");
    expect(readAiChatQuotaReply(quota)).not.toContain("minute");
    expect(readAiChatQuotaMessage(quota)).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    expect(readAiChatQuotaMessage(quota)).toContain("/crisis");
    expect(readAiChatQuotaNotice(guestLimitDenial(3))).toEqual({
      message: guestLimitDenial(3).reply,
      crisisLine: AI_RATE_LIMIT_CRISIS_LINE,
      resourcesUrl: "/crisis",
    });
    expect(readAiChatLimit(429, AI_RATE_LIMIT_BODY)?.crisisLine).toBe(AI_RATE_LIMIT_CRISIS_LINE);
  });

  it("shows the quota reply and crisis fields on /start, AICompanion, and wellness JournalAI", async () => {
    const quota = guestLimitDenial(3);
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes("/api/ai/chat")) {
        return {
          ok: false,
          status: 429,
          json: async () => quota,
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
    apiRequest.mockResolvedValue(quota);

    const start = render(<Start />);
    fireEvent.click(screen.getByTestId("button-tool-calm"));
    await waitFor(() => {
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(quota.reply);
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    });
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
    start.unmount();

    renderWithQuery(<AICompanion />);
    fireEvent.click(screen.getByTestId("button-open-companion"));
    fireEvent.change(screen.getByTestId("input-message"), { target: { value: "I had a quiet morning" } });
    fireEvent.click(screen.getByTestId("button-send"));
    await waitFor(() => {
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(quota.reply);
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    }, { timeout: 4000 });
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
    cleanup();

    renderWithQuery(<JournalAI />);
    fireEvent.change(screen.getByTestId("ai-input"), { target: { value: "I had a quiet morning" } });
    fireEvent.click(screen.getByTestId("submit-ai"));
    await waitFor(() => {
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(quota.reply);
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    });
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
    vi.unstubAllGlobals();
  });

  it("shows the crisis line on chat after a deferred burst fallback", async () => {
    render(<AIChatPanel />);
    fireEvent.change(screen.getByPlaceholderText("What feels most present right now?"), {
      target: { value: "I had a quiet morning" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(screen.getByTestId("ai-rate-limit-notice").textContent).toContain(AI_RATE_LIMIT_CRISIS_LINE);
    });
    expect(screen.getByTestId("link-ai-rate-limit-crisis").getAttribute("href")).toBe("/crisis");
  });
});
