import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { paidPlanActive, planStillActive } from "../../client/src/lib/featureAccessExpiry.js";

describe("Pro expiry", () => {
  it("treats a past expiry as inactive", () => {
    const now = new Date("2026-12-30T00:00:00.000Z");
    expect(planStillActive("2099-01-01T00:00:00.000Z", now)).toBe(true);
    expect(planStillActive("2020-01-01T00:00:00.000Z", now)).toBe(false);
    expect(paidPlanActive("pro", "2020-01-01T00:00:00.000Z", now)).toBe(false);
    expect(paidPlanActive("elite", "2099-01-01T00:00:00.000Z", now)).toBe(true);
    expect(paidPlanActive("free", null, now)).toBe(false);
  });

  it("makes useFeatureAccess consult the expiry helper", () => {
    const source = readFileSync(new URL("../../client/src/hooks/useFeatureAccess.js", import.meta.url), "utf8");
    expect(source).toMatch(/paidPlanActive/);
    expect(source).toMatch(/subscriptionExpiresAt/);
  });
});
