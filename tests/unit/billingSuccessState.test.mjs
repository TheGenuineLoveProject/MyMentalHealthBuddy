import { describe, expect, it } from "vitest";
import {
  buildProSuccessState,
  isBillingSuccessSearch,
} from "../../client/src/lib/billingSuccess.js";
import {
  historyKindLabel,
  isInternalHistoryKind,
  visiblePendingSaves,
} from "../../client/src/lib/privateHistoryLabels.js";
import { planFromUserRow } from "../../server/utils/planStatus.mjs";

describe("billing success state", () => {
  it("detects the Stripe return query", () => {
    expect(isBillingSuccessSearch("?billing=success")).toBe(true);
    expect(isBillingSuccessSearch("billing=success")).toBe(true);
    expect(isBillingSuccessSearch("?canceled=true")).toBe(false);
  });

  it("explains trial end, first charge, start-here links, and cancel path", () => {
    const state = buildProSuccessState({
      status: "trialing",
      trialEnd: "2027-01-06T11:44:00.000Z",
    });
    expect(state.title).toMatch(/Pro plan is on/i);
    expect(state.summary).toMatch(/unlimited|daily limit/i);
    expect(state.trialLine).toMatch(/trial ends/i);
    expect(state.chargeLine).toMatch(/first charge/i);
    expect(state.manageLine).toMatch(/Account → Billing → Manage subscription/);
    expect(state.startHere.map((step) => step.href)).toEqual([
      "/chat",
      "/journal",
      "/calming-scenes",
      "/learn",
      "/state",
    ]);
  });
});

describe("save banner labels", () => {
  it("hides internal visit-count keys from users", () => {
    expect(isInternalHistoryKind("account:mmhb_visit_count")).toBe(true);
    expect(visiblePendingSaves([
      ["account:mmhb_visit_count", { body: { operationId: "1" } }],
      ["lumi:memory", { background: true, body: { operationId: "3" } }],
      ["journaling:guided", { body: { operationId: "2" } }],
    ])).toHaveLength(1);
    expect(isInternalHistoryKind("lumi:memory")).toBe(false);
    expect(visiblePendingSaves([["lumi:memory", { body: { operationId: "4" } }]])).toHaveLength(1);
    expect(historyKindLabel("journaling:guided")).toBe("Guided journaling");
    expect(historyKindLabel("account:mmhb_visit_count")).not.toMatch(/mmhb_visit_count/);
  });
});

describe("trialing Pro recognition", () => {
  it("treats a current Pro row as Pro even when the subscriptions table is unused", () => {
    expect(planFromUserRow({
      subscription_status: "pro",
      subscription_expires_at: "2027-01-06T11:44:00.000Z",
    })).toBe("pro");
    expect(planFromUserRow({
      subscription_status: "pro",
      subscription_expires_at: "2020-01-01T00:00:00.000Z",
    })).toBe("free");
  });
});
