import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { users } from "../shared/schema.mjs";

const schema = readFileSync(new URL("../shared/schema.mjs", import.meta.url), "utf8");

test("users schema keeps the age-gate, consent, and educational acknowledgement columns", () => {
  const columns = users[Symbol.for("drizzle:Columns")] || users;
  const names = Object.values(users).filter((column) => column && typeof column === "object" && column.name).map((column) => column.name);
  for (const name of [
    "over_18",
    "over_18_confirmed_at",
    "health_data_consent_at",
    "educational_ack_at",
    "educational_ack_version",
  ]) {
    assert.equal(names.includes(name), true, name);
  }
  assert.match(schema, /over18: boolean\("over_18"\)/);
  assert.match(schema, /over18ConfirmedAt: timestamp\("over_18_confirmed_at"\)/);
  assert.match(schema, /healthDataConsentAt: timestamp\("health_data_consent_at"\)/);
  assert.match(schema, /educationalAckAt: timestamp\("educational_ack_at"\)/);
  assert.match(schema, /educationalAckVersion: text\("educational_ack_version"\)/);
  assert.doesNotMatch(schema, /over_18"\)\.notNull/);
  assert.doesNotMatch(schema, /educational_ack_version"\)\.notNull/);
  void columns;
});
