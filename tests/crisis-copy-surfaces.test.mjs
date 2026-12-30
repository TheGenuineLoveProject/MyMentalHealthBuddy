import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { CRISIS_LINE, CRISIS_TEXT_LINE } from "../shared/crisisCopy.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const SURFACES = [
  "client/src/components/chat/AIChatPanel.tsx",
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
  "client/src/components/blog/NextStep.jsx",
  "shared/blogNextStep.mjs",
  "client/src/content/healingConcepts.js",
  "client/src/pages/Contact.jsx",
  "client/src/pages/Disclaimer.tsx",
  "client/src/pages/ToolsPage.jsx",
  "client/src/pages/SelfCareToolkitPage.jsx",
  "client/src/pages/Start.tsx",
  "client/src/pages/LearnDetail.jsx",
  "client/src/pages/CanvaLanding.jsx",
  "client/src/pages/Blog.jsx",
  "client/src/pages/FAQPage.jsx",
  "client/src/pages/PageNotFound.jsx",
  "client/src/pages/StudyVaultPage.jsx",
  "client/src/pages/EmotionalIntelligencePage.jsx",
  "shared/disclaimer.mjs",
];

const NONSTANDARD = [
  /call or text 988, or text HOME to 741741/i,
  /If you(?:'|’)re in crisis, call 988/i,
  /Crisis Support \(988\)/,
  /988 Lifeline/,
  /Or text HOME to 741741\.(?!\s*\(Crisis Text Line\))/,
  /text HOME to 741741(?! \(Crisis Text Line\))/i,
  /In a crisis, call or text 988\./i,
  /In crisis, call or text 988\./i,
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (/\.(jsx|js|tsx|ts|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

function usesSharedCopy(source) {
  const hasExact = source.includes(CRISIS_LINE) && source.includes(CRISIS_TEXT_LINE);
  const usesShared = /CrisisNotice|crisisEmailHtml|CRISIS_COPY|CRISIS_LINE|CRISIS_TEXT_LINE|BLOG_CRISIS_LINE|BLOG_CRISIS_TEXT_LINE/.test(source);
  return hasExact || usesShared;
}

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

  for (const path of SURFACES) {
    const source = read(path);
    assert.equal(usesSharedCopy(source), true, `${path} is missing the required crisis sentences`);
  }

  const email = read("server/services/email.mjs");
  assert.equal((email.match(/crisisEmailHtml\(\)/g) || []).length >= 3, true);
  assert.match(email, /positivetalkspace@gmail\.com/);
  assert.match(email, /Unsubscribe from optional emails/);
  assert.match(read("client/src/pages/EmailPreferences.jsx"), /without signing in/);
  assert.doesNotMatch(read("client/src/pages/EmailPreferences.jsx"), /\/settings\/email-digest/);
  assert.match(read("client/src/pages/Pricing.jsx"), /pastDue/);
});

test("customer-facing crisis copy does not use a non-standard variant", () => {
  const roots = [
    "client/src/pages",
    "client/src/components",
    "client/src/content",
    "client/src/legal",
    "shared",
  ];
  const failures = [];
  for (const root of roots) {
    for (const path of walk(new URL(`../${root}`, import.meta.url).pathname)) {
      const source = readFileSync(path, "utf8");
      if (!/988|741741/.test(source)) continue;
      const prose = source
        .replace(/aria-label="[^"]*"/g, "")
        .replace(/>Text HOME to 741741</g, ">")
        .replace(/"Text HOME to 741741"/g, '""')
        .replace(/'Text HOME to 741741'/g, "''");
      if (/Crisis Support \(988\)/.test(prose)) failures.push(`${path} still says Crisis Support (988)`);
      if (/988 Lifeline/.test(prose) && !/CrisisNotice/.test(source)) failures.push(`${path} still says 988 Lifeline`);
      if (/call or text 988, or text HOME to 741741/i.test(prose)) {
        failures.push(`${path} still uses the old combined crisis sentence`);
      }
      if (/text HOME to 741741(?! \(Crisis Text Line\))/i.test(prose) && !source.includes(CRISIS_TEXT_LINE) && !/CrisisNotice|CRISIS_COPY|CRISIS_TEXT_LINE/.test(source)) {
        failures.push(`${path} has a short 741741 line without the required sentence`);
      }
      if (/call or text 988/i.test(prose) && !source.includes(CRISIS_LINE) && !/CrisisNotice|CRISIS_COPY|CRISIS_LINE/.test(source)) {
        failures.push(`${path} mentions calling or texting 988 without the required sentence`);
      }
    }
  }
  assert.deepEqual(failures, []);
});
