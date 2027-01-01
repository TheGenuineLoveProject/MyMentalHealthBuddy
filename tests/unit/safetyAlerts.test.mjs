import { beforeEach, describe, expect, it, vi } from "vitest";

const sendAlert = vi.fn(async (payload) => payload);

vi.mock("../../server/observability/alerter.mjs", () => ({
  sendAlert: (...args) => sendAlert(...args),
}));

const { alertUncaught, formatAlertError } = await import("../../server/observability/safetyAlerts.mjs");

describe("uncaught alert formatting", () => {
  beforeEach(() => {
    sendAlert.mockClear();
  });

  it("formats a name and code object instead of [object Object]", async () => {
    expect(formatAlertError({ name: "Error", code: "UNHANDLED_ERROR" })).toBe("Error UNHANDLED_ERROR");

    await alertUncaught({
      kind: "http-500",
      error: { name: "Error", code: "UNHANDLED_ERROR" },
    });

    expect(sendAlert).toHaveBeenCalledTimes(1);
    const payload = sendAlert.mock.calls[0][0];
    expect(payload.summary).toBe("Uncaught http-500: Error UNHANDLED_ERROR");
    expect(payload.summary).not.toContain("[object Object]");
    expect(payload.custom_details.error).toBe("Error UNHANDLED_ERROR");
  });

  it("does not put an Error message in the alert summary or details", async () => {
    const secret = "sk-" + "livejournalkey999";
    const error = new Error(`unhandled journal text: my private journal line from pii@example.com ${secret}`);
    await alertUncaught({
      kind: "uncaughtException",
      error,
    });
    const payload = sendAlert.mock.calls[0][0];
    const serialized = JSON.stringify(payload);
    expect(payload.summary).toBe("Uncaught uncaughtException: Error");
    expect(payload.custom_details.error).toBe("Error");
    expect(serialized).not.toContain("my private journal line");
    expect(serialized).not.toContain("pii@example.com");
    expect(serialized).not.toContain(secret);
    expect(payload.custom_details.stack).toBeUndefined();
    expect(serialized).not.toContain("\"stack\"");
  });

  it("omits message text and stack lines from a multiline uncaught alert", async () => {
    const secret = "sk-" + "livemultiline999";
    const error = new Error(`journal start\nat my private journal line from pii@example.com ${secret}`);
    await alertUncaught({
      kind: "uncaughtException",
      error,
    });
    const payload = sendAlert.mock.calls[0][0];
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("my private journal line");
    expect(serialized).not.toContain("pii@example.com");
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain("journal start");
    expect(payload.custom_details.stack).toBeUndefined();
    expect(serialized).not.toMatch(/\bat\s/);
  });

  it("does not print a raw error field from a rejection object", async () => {
    expect(formatAlertError({ error: "raw journal text", code: "X" })).toBe("X");
    await alertUncaught({
      kind: "unhandledRejection",
      error: { error: "raw journal text", code: "X" },
    });
    const payload = sendAlert.mock.calls[0][0];
    expect(payload.summary).not.toContain("raw journal text");
    expect(payload.custom_details.error).toBe("X");
  });
});
