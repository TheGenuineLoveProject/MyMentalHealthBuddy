import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { saveHasCrisis, withCrisisFlag } from "../server/safety/crisisSave.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("a crisis phrase flags a save and ordinary text does not", () => {
  assert.equal(saveHasCrisis("I don't want to be alive anymore"), true);
  assert.equal(saveHasCrisis({ content: "I want to kill myself" }), true);
  assert.equal(saveHasCrisis("Today I walked outside and felt calm."), false);
  assert.deepEqual(withCrisisFlag({ ok: true }, "hello"), { ok: true });
  assert.equal(withCrisisFlag({ ok: true }, "I want to die").crisis, true);
});

test("non-AI save routes flag crisis after the write and do not add a journal-summary floor", () => {
  const files = [
    "server/routes/journal.mjs",
    "server/routes/mood.mjs",
    "server/routes/gratitude.mjs",
    "server/routes/reflection.mjs",
    "server/routes/user.mjs",
    "server/routes/streaks.mjs",
    "server/routes/wellness-tools.mjs",
    "server/routes/private-history.mjs",
  ];
  for (const file of files) {
    assert.match(read(file), /withCrisisFlag/, file);
  }
  const crisisFirst = read("server/middleware/crisisFirst.mjs");
  assert.doesNotMatch(crisisFirst, /journal-summary/);
  const card = read("client/src/components/CrisisSaveCard.jsx");
  for (const href of ["tel:988", "sms:988", "sms:741741?&body=HOME", "tel:911", "/crisis"]) {
    assert.match(card, new RegExp(href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.match(read("client/src/lib/queryClient.js"), /noteCrisisSave/);
  assert.match(read("client/src/App.jsx"), /CrisisSaveCard/);
});
