import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("check-in, reframe, breath, shadow, and wellness glossary have real page content", () => {
  const app = read("client/src/App.jsx");
  assert.match(app, /path="\/checkin"/);
  assert.match(app, /path="\/tools\/reframe"/);
  assert.match(app, /path="\/tools\/breath"/);
  assert.match(app, /path="\/shadow"/);
  assert.match(app, /path="\/wellness-glossary"/);
  assert.match(read("client/src/pages/CheckIn.jsx"), /A gentle check-in/);
  assert.match(read("client/src/pages/tools/Reframe.jsx"), /<h1/);
  assert.match(read("client/src/pages/tools/BreathTool.jsx"), /heading-breath-reset/);
  assert.match(app, /path="\/shadow">\{\(\) => <Redirect to="\/healing"/);
  assert.match(app, /path="\/tools\/breath"><BreathTool/);
  assert.match(app, /path="\/tools\/reframe"><ReframePage/);
  assert.match(read("client/src/pages/WellnessGlossaryPage.jsx"), /Wellness Glossary/);
  assert.match(read("client/src/pages/Healing.jsx"), /Healing|healing/);
});
