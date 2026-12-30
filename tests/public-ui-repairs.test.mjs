import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("public cards and text links are not painted by substring primary selectors", () => {
  for (const file of [
    "client/src/styles/lumi-living-presence-phase64.css",
    "client/src/styles/lumi-visual-system.css",
    "client/src/styles/lumi-pastel-visual-system.css",
  ]) {
    const css = read(file);
    assert.doesNotMatch(css, /a\[class\*="primary"\]/);
    assert.doesNotMatch(css, /\[class\*="primary"\]/);
  }
});

test("wellness shell hides component-name headings", () => {
  const shell = read("client/src/components/wellness/WellnessPageShell.jsx");
  assert.match(shell, /publicTitle/);
  assert.match(shell, /\^\[A-Z\]\[A-Za-z0-9\]\+\$/);
});

test("guest tool pages do not show disabled working-field controls", () => {
  const source = read("client/src/components/history/ToolDraftStatus.jsx");
  assert.match(source, /if \(!client\)/);
  assert.match(source, /Sign in/);
  assert.doesNotMatch(source, /disabled=\{!client \|\| busy\}/);
});

test("learn pages set their own document titles", () => {
  assert.match(read("client/src/pages/LearnHub.jsx"), /title="Learn and Grow"/);
  assert.match(read("client/src/pages/LearnGuides.jsx"), /title="Healing Guides"/);
  assert.match(read("client/src/pages/LearnArticles.jsx"), /title="Wellness Articles"/);
});

test("mobile search fields keep padding for the leading icon", () => {
  assert.match(read("client/src/index.css"), /input\[data-icon-search\]:not/);
  assert.match(read("client/src/pages/CourseCatalog.jsx"), /data-icon-search/);
  assert.match(read("client/src/pages/WellnessGlossaryPage.jsx"), /data-icon-search/);
});

test("public billing plans hide Starter and Elite unless checkout is enabled", () => {
  const billing = read("server/routes/billing.mjs");
  assert.match(billing, /function listedPublicPlans/);
  assert.match(billing, /STARTER_CHECKOUT_ENABLED === "true"/);
  assert.match(billing, /listedPublicPlans\(\)/);
});
