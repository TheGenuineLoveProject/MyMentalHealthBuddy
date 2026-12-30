import { afterEach, describe, expect, it, vi } from "vitest";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env.RESEND_API_KEY = ORIGINAL.RESEND_API_KEY;
  process.env.RESEND_FROM_EMAIL = ORIGINAL.RESEND_FROM_EMAIL;
  process.env.REPLIT_CONNECTORS_HOSTNAME = ORIGINAL.REPLIT_CONNECTORS_HOSTNAME;
  process.env.REPL_IDENTITY = ORIGINAL.REPL_IDENTITY;
  process.env.WEB_REPL_RENEWAL = ORIGINAL.WEB_REPL_RENEWAL;
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("email credential resolution", () => {
  it("prefers RESEND_API_KEY and RESEND_FROM_EMAIL over the Replit connector", async () => {
    process.env.RESEND_API_KEY = "re_test_env_key";
    process.env.RESEND_FROM_EMAIL = "MyMentalHealthBuddy <hello@example.invalid>";
    process.env.REPLIT_CONNECTORS_HOSTNAME = "connectors.example.invalid";
    process.env.REPL_IDENTITY = "should-not-be-used";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { resolveEmailCredentials } = await import("../../server/services/email.mjs");
    await expect(resolveEmailCredentials()).resolves.toEqual({
      apiKey: "re_test_env_key",
      fromEmail: "MyMentalHealthBuddy <hello@example.invalid>",
      source: "env",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the Replit connector when env secrets are absent", async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    process.env.REPLIT_CONNECTORS_HOSTNAME = "connectors.example.invalid";
    process.env.REPL_IDENTITY = "repl-identity";
    vi.stubGlobal("fetch", vi.fn(async () => ({
      json: async () => ({
        items: [{ settings: { api_key: "re_connector", from_email: "connector@example.invalid" } }],
      }),
    })));
    const { resolveEmailCredentials } = await import("../../server/services/email.mjs");
    await expect(resolveEmailCredentials()).resolves.toEqual({
      apiKey: "re_connector",
      fromEmail: "connector@example.invalid",
      source: "connector",
    });
  });

  it("returns a clear error code when no credentials exist", async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.REPLIT_CONNECTORS_HOSTNAME;
    delete process.env.REPL_IDENTITY;
    delete process.env.WEB_REPL_RENEWAL;
    const { resolveEmailCredentials } = await import("../../server/services/email.mjs");
    await expect(resolveEmailCredentials()).rejects.toMatchObject({
      code: "EMAIL_CONNECTOR_UNAVAILABLE",
    });
  });
});
