import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../client/src/App.jsx", import.meta.url), "utf8");

test("legacy therapy paths redirect to wellness routes", () => {
  assert.match(app, /path="\/wellness-chat"/);
  assert.match(app, /path="\/wellness-tools"/);
  assert.match(app, /path="\/therapy"[\s\S]*Redirect to="\/wellness-chat"/);
  assert.match(app, /path="\/therapy-tools"[\s\S]*Redirect to="\/wellness-tools"/);
  assert.doesNotMatch(app, /path="\/therapy">\s*<WellnessRoute><AIChatPage/);
  assert.doesNotMatch(app, /path="\/therapy-tools"><ToolsPage/);
});

test("elite onboarding is wrapped in the signed-in route guard", () => {
  assert.match(app, /path="\/elite\/onboarding"><ProtectedRoute><EliteOnboarding \/><\/ProtectedRoute>/);
});
