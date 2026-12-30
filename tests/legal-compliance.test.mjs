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
  assert.equal(asksIfHuman("Are you a bot?"), true);
  assert.equal(asksIfHuman("are you an AI"), true);
  assert.equal(asksIfHuman("are you a real person"), true);
  assert.equal(asksIfHuman("I had a hard day"), false);
  assert.match(AI_IDENTITY_REPLY, /Lumi is an AI, not a person or therapist/);
  const orchestrator = readFileSync(new URL("../server/ai/orchestrator.mjs", import.meta.url), "utf8");
  assert.match(orchestrator, /asksIfHuman/);
  assert.ok(orchestrator.indexOf("detectCrisis") < orchestrator.indexOf("asksIfHuman(cleanText)"));
  assert.ok(orchestrator.indexOf("if (isCrisis)") > orchestrator.indexOf("asksIfHuman(cleanText)"));
});

test("health consent can be withdrawn and health writes check it", () => {
  const journal = readFileSync(new URL("../server/routes/journal.mjs", import.meta.url), "utf8");
  const mood = readFileSync(new URL("../server/routes/mood.mjs", import.meta.url), "utf8");
  const routes = readFileSync(new URL("../server/routes/healthConsent.mjs", import.meta.url), "utf8");
  const settings = readFileSync(new URL("../client/src/components/account/HealthConsentControls.jsx", import.meta.url), "utf8");
  const states = readFileSync(new URL("../server/routes/states.mjs", import.meta.url), "utf8");
  const reflection = readFileSync(new URL("../server/routes/reflection.mjs", import.meta.url), "utf8");
  assert.match(journal, /requireHealthDataConsent/);
  assert.match(mood, /requireHealthDataConsent/);
  assert.match(states, /requireHealthDataConsent/);
  assert.match(reflection, /requireHealthDataConsent/);
  assert.match(routes, /health_data_consent_at = NULL/);
  assert.match(settings, /Withdraw health data consent/);
});

test("chat notice repeats and screening phrases are gone from the check-in pages", () => {
  const notice = readFileSync(new URL("../client/src/components/ChatAiNotice.jsx", import.meta.url), "utf8");
  assert.match(notice, /THREE_HOURS/);
  assert.match(notice, /SEVEN_DAYS/);
  assert.match(notice, /setInterval/);
  assert.match(readFileSync(new URL("../client/src/components/ChatWidget.tsx", import.meta.url), "utf8"), /ChatAiNotice/);
  assert.match(readFileSync(new URL("../client/src/components/AICompanion.jsx", import.meta.url), "utf8"), /ChatAiNotice/);
  for (const path of [
    "client/src/pages/tools/PHQ9Assessment.jsx",
    "client/src/pages/tools/GAD7Assessment.jsx",
    "client/src/content/tools/toolsRegistry.js",
    "client/src/components/tools/SelfCheckAckGate.jsx",
  ]) {
    const text = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /Depression Screening|Anxiety Screening|depression symptoms|anxiety symptoms|screening tool/);
    assert.match(text, /not a diagnosis/);
  }
});

test("PHQ-9 and GAD-7 require an acknowledgement before Start", () => {
  const gate = readFileSync(new URL("../client/src/components/tools/SelfCheckAckGate.jsx", import.meta.url), "utf8");
  const phq9 = readFileSync(new URL("../client/src/pages/tools/PHQ9Assessment.jsx", import.meta.url), "utf8");
  const gad7 = readFileSync(new URL("../client/src/pages/tools/GAD7Assessment.jsx", import.meta.url), "utf8");
  const registry = readFileSync(new URL("../client/src/content/tools/toolsRegistry.js", import.meta.url), "utf8");
  assert.match(gate, /Educational self-check, not a diagnosis or medical advice\. Results can't tell you if you have a condition\./);
  assert.match(gate, /useState\(false\)/);
  assert.match(gate, /disabled=\{!acknowledged\}/);
  assert.match(gate, />\s*Start\s*</);
  const app = readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8");
  const toolRoutes = readFileSync(new URL("../client/src/routes/ToolRoutes.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/tools\/phq9"><EducationalAckGate>/);
  assert.match(app, /path="\/tools\/gad7"><EducationalAckGate>/);
  assert.match(app, /path="\/tools\/breath"><EducationalAckGate>/);
  assert.match(app, /path="\/tools\/reframe"><EducationalAckGate>/);
  assert.match(app, /path="\/wellness-tools"><EducationalAckGate>/);
  assert.match(toolRoutes, /EducationalAckGate/);
  assert.match(phq9, /Mood Self-Check \(PHQ-9, educational\)/);
  assert.match(gad7, /Worry Self-Check \(GAD-7, educational\)/);
  assert.match(registry, /Mood Self-Check \(PHQ-9, educational\)/);
  assert.match(registry, /Worry Self-Check \(GAD-7, educational\)/);
  assert.match(phq9, /Scores in this range are often linked to \$\{band\} levels of low mood/);
  assert.match(gad7, /Scores in this range are often linked to \$\{band\} levels of worry/);
  assert.match(phq9, /Consider talking with a licensed professional/);
  assert.match(gad7, /Consider talking with a licensed professional/);
  assert.match(phq9, /Kroenke, Spitzer & Williams/);
  assert.match(gad7, /Kroenke, Spitzer & Williams/);
  assert.match(phq9, /Pfizer, no permission required/);
  assert.match(gad7, /Pfizer, no permission required/);
  assert.doesNotMatch(phq9, /you have depression|suggest .* symptoms/);
  assert.doesNotMatch(gad7, /you have depression|suggest .* symptoms/);
  assert.match(phq9, /i === 8 && v > 0/);
});

test("crisis pages and chat crisis guard stay outside the educational gate", () => {
  const app = readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8");
  const server = readFileSync(new URL("../server/app.mjs", import.meta.url), "utf8");
  const orchestrator = readFileSync(new URL("../server/ai/orchestrator.mjs", import.meta.url), "utf8");
  const crisis = readFileSync(new URL("../client/src/pages/CrisisResources.jsx", import.meta.url), "utf8");
  const safety = readFileSync(new URL("../client/src/pages/SafetyPage.jsx", import.meta.url), "utf8");
  const gate = readFileSync(new URL("../client/src/components/tools/EducationalAckGate.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/crisis">\s*<CrisisResources \/>/);
  assert.match(app, /path="\/safety">\{\(\) => <SafetyPage \/>\}/);
  assert.doesNotMatch(app, /path="\/crisis">\s*<EducationalAckGate>/);
  assert.doesNotMatch(app, /path="\/safety">\{\(\) => <EducationalAckGate>/);
  assert.match(crisis, /CALL_988_HREF/);
  assert.match(crisis, /TEXT_988_HREF/);
  assert.match(crisis, /TEXT_HOME_HREF/);
  assert.match(safety, /988/);
  assert.match(safety, /741741/);
  assert.match(safety, /911/);
  assert.match(gate, /CrisisCtaLinks/);
  assert.match(gate, /tel:911/);
  assert.match(gate, /href="\/crisis"/);
  assert.doesNotMatch(server, /\/api\/crisis", gateToolWrites/);
  assert.doesNotMatch(server, /\/api\/ai", gateToolWrites/);
  assert.doesNotMatch(orchestrator, /educationalAck|EDUCATIONAL_ACK|requireEducationalAck/);
  assert.ok(orchestrator.indexOf("detectCrisis") < orchestrator.indexOf("asksIfHuman(cleanText)"));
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
