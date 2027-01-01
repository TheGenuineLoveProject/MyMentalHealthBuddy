/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({ billingFlag: null }));
const apiRequest = vi.hoisted(() => vi.fn());

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    billingFlag: authState.billingFlag,
    user: { id: "user-test" },
    isPro: authState.billingFlag === "past_due",
    subscriptionStatus: authState.billingFlag === "past_due" ? "pro" : "free",
  }),
  AuthProvider: ({ children }) => children,
}));

vi.mock("@/context/AuthContext.jsx", () => ({
  useAuth: () => ({
    billingFlag: authState.billingFlag,
    user: { id: "user-test" },
    isPro: authState.billingFlag === "past_due",
    subscriptionStatus: authState.billingFlag === "past_due" ? "pro" : "free",
  }),
  AuthProvider: ({ children }) => children,
}));

vi.mock("@/lib/queryClient", () => ({
  apiRequest,
  queryClient: { invalidateQueries: vi.fn() },
}));

vi.mock("@/lib/intentionalLeave", () => ({
  allowIntentionalLeave: vi.fn(),
}));

vi.mock("@/components/SEO", () => ({ default: () => null }));
vi.mock("@/components/ChatAiNotice.jsx", () => ({ default: () => null }));
vi.mock("@/components/chat/AIChatPanel", () => ({
  default: () => <div>Chat panel</div>,
}));
vi.mock("@/lumi-registry", () => ({
  OfficialLumi: () => null,
}));
vi.mock("@/components/wellness/WellnessPageShell", () => ({
  WellnessPageShell: ({ children }) => <div>{children}</div>,
}));
vi.mock("@/components/JournalSharingOptions.jsx", () => ({ default: () => null }));
vi.mock("@/components/JournalAI", () => ({ default: () => null }));
vi.mock("@/components/DataExportButton", () => ({ default: () => null }));
vi.mock("@/components/ReflectionCardExport", () => ({ default: () => null }));
vi.mock("@/hooks/usePrivateFormState", () => ({
  usePrivateFormState: () => React.useState,
}));
vi.mock("@/hooks/usePrivateHistory", () => ({
  usePrivateHistory: () => ({ pending: null, value: null, save: vi.fn() }),
  useUnsavedPrivateWarning: () => {},
}));
vi.mock("@/context/GamificationContext.jsx", () => ({
  useGamification: () => ({ awardXp: vi.fn() }),
  GamificationProvider: ({ children }) => children,
}));
vi.mock("@/context/GamificationContext", () => ({
  useGamification: () => ({ awardXp: vi.fn() }),
  GamificationProvider: ({ children }) => children,
}));

import PastDueNotice from "../../client/src/components/billing/PastDueNotice.jsx";
import AIChatPage from "../../client/src/pages/AIChatPage.tsx";
import JournalPage from "../../client/src/pages/JournalPage.jsx";

const NOTICE = "Your last payment didn't go through. Update your card to keep Pro.";

function renderWithQuery(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  authState.billingFlag = null;
  apiRequest.mockReset();
  apiRequest.mockResolvedValue({ url: "https://billing.example.test/portal" });
  vi.stubGlobal("location", { href: "http://localhost/account/billing" });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PastDueNotice", () => {
  it("renders for past_due and not for null or active", () => {
    authState.billingFlag = "past_due";
    const { rerender } = render(<PastDueNotice />);
    expect(screen.getByRole("status").textContent).toContain(NOTICE);
    expect(screen.getByRole("button", { name: "Update card" })).toBeTruthy();

    authState.billingFlag = null;
    rerender(<PastDueNotice />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();

    authState.billingFlag = "active";
    rerender(<PastDueNotice />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("opens the existing Stripe billing portal from Update card", async () => {
    authState.billingFlag = "past_due";
    render(<PastDueNotice />);
    fireEvent.click(screen.getByRole("button", { name: "Update card" }));
    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith("POST", "/api/billing/portal");
      expect(window.location.href).toBe("https://billing.example.test/portal");
    });
  });

  it("does not render on the chat or journal pages", () => {
    authState.billingFlag = "past_due";

    const chat = render(<AIChatPage />);
    expect(screen.queryByTestId("past-due-notice")).toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
    chat.unmount();

    renderWithQuery(<JournalPage />);
    expect(screen.queryByTestId("past-due-notice")).toBeNull();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});
