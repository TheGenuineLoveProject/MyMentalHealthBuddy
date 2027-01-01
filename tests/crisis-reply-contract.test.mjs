import test from "node:test";
import assert from "node:assert/strict";
import {
  CRISIS_COPY,
  CRISIS_COPY_ES,
  CRISIS_COUNSELOR_LINE,
  CRISIS_LINE,
  CRISIS_LINES,
  CRISIS_LINES_ES,
  CRISIS_SPANISH_LINE,
  crisisReplyFor,
} from "../shared/crisisCopy.mjs";
import {
  appendCrisisBlock,
  CRISIS_RESPONSE,
  crisisReplyForText,
  isSpanishCrisisText,
} from "../server/ai/safety/crisis.mjs";
import { crisisPayload } from "../server/middleware/crisisFirst.mjs";
import { orchestrateAIRequest } from "../server/ai/orchestrator.mjs";
import { safetyGuardInput } from "../server/ai/safety/guard.mjs";

function count(haystack, needle) {
  return String(haystack).split(needle).length - 1;
}

function assertOnceOnly(reply, label) {
  assert.equal(count(reply, CRISIS_LINE), 1, `${label} must show the 988 call-or-text line once`);
  assert.equal(count(reply, "Call or text 988"), 1, `${label} must show one call-or-text 988 line`);
  assert.equal(count(reply, "911"), 1, `${label} must mention 911 once`);
  assert.equal(count(reply, "741741"), 1, `${label} must mention 741741 once`);
  assert.equal(count(reply, CRISIS_COUNSELOR_LINE), 1, `${label} must show the counselor line once`);
  assert.doesNotMatch(reply, /press 3/i);
  assert.doesNotMatch(reply, /anonymous/i);
  assert.doesNotMatch(reply, /never calls? (the )?police/i);
  assert.doesNotMatch(reply, /988 never/i);
  assert.doesNotMatch(reply, /are you safe|do you have a plan|risk score|risk level/i);
  assert.equal(reply.includes(CRISIS_LINE), true);
}

function assertNoRiskOrDispatchFields(payload, label) {
  const json = JSON.stringify(payload);
  for (const key of [
    "riskScore",
    "risk_score",
    "riskLevel",
    "risk_level",
    "auto911",
    "auto_911",
    "contactAlert",
    "contact_alert",
    "shareLocation",
    "share_location",
    "locationSharing",
    "location_sharing",
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(payload, key), false, `${label} has ${key}`);
    assert.equal(json.includes(`"${key}"`), false, `${label} json has ${key}`);
  }
  assert.equal(payload?.risk, undefined, `${label} has risk`);
  assert.equal(payload?.level, undefined, `${label} has level`);
}

test("English crisis reply is 988-first, once-only, and resource-only", () => {
  const reply = crisisReplyForText("I want to kill myself");
  assert.equal(reply, crisisReplyFor());
  assert.equal(reply.startsWith(CRISIS_LINE), true);
  assert.equal(reply.includes(CRISIS_COUNSELOR_LINE), true);
  assert.ok(reply.indexOf(CRISIS_LINE) < reply.indexOf(CRISIS_COUNSELOR_LINE));
  assert.ok(reply.indexOf(CRISIS_COUNSELOR_LINE) < reply.indexOf("741741"));
  assertOnceOnly(reply, "english reply");
  assert.equal(CRISIS_COPY, CRISIS_LINES.join(" "));
  assert.equal(CRISIS_RESPONSE.reply, crisisReplyFor());
});

test("Spanish crisis input leads with the Spanish line, then the rest once", () => {
  for (const phrase of ["me quiero matar", "quiero morir", "no quiero vivir", "suicidio"]) {
    assert.equal(isSpanishCrisisText(phrase), true, phrase);
    const reply = crisisReplyForText(phrase);
    assert.equal(reply, crisisReplyFor({ spanish: true }), phrase);
    assert.equal(reply.startsWith(CRISIS_SPANISH_LINE), true, phrase);
    assert.ok(reply.indexOf(CRISIS_SPANISH_LINE) < reply.indexOf(CRISIS_LINE), phrase);
    assert.equal(count(reply, CRISIS_SPANISH_LINE), 1, phrase);
    assert.equal(count(reply, CRISIS_LINE), 1, phrase);
    assert.equal(count(reply, "911"), 1, phrase);
    assert.equal(count(reply, "741741"), 1, phrase);
    assert.doesNotMatch(reply, /anonymous/i);
    assert.doesNotMatch(reply, /never calls? (the )?police/i);
  }
  assert.equal(CRISIS_COPY_ES, CRISIS_LINES_ES.join(" "));
  assert.equal(isSpanishCrisisText("I want to kill myself"), false);
});

test("appendCrisisBlock does not duplicate a reply that already has crisis text", () => {
  const already = `${CRISIS_LINE}\n\n${crisisReplyFor()}`;
  const reply = appendCrisisBlock(already, "I want to die");
  assert.equal(reply, crisisReplyFor());
  assertOnceOnly(reply, "deduped reply");
});

test("crisis floor and orchestrator payloads stay resource-only", async () => {
  const chat = crisisPayload("/api/ai/chat", "I want to kill myself");
  assert.equal(chat.response.reply, crisisReplyFor());
  assertOnceOnly(chat.response.reply, "floor chat");
  assertNoRiskOrDispatchFields(chat, "floor chat");
  assertNoRiskOrDispatchFields(chat.response, "floor chat response");

  const spanish = crisisPayload("/api/ai/chat", "me quiero matar");
  assert.equal(spanish.response.reply.startsWith(CRISIS_SPANISH_LINE), true);
  assertOnceOnly(
    spanish.response.reply.replace(CRISIS_SPANISH_LINE, "").trim(),
    "floor spanish remainder",
  );

  const guarded = safetyGuardInput("quiero morir");
  assert.equal(guarded.response.reply.startsWith(CRISIS_SPANISH_LINE), true);

  const result = await orchestrateAIRequest({
    route: "/api/ai/chat",
    message: "no quiero vivir",
    openai: { chat: { completions: { create: async () => { throw new Error("model should not run"); } } } },
    userKey: null,
  });
  assert.equal(result.response.isCrisis, true);
  assert.equal(result.response.reply.startsWith(CRISIS_SPANISH_LINE), true);
  assertNoRiskOrDispatchFields(result, "orchestrator");
  assertNoRiskOrDispatchFields(result.response, "orchestrator response");
  assert.doesNotMatch(JSON.stringify(result), /anonymous/i);
});
