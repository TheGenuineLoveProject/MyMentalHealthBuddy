/**
 * @vitest-environment jsdom
 *
 * Behavioral guards for Lumi memory and private-history saves.
 * These tests drive the real provider, client, memory store, and banner.
 */
import React, { useEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrivateHistoryProvider, useOptionalPrivateHistoryClient } from "../../client/src/context/PrivateHistoryContext.jsx";
import { advanceSessionGeneration, sessionGeneration } from "../../client/src/lib/browserSession.js";
import { markEducationalAck, resetEducationalAckCache } from "../../client/src/lib/educationalAckStatus.js";
import { EDUCATIONAL_NOTICE_VERSION } from "../../shared/educationalNotice.mjs";
import { resetMemory, setConsent, writeMemory } from "../../client/src/lumi-memory/runtime/memoryRouter.ts";
import { CONSENT_POLICY_VERSION } from "../../client/src/lumi-memory/safety/memoryConsentRules.ts";

const OWNER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OWNER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fakeJwt(owner) {
  const payload = btoa(JSON.stringify({ id: owner })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `hdr.${payload}.sig`;
}
const TOKEN_A = fakeJwt(OWNER_A);
const TOKEN_B = fakeJwt(OWNER_B);
const ITEM_A = "11111111-1111-4111-8111-111111111111";
const ITEM_B = "22222222-2222-4222-8222-222222222222";
const STALE_OP = "33333333-3333-4333-8333-333333333333";
const MISSING_OP = "44444444-4444-4444-8444-444444444444";

const auth = vi.hoisted(() => ({
  user: null,
  isLoading: false,
}));

vi.mock("../../client/src/context/AuthContext.jsx", () => ({
  useAuth: () => auth,
}));

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function createFakeApi() {
  const tokens = new Map([
    [TOKEN_A, OWNER_A],
    [TOKEN_B, OWNER_B],
  ]);
  const documents = new Map();
  const calls = [];
  const holds = [];
  let holdWrites = false;
  let holdCsrf = false;
  let failWrites = null;
  let acknowledged = true;
  let cookieOwner = null;
  let nextItem = 1;

  const docKey = (owner, kind) => `${owner}:${kind}`;

  function ownerFrom(headers) {
    const raw = headers?.Authorization || headers?.authorization || "";
    const token = raw.startsWith("Bearer ") ? raw.slice(7) : "";
    if (token) return tokens.get(token) || null;
    return cookieOwner;
  }

  function releaseHolds() {
    holdWrites = false;
    holdCsrf = false;
    while (holds.length) holds.shift()();
  }

  async function fetchImpl(input, init = {}) {
    const url = String(input);
    const method = String(init.method || "GET").toUpperCase();
    const headers = init.headers || {};
    const body = init.body ? JSON.parse(init.body) : undefined;
    const owner = ownerFrom(headers);
    const call = {
      method,
      url,
      headers: { ...headers },
      body,
      owner,
      cookieOnly: !headers.Authorization && !headers.authorization,
    };
    calls.push(call);

    if (url === "/api/educational-ack") {
      return jsonResponse(200, { acknowledged, noticeVersion: EDUCATIONAL_NOTICE_VERSION });
    }
    if (url === "/api/auth/user") {
      return cookieOwner ? jsonResponse(200, { id: cookieOwner }) : jsonResponse(401, { ok: false });
    }
    if (url === "/api/session-boundary/csrf-token") {
      if (holdCsrf) await new Promise((resolve) => holds.push(resolve));
      return jsonResponse(200, { ok: true, csrfToken: "c".repeat(32) });
    }
    if (!owner) return jsonResponse(401, { ok: false, error: "Authentication required" });

    if (url.startsWith("/api/private-history?offset=")) {
      const items = [...documents.entries()]
        .filter(([key]) => key.startsWith(`${owner}:`))
        .map(([, item]) => item);
      return jsonResponse(200, { ok: true, items, nextOffset: null });
    }

    const kind = decodeURIComponent(url.slice("/api/private-history/".length));
    if (method === "GET") {
      return jsonResponse(200, { ok: true, item: documents.get(docKey(owner, kind)) || null });
    }

    if (holdWrites) {
      await new Promise((resolve) => holds.push(resolve));
    }
    if (failWrites) {
      const error = failWrites;
      return jsonResponse(error.status || 503, {
        ok: false,
        code: error.code,
        error: error.message,
        message: error.message,
      });
    }

    const current = documents.get(docKey(owner, kind));
    const item = {
      id: current?.id || (owner === OWNER_A ? ITEM_A : owner === OWNER_B ? ITEM_B : `55555555-5555-4555-8555-${String(nextItem++).padStart(12, "0")}`),
      user_id: owner,
      tool_kind: kind,
      payload: method === "DELETE" ? null : structuredClone(body.payload),
      deleted_at: method === "DELETE" ? new Date().toISOString() : null,
      revision: (current?.revision || 0) + 1,
      updated_at: new Date().toISOString(),
    };
    documents.set(docKey(owner, kind), item);
    return jsonResponse(200, { ok: true, operationId: body.operationId, item });
  }

  return {
    calls,
    documents,
    fetchImpl,
    setCookieOwner(owner) { cookieOwner = owner; },
    setAcknowledged(value) { acknowledged = value; },
    failWrites(error) { failWrites = error; },
    allowWrites() { failWrites = null; },
    holdWrites() { holdWrites = true; },
    holdCsrf() { holdCsrf = true; },
    releaseHolds,
    pendingHolds: () => holds.length,
    writesFor(owner) {
      return calls.filter((call) => call.owner === owner && (call.method === "PUT" || call.method === "DELETE"));
    },
    cookieOnlyWrites() {
      return calls.filter((call) => call.cookieOnly && (call.method === "PUT" || call.method === "DELETE" || call.url.includes("csrf-token")));
    },
    memoryDoc(owner) {
      return documents.get(docKey(owner, "lumi:memory")) || null;
    },
  };
}

function pendingKeys(owner) {
  const prefix = `private-history:pending:v1:${owner}:`;
  const keys = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

function Consumer({ onClient }) {
  const client = useOptionalPrivateHistoryClient();
  useEffect(() => { onClient?.(client); }, [client, onClient]);
  return <p>history consumer ready</p>;
}

function renderHistory(onClient) {
  return render(
    <PrivateHistoryProvider>
      <Consumer onClient={onClient} />
    </PrivateHistoryProvider>,
  );
}

async function waitUntilReady() {
  await screen.findByText("history consumer ready");
  await waitFor(() => {
    expect(screen.queryByText("Loading your account history…")).toBeNull();
  });
}

function signIn(owner, token) {
  window.localStorage.setItem("mmhb_token", token);
  window.localStorage.setItem("mmhb_user", JSON.stringify({ id: owner }));
  auth.user = { id: owner };
  auth.isLoading = false;
}

function signOutLocal() {
  auth.user = null;
  auth.isLoading = false;
  window.localStorage.removeItem("mmhb_token");
  window.localStorage.removeItem("mmhb_user");
  advanceSessionGeneration();
  resetEducationalAckCache();
}

describe("Lumi memory-save behavioral guards", () => {
  let api;
  let clientRef;

  beforeEach(() => {
    window.innerWidth = 375;
    window.localStorage.clear();
    resetEducationalAckCache();
    auth.user = null;
    auth.isLoading = false;
    api = createFakeApi();
    clientRef = { current: null };
    vi.stubGlobal("fetch", api.fetchImpl);
  });

  afterEach(() => {
    cleanup();
    api.releaseHolds();
    resetEducationalAckCache();
    vi.unstubAllGlobals();
  });

  async function mountSignedIn(owner = OWNER_A, token = TOKEN_A) {
    signIn(owner, token);
    api.setCookieOwner(owner);
    const view = renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.ready).toBe(true));
    return view;
  }

  it("(a) hides a failed Lumi background write and shows a failed user write of the same kind", async () => {
    await mountSignedIn();
    api.failWrites({ code: "NETWORK", message: "offline", status: 503 });

    await expect(clientRef.current.write(
      "lumi:memory",
      { state: { consent: { state: "granted", policyVersion: CONSENT_POLICY_VERSION }, entries: {} } },
      "PUT",
      undefined,
      { background: true },
    )).rejects.toMatchObject({ code: "NETWORK" });

    expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull();

    await expect(clientRef.current.write(
      "lumi:memory",
      { state: { consent: { state: "granted", policyVersion: CONSENT_POLICY_VERSION }, entries: { preferredTheme: { field: "preferredTheme", value: "dark" } } } },
      "PUT",
      undefined,
      { background: false },
    )).rejects.toMatchObject({ code: "NETWORK" });

    const banner = await screen.findByLabelText("Unconfirmed private work");
    expect(banner).toBeTruthy();
    expect(window.innerWidth).toBe(375);
    expect(banner.textContent).toMatch(/not confirmed|offline|Keep your/i);
  });

  it("(b) never sends account A's queued write with account B's token or storage", async () => {
    const view = await mountSignedIn();
    api.failWrites({ code: "NETWORK", message: "offline", status: 503 });
    await expect(clientRef.current.write("reflections:saved", { note: "account-a-draft" }))
      .rejects.toMatchObject({ code: "NETWORK" });
    expect(pendingKeys(OWNER_A).length).toBeGreaterThan(0);
    expect(await screen.findByLabelText("Unconfirmed private work")).toBeTruthy();

    const writesBeforeSwitch = api.calls.filter((call) => call.method === "PUT").length;
    signOutLocal();
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    await waitFor(() => expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull());

    signIn(OWNER_B, TOKEN_B);
    api.setCookieOwner(OWNER_B);
    api.allowWrites();
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.owner).toBe(OWNER_B));

    expect(clientRef.current.pending).toHaveLength(0);
    expect(pendingKeys(OWNER_B)).toHaveLength(0);
    expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull();

    const laterPuts = api.calls.filter((call) => call.method === "PUT").slice(writesBeforeSwitch);
    expect(laterPuts.every((call) => call.headers.Authorization !== `Bearer ${TOKEN_B}` || call.body?.payload?.note !== "account-a-draft")).toBe(true);
    expect(api.writesFor(OWNER_B).some((call) => call.body?.payload?.note === "account-a-draft")).toBe(false);
    expect(api.documents.get(`${OWNER_B}:reflections:saved`)).toBeUndefined();
  });

  it("(1) drops account A's deferred or in-flight write so it never lands in account B", async () => {
    api.setAcknowledged(false);
    const view = await mountSignedIn();
    expect(setConsent("granted")).toBe(true);
    expect(writeMemory("preferredTheme", "dark").kind).toBe("accepted");
    await waitFor(() => expect(api.writesFor(OWNER_A)).toHaveLength(0));

    api.holdWrites();
    api.setAcknowledged(true);
    markEducationalAck(true);
    await waitFor(() => expect(api.pendingHolds()).toBeGreaterThan(0));

    signOutLocal();
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    signIn(OWNER_B, TOKEN_B);
    api.setCookieOwner(OWNER_B);
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    await waitUntilReady();
    api.releaseHolds();
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(api.writesFor(OWNER_B)).toHaveLength(0);
    expect(api.memoryDoc(OWNER_B)).toBeNull();
    expect(api.calls.filter((call) => call.method === "PUT" && call.headers.Authorization === `Bearer ${TOKEN_B}`)).toHaveLength(0);
    expect(pendingKeys(OWNER_B)).toHaveLength(0);
  });

  it("(c) keeps a reset or sign-out from re-persisting an in-flight save or showing a banner", async () => {
    const view = await mountSignedIn();
    api.holdWrites();
    const saving = clientRef.current.write("reflections:saved", { note: "in-flight" });
    await waitFor(() => expect(api.pendingHolds()).toBeGreaterThan(0));
    const putsBeforeResolve = api.calls.filter((call) => call.method === "PUT").length;

    signOutLocal();
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    api.releaseHolds();
    await saving.catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull();
    expect(api.calls.filter((call) => call.method === "PUT")).toHaveLength(putsBeforeResolve);
    expect(screen.queryByText("history consumer ready")).toBeTruthy();
  });

  it("(2) lets reset win after an in-flight Lumi memory save", async () => {
    await mountSignedIn();
    expect(setConsent("granted")).toBe(true);
    expect(writeMemory("preferredTheme", "dark").kind).toBe("accepted");
    await waitFor(() => expect(api.memoryDoc(OWNER_A)?.payload?.state?.entries?.preferredTheme?.value).toBe("dark"));

    api.holdWrites();
    expect(writeMemory("preferredTheme", "light").kind).toBe("accepted");
    await waitFor(() => expect(api.pendingHolds()).toBeGreaterThan(0));
    resetMemory();
    api.releaseHolds();

    await waitFor(() => {
      const payload = api.memoryDoc(OWNER_A)?.payload;
      const entries = payload?.state?.entries || payload?.entries || {};
      expect(entries.preferredTheme).toBeUndefined();
    });
    expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull();
  });

  it("(d) flushes only the latest deferred memory write after acknowledgement", async () => {
    api.setAcknowledged(false);
    await mountSignedIn();
    expect(setConsent("granted")).toBe(true);
    expect(writeMemory("preferredTheme", "dark").kind).toBe("accepted");
    expect(writeMemory("preferredTheme", "light").kind).toBe("accepted");
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(api.writesFor(OWNER_A)).toHaveLength(0);

    api.setAcknowledged(true);
    markEducationalAck(true);
    await waitFor(() => expect(api.writesFor(OWNER_A).length).toBeGreaterThan(0));
    const memoryWrites = api.writesFor(OWNER_A).filter((call) => call.url.includes("lumi"));
    expect(memoryWrites).toHaveLength(1);
    const payload = memoryWrites[0].body.payload;
    expect(payload.state.entries.preferredTheme.value).toBe("light");
  });

  it("(3) drops an acknowledgement flush after sign-out", async () => {
    api.setAcknowledged(false);
    const view = await mountSignedIn();
    expect(setConsent("granted")).toBe(true);
    expect(writeMemory("preferredTheme", "dark").kind).toBe("accepted");
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(api.writesFor(OWNER_A)).toHaveLength(0);

    signOutLocal();
    view.rerender(
      <PrivateHistoryProvider>
        <Consumer onClient={(client) => { clientRef.current = client; }} />
      </PrivateHistoryProvider>,
    );
    markEducationalAck(true);
    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(api.writesFor(OWNER_A)).toHaveLength(0);
    expect(api.memoryDoc(OWNER_A)).toBeNull();
    expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull();
  });

  it("loads private history for a cookie-only session that has no bearer token", async () => {
    auth.user = { id: OWNER_A };
    auth.isLoading = false;
    api.setCookieOwner(OWNER_A);
    renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.ready).toBe(true));
    const receipt = await clientRef.current.write("reflections:saved", { note: "cookie-session" });
    expect(receipt.payload.note).toBe("cookie-session");
    expect(api.writesFor(OWNER_A).some((call) => call.cookieOnly && call.body?.payload?.note === "cookie-session")).toBe(true);
  });

  it("refuses a cookie-only save after another tab switches the OIDC owner", async () => {
    auth.user = { id: OWNER_A };
    auth.isLoading = false;
    api.setCookieOwner(OWNER_A);
    renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.ready).toBe(true));

    api.setCookieOwner(OWNER_B);
    await expect(clientRef.current.write("reflections:saved", { note: "cross-tab-cookie" }))
      .rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(api.writesFor(OWNER_B)).toHaveLength(0);
    expect(api.documents.get(`${OWNER_B}:reflections:saved`)).toBeUndefined();
  });

  it("refuses a cookie-only save if the OIDC owner changes after the first probe", async () => {
    auth.user = { id: OWNER_A };
    auth.isLoading = false;
    api.setCookieOwner(OWNER_A);
    renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.ready).toBe(true));

    api.holdCsrf();
    const saving = clientRef.current.write("reflections:saved", { note: "late-cookie-switch" });
    await waitFor(() => expect(api.pendingHolds()).toBeGreaterThan(0));
    api.setCookieOwner(OWNER_B);
    api.releaseHolds();
    await expect(saving).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(api.writesFor(OWNER_B)).toHaveLength(0);
    expect(api.documents.get(`${OWNER_B}:reflections:saved`)).toBeUndefined();
  });

  it("loads private history from a bearer token when mmhb_user is missing", async () => {
    window.localStorage.setItem("mmhb_token", TOKEN_A);
    auth.user = { id: OWNER_A };
    auth.isLoading = false;
    api.setCookieOwner(OWNER_B);
    renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    await waitFor(() => expect(clientRef.current?.ready).toBe(true));
    const receipt = await clientRef.current.write("reflections:saved", { note: "token-only" });
    expect(receipt.payload.note).toBe("token-only");
    expect(api.writesFor(OWNER_A).some((call) => call.headers.Authorization === `Bearer ${TOKEN_A}`)).toBe(true);
    expect(api.writesFor(OWNER_B)).toHaveLength(0);
  });

  it("does not auto-apply two orphaned receipts before a new write", async () => {
    const first = "33333333-3333-4333-8333-333333333333";
    const second = "55555555-5555-4555-8555-555555555555";
    for (const [operationId, note] of [[first, "orphan-one"], [second, "orphan-two"]]) {
      window.localStorage.setItem(
        `private-history:pending:v1:${OWNER_A}:${operationId}`,
        JSON.stringify({
          kind: "reflections:saved",
          method: "PUT",
          body: { operationId, expectedRevision: 0, payload: { note } },
          createdAt: Date.now(),
          blockedBy: MISSING_OP,
          background: false,
        }),
      );
    }
    await mountSignedIn();
    await expect(clientRef.current.write("reflections:saved", { note: "fresh-write" }))
      .rejects.toMatchObject({ code: "PENDING_OPERATION" });
    expect(api.writesFor(OWNER_A)).toHaveLength(0);
    expect(clientRef.current.pending.filter(([kind]) => kind === "reflections:saved").length).toBeGreaterThan(1);
  });

  it("(e) reloads a stale blocked record and lets a new write succeed", async () => {
    window.localStorage.setItem(
      `private-history:pending:v1:${OWNER_A}:${STALE_OP}`,
      JSON.stringify({
        kind: "reflections:saved",
        method: "PUT",
        body: { operationId: STALE_OP, expectedRevision: 0, payload: { note: "stale-blocked" } },
        createdAt: Date.now(),
        blockedBy: MISSING_OP,
        background: false,
      }),
    );
    await mountSignedIn();
    expect(clientRef.current.pending[0][1].blockedBy).toBeUndefined();
    const recovered = await clientRef.current.retry("reflections:saved", STALE_OP);
    expect(recovered.payload.note).toBe("stale-blocked");
    const receipt = await clientRef.current.write("reflections:saved", { note: "fresh-write" }, "PUT", recovered.revision);
    expect(receipt.payload.note).toBe("fresh-write");
    expect(clientRef.current.pending.filter(([kind]) => kind === "reflections:saved")).toHaveLength(0);
  });

  it("(f) keeps a failed user save visible across reload until retry succeeds", async () => {
    const view = await mountSignedIn();
    api.failWrites({ code: "NETWORK", message: "offline", status: 503 });
    await expect(clientRef.current.write("reflections:saved", { note: "keep-me" }))
      .rejects.toMatchObject({ code: "NETWORK" });
    expect(await screen.findByLabelText("Unconfirmed private work")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry exact save" })).toBeTruthy();

    view.unmount();
    clientRef.current = null;
    renderHistory((client) => { clientRef.current = client; });
    await waitUntilReady();
    expect(await screen.findByLabelText("Unconfirmed private work")).toBeTruthy();
    expect(window.innerWidth).toBe(375);

    api.allowWrites();
    fireEvent.click(screen.getByRole("button", { name: "Retry exact save" }));
    await waitFor(() => expect(screen.queryByLabelText("Unconfirmed private work")).toBeNull());
    expect(api.documents.get(`${OWNER_A}:reflections:saved`)?.payload?.note).toBe("keep-me");
  });

  it("refuses a cookie-only private-history write during the account-switch window", async () => {
    await mountSignedIn();
    window.localStorage.removeItem("mmhb_token");
    api.setCookieOwner(OWNER_B);

    await expect(clientRef.current.write("reflections:saved", { note: "cookie-window" }))
      .rejects.toMatchObject({ code: "SESSION_CHANGED" });

    expect(api.cookieOnlyWrites()).toHaveLength(0);
    expect(api.writesFor(OWNER_B)).toHaveLength(0);
    expect(api.documents.get(`${OWNER_B}:reflections:saved`)).toBeUndefined();

    window.localStorage.setItem("mmhb_token", TOKEN_B);
    window.localStorage.setItem("mmhb_user", JSON.stringify({ id: OWNER_B }));
    api.setCookieOwner(OWNER_B);
    await expect(clientRef.current.write("reflections:saved", { note: "cookie-window" }))
      .rejects.toMatchObject({ code: "SESSION_CHANGED" });
    expect(api.calls.some((call) => call.method === "PUT" && call.headers.Authorization === `Bearer ${TOKEN_B}` && call.body?.payload?.note === "cookie-window")).toBe(false);
    expect(sessionGeneration()).toBeGreaterThanOrEqual(0);
  });
});
