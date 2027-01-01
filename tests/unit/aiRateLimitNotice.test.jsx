/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_RATE_LIMIT_BODY, AI_RATE_LIMIT_CRISIS_LINE } from "../../shared/aiRateLimit.mjs";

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

import AiRateLimitNotice from "../../client/src/components/AiRateLimitNotice.jsx";
import Reflection from "../../client/src/pages/Reflection.jsx";

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  apiRequest.mockReset();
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
});
