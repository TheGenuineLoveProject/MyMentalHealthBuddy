import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProCheckoutContext from "../../client/src/components/ProCheckoutContext.jsx";
import {
  authPathWithPlan,
  isReturningProSubscriber,
  proTrialContextHeading,
  proTrialContextLine,
  readProPlanFromSearch,
  shouldBlockProCheckout,
  signedOutProLoginPath,
} from "../../client/src/lib/proCheckoutCopy.js";
import { memoryPayloadHasUserContent, shouldPersistMemoryPayload } from "../../client/src/lib/lumiMemoryPersist.js";
import { hasEducationalAck, markEducationalAck, resetEducationalAckCache } from "../../client/src/lib/educationalAckStatus.js";
import { isInternalHistoryKind, visiblePendingSaves } from "../../client/src/lib/privateHistoryLabels.js";
import { createPrivateHistoryClient, PrivateHistoryError } from "../../client/src/lib/privateHistoryClient.js";
import { allowIntentionalLeave, isIntentionalLeave, resetIntentionalLeave } from "../../client/src/lib/intentionalLeave.js";
import { pricingHeroScrollBehavior } from "../../client/src/lib/pricingHeroScroll.js";
import { PRO_MONTHLY_PRICE, PRO_YEARLY_PRICE } from "../../client/src/config/launchFlags.ts";

const pricing = readFileSync("client/src/pages/Pricing.jsx", "utf8");
const login = readFileSync("client/src/pages/Login.jsx", "utf8");
const register = readFileSync("client/src/pages/Register.jsx", "utf8");
const memoryStore = readFileSync("client/src/lumi-memory/state/memoryStore.ts", "utf8");
const billing = readFileSync("server/routes/billing.mjs", "utf8");

function renderContext(search, props = {}) {
  return renderToStaticMarkup(createElement(ProCheckoutContext, { search, trialDays: 7, ...props }));
}

