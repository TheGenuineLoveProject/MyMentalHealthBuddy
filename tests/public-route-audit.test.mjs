import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("check-in and challenge import the Lumi asset helper they render", () => {
  for (const file of ["client/src/pages/CheckIn.jsx", "client/src/pages/Challenge.jsx"]) {
    const source = read(file);
    assert.match(source, /getOfficialAsset/);
    assert.match(source, /import \{ getOfficialAsset \} from "@\/lumi-registry"/);
    assert.doesNotMatch(source, /LUMI_SUPPORTIVE_HEART|LUMI_ENCOURAGING_SPARK/);
  }
});

test("public glossary, tool, and course detail routes are mounted", () => {
  const app = read("client/src/App.jsx");
  assert.match(app, /path="\/wellness-glossary" component=\{WellnessGlossaryPage\}/);
  assert.match(app, /path="\/courses\/:id" component=\{CourseDetail\}/);
  const tools = read("client/src/routes/AdvancedGrowthRoutes.jsx");
  assert.match(app, /path="\/tools\/breath"/);
  assert.match(app, /path="\/tools\/reframe"/);
  assert.match(tools, /path="\/tools\/breath"/);
  assert.match(tools, /path="\/tools\/reframe"/);
  assert.match(read("client/src/content/courses.js"), /boundary-setting/);
});

test("features copy does not claim the app is therapy", () => {
  const features = read("client/src/content/routes/marketingRoutes.js");
  assert.doesNotMatch(features, /AI-powered therapy/i);
  assert.match(features, /not therapy/);
  assert.doesNotMatch(read("client/index.html"), /AI therapy/i);
});

test("contact email comes from the shared support constant", () => {
  const contact = read("client/src/pages/Contact.jsx");
  assert.match(contact, /SUPPORT_EMAIL/);
  assert.doesNotMatch(contact, /genuinelove\.project/);
  assert.match(read("client/src/config/supportEmail.ts"), /DEFAULT_SUPPORT_EMAIL/);
});

test("blog pages hide fixture author names", () => {
  assert.match(read("client/src/pages/BlogPost.jsx"), /MyMentalHealthBuddy Team/);
  assert.match(read("server/blog/publicAuthor.mjs"), /test fixture user/);
});

test("unknown non-API paths are marked 404 before the SPA shell is sent", () => {
  const app = read("server/app.mjs");
  assert.match(app, /unknownPath \? 404 : 200/);
  assert.match(app, /req\.path\.startsWith\("\/api\/"\)/);
});
