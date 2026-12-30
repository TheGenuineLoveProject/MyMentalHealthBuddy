import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAtLeast18, UNDER_18_MESSAGE } from "../server/ageGate.mjs";
import { asksIfHuman, AI_IDENTITY_REPLY } from "../server/ai/humanQuestion.mjs";

test("PHQ-9 item 9 shows crisis links immediately", () => {
  const page = readFileSync(new URL("../client/src/pages/tools/PHQ9Assessment.jsx", import.meta.url), "utf8");
  assert.match(page, /tel:988/);
  assert.match(page, /sms:988/);
  assert.match(page, /sms:741741\?&body=HOME/);
  assert.match(page, /href="\/crisis"/);
  assert.match(page, /i === 8 && v > 0/);
});

test("human questions get an AI identity reply", () => {
  assert.equal(asksIfHuman("Are you a human?"), true);
  assert.equal(asksIfHuman("are you a therapist"), true);
  assert.equal(asksIfHuman("I had a hard day"), false);
  assert.match(AI_IDENTITY_REPLY, /Lumi is an AI, not a person or therapist/);
  const orchestrator = readFileSync(new URL("../server/ai/orchestrator.mjs", import.meta.url), "utf8");
  assert.match(orchestrator, /asksIfHuman/);
});

test("signup blocks under-18 birth dates and does not store the full date", () => {
  assert.equal(isAtLeast18("2015-01-01", new Date("2026-12-30T00:00:00Z")), false);
  assert.equal(isAtLeast18("2000-01-01", new Date("2026-12-30T00:00:00Z")), true);
  assert.match(UNDER_18_MESSAGE, /18 and older/);
  const auth = readFileSync(new URL("../server/routes/auth.mjs", import.meta.url), "utf8");
  assert.match(auth, /isAtLeast18/);
  assert.match(auth, /over_18/);
  assert.doesNotMatch(auth, /INSERT INTO users \([^)]*birth/);
});
