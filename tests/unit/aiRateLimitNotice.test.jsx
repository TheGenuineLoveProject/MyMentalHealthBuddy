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

import { readAiChatLimit, readAiChatQuotaMessage, readAiChatQuotaReply, readAiRateLimit } from "../../client/src/lib/aiRateLimit.js";
import AiRateLimitNotice from "../../client/src/components/AiRateLimitNotice.jsx";
import Reflection from "../../client/src/pages/Reflection.jsx";
import AIChatPanel from "../../client/src/components/chat/AIChatPanel.tsx";

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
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
    expect(readAiChatLimit(429, AI_RATE_LIMIT_BODY)?.crisisLine).toBe(AI_RATE_LIMIT_CRISIS_LINE);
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