function historyFixture() {
  const shared = new Map();
  const documents = new Map();
  const owner = "a02915fe-d966-47bb-83c2-ae9b64701dca";
  let rejectWrites = null;
  const request = async (method, url, body) => {
    if (url.includes("?offset=")) return { ok: true, items: [...documents.values()], nextOffset: null };
    const kind = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
    if (method === "GET") return { ok: true, item: documents.get(kind) || null };
    if (rejectWrites) throw rejectWrites;
    const current = documents.get(kind);
    const item = {
      id: current?.id || crypto.randomUUID(),
      user_id: owner,
      tool_kind: kind,
      payload: method === "DELETE" ? null : structuredClone(body.payload),
      deleted_at: method === "DELETE" ? new Date().toISOString() : null,
      revision: (current?.revision || 0) + 1,
      updated_at: new Date().toISOString(),
    };
    documents.set(kind, item);
    return { ok: true, operationId: body.operationId, item };
  };
  const client = createPrivateHistoryClient({
    owner,
    generation: 1,
    currentGeneration: () => 1,
    request,
    storage: {
      getItem: (key) => shared.get(key) ?? null,
      setItem: (key, value) => shared.set(key, value),
      removeItem: (key) => shared.delete(key),
      listKeys: (prefix) => [...shared.keys()].filter((key) => key.startsWith(prefix)),
    },
  });
  return {
    client,
    failWrites(error) { rejectWrites = error; },
    allowWrites() { rejectWrites = null; },
  };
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

  it("uses the live trial length and drops trial wording when no trial is offered", () => {
    expect(proTrialContextHeading(14)).toBe("Start your 14-day Pro trial");
    expect(proTrialContextHeading(0)).toBe("Continue to MMHB Pro");
    expect(proTrialContextHeading(null)).toBe("MMHB Pro");
    expect(proTrialContextLine("monthly", null)).toBe(`$${PRO_MONTHLY_PRICE.toFixed(2)}/month, plus any tax. Cancel anytime in Account → Billing.`);
    expect(renderContext("?plan=pro&interval=monthly", { trialDays: 0 })).toContain("Continue to MMHB Pro");
    expect(renderContext("?plan=pro&interval=monthly", { trialDays: 0 })).toContain(`$${PRO_MONTHLY_PRICE.toFixed(2)}/month, plus any tax.`);
    expect(renderContext("?plan=pro&interval=monthly", { trialDays: 0 })).not.toContain("Then $");
  });

  it("does not promise a trial to returning subscribers", () => {
    expect(isReturningProSubscriber({ subscriptionStatus: "free", subscriptionExpiresAt: "2026-12-01T00:00:00.000Z" })).toBe(true);
    expect(isReturningProSubscriber({ subscriptionStatus: "pro" })).toBe(true);
    expect(isReturningProSubscriber({ subscriptionStatus: "free" })).toBe(false);
    expect(proTrialContextHeading(7, true)).toBe("Continue to MMHB Pro");
    const html = renderContext("?plan=pro&interval=yearly", { returning: true });
    expect(html).toContain("Continue to MMHB Pro");
    expect(html).toContain(`$${PRO_YEARLY_PRICE.toFixed(2)}/year, plus any tax.`);
    expect(html).not.toContain("7-day");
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
    expect(isInternalHistoryKind("lumi:memory")).toBe(false);
    expect(visiblePendingSaves([["lumi:memory", { background: true, body: { operationId: "1" } }]])).toHaveLength(0);
    expect(visiblePendingSaves([["lumi:memory", { body: { operationId: "1" } }]])).toHaveLength(1);
    expect(visiblePendingSaves([["draft:journal", { body: { operationId: "2" } }]])).toHaveLength(1);
    expect(memoryStore).toContain("{ background: unchanged }");
    expect(memoryStore).toContain("equalJson(existing, payload)");
    expect(memoryStore).toContain("persistQueue");
    expect(memoryStore).toContain("persistStillCurrent");
    expect(memoryStore).toContain("deferredEpoch !== persistEpoch");
    expect(memoryStore).toContain("if (!(await hasEducationalAck())) return;");
    expect(memoryStore).toContain("const client = accountMemory");
    expect(memoryStore).toContain("deferredRaw = null");
  });

  it("lets a newer memory write replace a stale blocked background record", async () => {
    const fixture = historyFixture();
    await fixture.client.initialize();
    fixture.failWrites(new PrivateHistoryError("Acknowledge the educational notice first.", "EDUCATIONAL_ACK_REQUIRED"));
    await expect(fixture.client.write("lumi:memory", { entries: { note: "first" } }, "PUT", undefined, { background: true }))
      .rejects.toMatchObject({ code: "EDUCATIONAL_ACK_REQUIRED" });
    expect(fixture.client.pending).toHaveLength(0);

    fixture.failWrites(new PrivateHistoryError("offline", "NETWORK"));
    await expect(fixture.client.write("lumi:memory", { entries: { note: "blocked" } }, "PUT", undefined, { background: true }))
      .rejects.toMatchObject({ code: "NETWORK" });
    expect(fixture.client.pending).toHaveLength(1);
    expect(fixture.client.pending[0][1].background).toBe(true);

    fixture.allowWrites();
    const receipt = await fixture.client.write("lumi:memory", { entries: { note: "later" } }, "PUT", undefined, { background: false });
    expect(receipt.payload.entries.note).toBe("later");
    expect(fixture.client.pending).toHaveLength(0);
  });

  it("shows a failed user memory save and keeps untagged legacy Lumi receipts visible", async () => {
    const fixture = historyFixture();
    await fixture.client.initialize();
    fixture.failWrites(new PrivateHistoryError("offline", "NETWORK"));
    await expect(fixture.client.write("lumi:memory", { entries: { note: "changed" } }, "PUT", undefined, { background: false }))
      .rejects.toMatchObject({ code: "NETWORK" });
    expect(visiblePendingSaves(fixture.client.pending)).toHaveLength(1);

    const shared = new Map();
    const owner = "a02915fe-d966-47bb-83c2-ae9b64701dca";
    const operationId = "c02915fe-d966-47bb-83c2-ae9b64701dca";
    shared.set(`private-history:pending:v1:${owner}:${operationId}`, JSON.stringify({
      kind: "lumi:memory",
      method: "PUT",
      body: { operationId, expectedRevision: 0, payload: { entries: { note: "legacy" } } },
      createdAt: Date.now(),
    }));
    const legacy = createPrivateHistoryClient({
      owner,
      generation: 1,
      currentGeneration: () => 1,
      request: async () => ({ ok: true, items: [], nextOffset: null, item: null }),
      storage: {
        getItem: (key) => shared.get(key) ?? null,
        setItem: (key, value) => shared.set(key, value),
        removeItem: (key) => shared.delete(key),
        listKeys: (prefix) => [...shared.keys()].filter((key) => key.startsWith(prefix)),
      },
    });
    await legacy.initialize();
    expect(legacy.pending[0][1].background).toBe(false);
    expect(visiblePendingSaves(legacy.pending)).toHaveLength(1);
  });

  it("lets Stripe checkout and sign-out skip the leave-page prompt", () => {
    resetIntentionalLeave();
    expect(isIntentionalLeave()).toBe(false);
    allowIntentionalLeave();
    expect(isIntentionalLeave()).toBe(true);
    resetIntentionalLeave();
    expect(isIntentionalLeave()).toBe(false);
    const leave = readFileSync("client/src/lib/intentionalLeave.js", "utf8");
    expect(leave).toContain("setTimeout");
    expect(leave).not.toContain("2000");
    expect(leave).toContain("visibilitychange");
    expect(leave).toContain("pageshow");
  });

  it("rechecks an unacknowledged notice so another tab can unblock memory writes", async () => {
    resetEducationalAckCache();
    let acknowledged = false;
    const fetcher = async () => ({
      ok: true,
      json: async () => ({ acknowledged, noticeVersion: "2026-12-30.1" }),
    });
    expect(await hasEducationalAck({ fetcher })).toBe(false);
    acknowledged = true;
    expect(await hasEducationalAck({ fetcher })).toBe(true);
    resetEducationalAckCache();
  });

  it("does not let a stale negative acknowledgement response undo a confirmed acknowledgement", async () => {
    resetEducationalAckCache();
    let release;
    const started = new Promise((resolve) => { release = resolve; });
    let finish;
    const fetcher = () => new Promise((resolve) => {
      release();
      finish = () => resolve({
        ok: true,
        json: async () => ({ acknowledged: false, noticeVersion: "2026-12-30.1" }),
      });
    });
    const pendingCheck = hasEducationalAck({ fetcher });
    await started;
    markEducationalAck(true);
    finish();
    expect(await pendingCheck).toBe(true);
    expect(await hasEducationalAck({ fetcher: async () => ({ ok: true, json: async () => ({ acknowledged: false }) }) })).toBe(true);
    resetEducationalAckCache();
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

  it("scrolls the login form into view on arrival without moving focus", () => {
    expect(login).toContain("window.scrollTo(0, 0)");
    const layout = login.slice(login.indexOf("useLayoutEffect"), login.indexOf("if (isLoading"));
    expect(layout).toContain("window.scrollTo(0, 0)");
    expect(layout).not.toContain(".focus(");
  });
});

describe("trial price helper", () => {
  it("uses the shared Pro price constants", () => {
    expect(proTrialContextLine("monthly")).toContain(`$${PRO_MONTHLY_PRICE.toFixed(2)}/month`);
    expect(proTrialContextLine("yearly")).toContain(`$${PRO_YEARLY_PRICE.toFixed(2)}/year`);
  });
});

describe("pricing hero shortcut motion", () => {
  it("uses instant scrolling when the visitor prefers reduced motion", () => {
    expect(pricingHeroScrollBehavior(() => ({ matches: true }))).toBe("auto");
    expect(pricingHeroScrollBehavior(() => ({ matches: false }))).toBe("smooth");
    expect(pricing).toContain("pricingHeroScrollBehavior()");
    expect(pricing).toContain('scrollIntoView({ behavior, block: "center" })');
    expect(pricing).toContain("See the Pro trial");
    expect(pricing).toContain("shouldBlockProCheckout(planId, renewalConsent)");
    const checkout = billing.slice(billing.indexOf('router.post("/checkout"'), billing.indexOf('router.post("/portal"'));
    expect(checkout).toContain("listCustomerSubscriptions");
    const helper = billing.slice(billing.indexOf("const listCustomerSubscriptions"), billing.indexOf("if (checkoutMode === \"subscription\")"));
    expect(helper.match(/stripe\.subscriptions\.list/g) || []).toHaveLength(1);
  });
});
