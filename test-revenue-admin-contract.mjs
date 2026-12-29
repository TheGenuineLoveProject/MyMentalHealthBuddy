import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../../client/src/pages/admin/RevenueAdmin.jsx", import.meta.url),
  "utf8",
);

test("revenue dashboard uses the validated reader for every displayed dataset", () => {
  assert.match(source, /useQuery\(billingQueryOptions\("overview"\)\)/);
  assert.match(source, /useQuery\(billingQueryOptions\("plan-distribution"\)\)/);
  assert.doesNotMatch(source, /activeSubscriptions\s*\|\|\s*0/);
  assert.doesNotMatch(source, /parseInt\(p\.count\)\s*\|\|\s*0/);
});

test("revenue refresh covers both datasets and has no inert period control", () => {
  assert.match(source, /onClick=\{\(\) => \{ refetch\(\); refetchPlans\(\); \}\}/);
  assert.doesNotMatch(source, /panel-period-selector/);
  assert.doesNotMatch(source, /setPeriod\(/);
});
