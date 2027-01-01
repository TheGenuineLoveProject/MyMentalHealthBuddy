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

  it("still uses an Error message when one is present", async () => {
    await alertUncaught({
      kind: "uncaughtException",
      error: new Error("database unavailable"),
    });
    expect(sendAlert.mock.calls[0][0].custom_details.error).toBe("database unavailable");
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
