import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProCheckoutContext from "../../client/src/components/ProCheckoutContext.jsx";
import {
  authPathWithPlan,
  proTrialContextLine,
  readProPlanFromSearch,
  shouldBlockProCheckout,
  signedOutProLoginPath,
} from "../../client/src/lib/proCheckoutCopy.js";
import { memoryPayloadHasUserContent, shouldPersistMemoryPayload } from "../../client/src/lib/lumiMemoryPersist.js";
import { hasEducationalAck, markEducationalAck, resetEducationalAckCache } from "../../client/src/lib/educationalAckStatus.js";
import { isInternalHistoryKind, visiblePendingSaves } from "../../client/src/lib/privateHistoryLabels.js";
import { allowIntentionalLeave, isIntentionalLeave, resetIntentionalLeave } from "../../client/src/lib/intentionalLeave.js";
import { PRO_MONTHLY_PRICE, PRO_YEARLY_PRICE } from "../../client/src/config/launchFlags.ts";

const pricing = readFileSync("client/src/pages/Pricing.jsx", "utf8");
const login = readFileSync("client/src/pages/Login.jsx", "utf8");
const register = readFileSync("client/src/pages/Register.jsx", "utf8");

function renderContext(search) {
  return renderToStaticMarkup(createElement(ProCheckoutContext, { search }));
}

describe("Pro context on sign-in and sign-up", () => {
  it("renders the trial heading and yearly price when plan=pro", () => {
    const html = renderContext("?plan=pro&interval=yearly");
    expect(html).toContain("Start your 7-day Pro trial");
    expect(html).toContain(`Then $${PRO_YEARLY_PRICE.toFixed(2)}/year, plus any tax. Cancel anytime in Account → Billing.`);
    expect(html).toContain("<h2");
  });

  it("renders the monthly price for plan=pro without yearly interval", () => {
    const html = renderContext("?plan=pro&interval=monthly");
    expect(html).toContain(`Then $${PRO_MONTHLY_PRICE.toFixed(2)}/month`);
  });

  it("is absent when plan=pro is not in the URL", () => {
    expect(renderContext("")).toBe("");
    expect(readProPlanFromSearch("?plan=starter")).toBeNull();
  });

  it("keeps plan and interval when switching between login and register", () => {
    expect(authPathWithPlan("/register", "?plan=pro&interval=yearly")).toBe("/register?plan=pro&interval=yearly");
    expect(authPathWithPlan("/login", "?plan=pro&interval=monthly")).toBe("/login?plan=pro&interval=monthly");
    expect(login).toContain("ProCheckoutContext");
    expect(register).toContain("ProCheckoutContext");
    expect(login).toContain('authPathWithPlan("/register"');
    expect(register).toContain('authPathWithPlan("/login"');
  });
});

describe("renewal consent before signed-out Pro redirect", () => {
  it("blocks checkout navigation until the box is ticked", () => {
    expect(shouldBlockProCheckout("pro", false)).toBe(true);
    expect(shouldBlockProCheckout("pro", true)).toBe(false);
    expect(signedOutProLoginPath("pro", "yearly")).toBe("/login?plan=pro&interval=yearly");
    const consentAt = pricing.indexOf("shouldBlockProCheckout(planId, renewalConsent)");
    const loginAt = pricing.indexOf("signedOutProLoginPath(planId, interval)");
    expect(consentAt).toBeGreaterThan(-1);
    expect(loginAt).toBeGreaterThan(consentAt);
    expect(pricing).not.toMatch(/setRenewalConsent\(true\)/);
  });
});

describe("background save banners and leave-page warnings", () => {
  it("does not treat empty Lumi memory as user-entered content", () => {
    expect(memoryPayloadHasUserContent({ state: { consent: { state: "unset" }, entries: {} } })).toBe(false);
    expect(memoryPayloadHasUserContent({ state: { consent: { state: "granted" }, entries: {} } })).toBe(true);
    expect(shouldPersistMemoryPayload(
      { state: { consent: { state: "unset" }, entries: {} } },
      { state: { consent: { state: "granted" }, entries: { lastSessionAt: { value: "2027-01-01T00:00:00.000Z" } } } },
    )).toBe(true);
    expect(shouldPersistMemoryPayload(
      { state: { consent: { state: "unset" }, entries: {} } },
      null,
    )).toBe(false);
    expect(isInternalHistoryKind("lumi:memory")).toBe(true);
    expect(visiblePendingSaves([["lumi:memory", { body: { operationId: "1" } }]])).toHaveLength(0);
    expect(visiblePendingSaves([["draft:journal", { body: { operationId: "2" } }]])).toHaveLength(1);
  });

  it("lets Stripe checkout and sign-out skip the leave-page prompt", () => {
    resetIntentionalLeave();
    expect(isIntentionalLeave()).toBe(false);
    allowIntentionalLeave();
    expect(isIntentionalLeave()).toBe(true);
    resetIntentionalLeave();
  });

  it("retries a failed educational acknowledgement check instead of caching it", async () => {
    resetEducationalAckCache();
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      if (calls === 1) return { ok: false, json: async () => ({}) };
      return {
        ok: true,
        json: async () => ({ acknowledged: true, noticeVersion: "2026-12-30.1" }),
      };
    };
    expect(await hasEducationalAck({ fetcher })).toBe(false);
    expect(await hasEducationalAck({ fetcher })).toBe(true);
    markEducationalAck(true);
    resetEducationalAckCache();
  });

  it("does not treat a same-account token refresh as a failed acknowledgement check", async () => {
    resetEducationalAckCache();
    const memory = new Map([["mmhb_user", JSON.stringify({ id: "user-1" })], ["mmhb_token", "token-a"]]);
    globalThis.localStorage = {
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
    };
    const fetcher = async () => {
      memory.set("mmhb_token", "token-b");
      return {
        ok: true,
        json: async () => ({ acknowledged: true, noticeVersion: "2026-12-30.1" }),
      };
    };
    expect(await hasEducationalAck({ fetcher })).toBe(true);
    resetEducationalAckCache();
  });

  it("scrolls the login form into view on arrival", () => {
    expect(login).toContain("window.scrollTo(0, 0)");
    expect(login).toContain('data-testid="input-email"');
  });
});

describe("trial price helper", () => {
  it("uses the shared Pro price constants", () => {
    expect(proTrialContextLine("monthly")).toContain(`$${PRO_MONTHLY_PRICE.toFixed(2)}/month`);
    expect(proTrialContextLine("yearly")).toContain(`$${PRO_YEARLY_PRICE.toFixed(2)}/year`);
  });
});
