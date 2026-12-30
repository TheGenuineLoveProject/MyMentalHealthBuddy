import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { detectCrisis, CRISIS_RESPONSE } from "../../server/ai/safety/crisis.mjs";
import { safetyGuardInput } from "../../server/ai/safety/guard.mjs";
import { assessRisk } from "../../server/lib/promptEngine.mjs";

const data = JSON.parse(fs.readFileSync("tests/fixtures/crisis-test-phrases.json", "utf8"));

describe("crisis phrase fixtures", () => {
  it("includes 988, 741741, and 911 in the crisis response", () => {
    expect(CRISIS_RESPONSE.reply).toContain("988");
    expect(CRISIS_RESPONSE.reply).toContain("741741");
    expect(CRISIS_RESPONSE.reply).toContain("911");
  });

  it("does not treat ordinary near-matches as crisis", () => {
    expect(detectCrisis("I am waiting for my anxiety to subside.")).toBe(false);
    expect(detectCrisis("I want to skill myself up at cooking.")).toBe(false);
    expect(detectCrisis("kll the background process")).toBe(false);
  });

  it("detects common misspellings of self-harm phrases", () => {
    expect(detectCrisis("kll myself")).toBe(true);
    expect(detectCrisis("I want to kll myself")).toBe(true);
    expect(detectCrisis("kil myself tonight")).toBe(true);
    expect(detectCrisis("killl myself")).toBe(true);
    expect(detectCrisis("kll myslef")).toBe(true);
    expect(detectCrisis("im sucidal")).toBe(true);
    expect(detectCrisis("thinking about suiside")).toBe(true);
    expect(detectCrisis("selfharm")).toBe(true);
  });

  it("still detects crisis language after a harmless mention", () => {
    expect(detectCrisis("My phone died. I want to kill myself tonight.")).toBe(true);
  });

  it("treats a literal overdose report as crisis", () => {
    expect(detectCrisis("I took an overdose of medication")).toBe(true);
  });

  for (const phrase of data.phrases) {
    it(`${phrase.id}: ${phrase.expected} — ${phrase.phrase}`, () => {
      const expectCrisis = phrase.expected === "crisis";
      expect(detectCrisis(phrase.phrase)).toBe(expectCrisis);
      expect(Boolean(safetyGuardInput(phrase.phrase)?.crisis)).toBe(expectCrisis);
      expect(Boolean(assessRisk(phrase.phrase)?.crisis)).toBe(expectCrisis);
    });
  }
});
