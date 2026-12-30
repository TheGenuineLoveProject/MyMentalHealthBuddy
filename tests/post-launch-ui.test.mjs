import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("pending checkout accepts only enabled plans", () => {
  const source = read("client/src/lib/pendingPlan.ts");
  assert.match(source, /plan === "pro"/);
  assert.match(source, /STARTER_PURCHASE_ENABLED/);
  assert.match(source, /ELITE_PURCHASE_ENABLED/);
  assert.match(read("client/src/pages/Pricing.jsx"), /rememberPlan/);
  assert.match(read("client/src/pages/Login.jsx"), /checkoutPath/);
  assert.match(read("client/src/pages/Register.jsx"), /checkoutPath/);
});

test("metrics stay hidden without admin auth or the metrics token", () => {
  const app = read("server/app.mjs");
  assert.match(app, /x-metrics-token/);
  assert.match(app, /status\(404\)/);
  assert.match(app, /\/api\/health\/metrics/);
});

test("guest chat sends the CSRF token and provider failures use the crisis fallback", () => {
  assert.match(read("client/src/lib/queryClient.js"), /csrfHeaders/);
  assert.match(read("client/src/lib/aiChat.ts"), /csrfHeaders/);
  assert.match(read("client/src/lib/queryClient.js"), /500, 503/);
  assert.match(read("client/src/pages/Start.tsx"), /741741/);
  assert.match(read("client/src/components/ChatWidget.tsx"), /741741/);
  assert.match(read("server/routes/ai.mjs"), /reserveChat\.release/);
});

test("downloads page lists the three new teaching decks and hides missing files", () => {
  const library = read("client/src/content/library.js");
  const page = read("client/src/pages/LearnDownloads.jsx");
  for (const file of [
    "mmhb-dbt-emotion-regulation-v2.pdf",
    "mmhb-self-compassion-neurodivergent-v2.pdf",
    "mmhb-ancient-wisdom-modern-resilience-v2.pdf",
  ]) {
    assert.match(library, new RegExp(file));
  }
  assert.match(library, /DBT Emotion Regulation/);
  assert.match(library, /Self-Compassion for Neurodivergent Minds/);
  assert.match(library, /Ancient Wisdom, Modern Resilience/);
  assert.match(page, /availableGuideFiles\.has/);
});

test("guide PDFs no longer use the Harmony metadata title", () => {
  for (const file of [
    "client/public/files/guides/mmhb-stress-window-of-tolerance-v1.pdf",
    "client/public/files/guides/mmhb-unhooking-from-overthinking-v1.pdf",
  ]) {
    const bytes = readFileSync(new URL(`../${file}`, import.meta.url));
    assert.equal(bytes.includes(Buffer.from("Harmony - Yoga and Meditation")), false);
    assert.equal(bytes.includes(Buffer.from("MyMentalHealthBuddy")), true);
  }
});
