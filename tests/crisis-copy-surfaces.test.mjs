import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRISIS_LINE, CRISIS_TEXT_LINE } from "../shared/crisisCopy.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const SURFACES = [
  "client/src/components/SacredFooter.jsx",
  "client/src/components/sacred/SacredFooter.jsx",
  "client/src/components/TenSecondPractice.jsx",
  "client/src/pages/CalmingScenesPage.jsx",
  "server/services/email.mjs",
  "client/src/components/ui/ReflectionFooter.jsx",
  "client/src/components/SafetyDisclaimer.jsx",
  "client/src/components/PageTemplate.jsx",
  "client/src/content/routes.js",
  "client/src/components/wellness/ConsentStrip.tsx",
  "client/src/components/AICompanion.jsx",
  "client/src/components/AgeConsentGate.jsx",
];

test("listed crisis surfaces use the required sentences and tappable numbers", () => {
  assert.equal(
    CRISIS_LINE,
    "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911.",
  );
  assert.equal(CRISIS_TEXT_LINE, "Or text HOME to 741741 (Crisis Text Line).");

  const notice = read("client/src/components/CrisisNotice.jsx");
  assert.match(notice, /CRISIS_LINE/);
  assert.match(notice, /CRISIS_TEXT_LINE/);
  assert.match(notice, /tel:988|CALL_988_HREF/);
  assert.match(notice, /sms:988|TEXT_988_HREF/);
  assert.match(notice, /sms:741741\?&body=HOME|TEXT_HOME_HREF/);
  assert.match(notice, /aria-label="Call 988, Suicide and Crisis Lifeline"/);
  assert.match(notice, /aria-label="Text 988, Suicide and Crisis Lifeline"/);
  assert.match(notice, /aria-label="Text HOME to 741741, Crisis Text Line"/);

  const shared = read("shared/crisisCopy.mjs");
  assert.match(shared, /CRISIS_LINE/);
  assert.match(shared, /CRISIS_TEXT_LINE/);

  for (const path of SURFACES) {
    const source = read(path);
    const hasExact = source.includes(CRISIS_LINE) && source.includes(CRISIS_TEXT_LINE);
    const usesShared = source.includes("CrisisNotice") || source.includes("crisisEmailHtml") || source.includes("CRISIS_COPY");
    assert.equal(hasExact || usesShared, true, `${path} is missing the required crisis sentences`);
  }

  const scenes = read("client/src/pages/CalmingScenesPage.jsx");
  assert.match(scenes, /CrisisNotice/);
  const email = read("server/services/email.mjs");
  assert.equal((email.match(/crisisEmailHtml\(\)/g) || []).length >= 2, true);
  assert.match(email, /positivetalkspace@gmail\.com/);
  assert.match(email, /email-preferences/);
  assert.match(read("client/src/pages/EmailPreferences.jsx"), /\/settings\/email-digest/);
  assert.match(read("client/src/pages/Pricing.jsx"), /!data\.portal/);
});
