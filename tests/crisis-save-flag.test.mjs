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

test("non-AI save routes flag crisis after the write and journal-summary uses the crisis floor", () => {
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
  assert.match(crisisFirst, /journal-summary/);
  assert.match(read("server/routes/ai.mjs"), /journal-summary[\s\S]*journalEntriesHaveCrisis/);
  assert.match(read("server/middleware/crisisRefusedSave.mjs"), /\/api\/community/);
  const card = read("client/src/components/CrisisSaveCard.jsx");
  for (const href of ["tel:988", "sms:988", "sms:741741?&body=HOME", "tel:911", "/crisis"]) {
    assert.match(card, new RegExp(href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.match(read("client/src/lib/queryClient.js"), /noteCrisisSave/);
  assert.match(read("client/src/lib/queryClient.js"), /noteCrisisSave\(body, \{ saved: false \}\)/);
  assert.match(read("client/src/App.jsx"), /CrisisSaveCard/);
  assert.match(read("server/app.mjs"), /crisisRefusedSave/);
  const appSource = read("server/app.mjs");
  assert.ok(appSource.indexOf("app.use(crisisFirst)") < appSource.indexOf("await setupAuth(app)"));
  assert.ok(appSource.indexOf("app.use(crisisFirst)") < appSource.indexOf("app.use(csrfProtection)"));
  assert.match(read("server/middleware/crisisRefusedSave.mjs"), /res\.statusCode === 403/);
});

test("the resource card says the entry was not saved only when the save was refused", async () => {
  const { crisisSaveMessage } = await import("../client/src/lib/crisisSaveNotice.js");
  assert.equal(crisisSaveMessage(true), "Your entry was saved.");
  assert.equal(crisisSaveMessage(false), "Your entry wasn't saved.");
  const card = read("client/src/components/CrisisSaveCard.jsx");
  assert.match(card, /crisisSaveMessage\(saved\)/);
  assert.match(read("client/src/lib/privateHistoryRequest.js"), /saved: response\.ok/);
  assert.match(read("client/src/pages/Start.tsx"), /saved: res\.ok/);
});

test("a refused save still returns the crisis resource block", async () => {
  const { crisisRefusedSave } = await import("../server/middleware/crisisRefusedSave.mjs");
  const req = {
    method: "POST",
    path: "/api/journal",
    body: { title: "Tonight", content: "I don't want to be alive anymore" },
  };
  const sent = [];
  const res = {
    statusCode: 403,
    json(body) { sent.push(body); return body; },
  };
  await new Promise((resolve) => crisisRefusedSave(req, res, resolve));
  res.json({ ok: false, code: "EDUCATIONAL_ACK_REQUIRED", error: "Please acknowledge the educational notice before using this tool." });
  assert.equal(sent[0].crisis, true);
  assert.equal(sent[0].code, "EDUCATIONAL_ACK_REQUIRED");
  assert.match(sent[0].reply, /Call or text 988/);
  assert.match(sent[0].reply, /741741/);
  assert.match(sent[0].reply, /911/);
  assert.match(sent[0].reply, /\/crisis/);
  assert.equal(sent[0].reply.split("Call or text 988").length - 1, 1);
  assert.equal(sent[0].reply.split("911").length - 1, 1);

  const consent = { statusCode: 403, json(body) { sent.push(body); return body; } };
  await new Promise((resolve) => crisisRefusedSave({
    method: "POST",
    path: "/api/mood",
    body: { rating: 2, content: "I don't want to be alive anymore" },
  }, consent, resolve));
  consent.json({ ok: false, code: "HEALTH_CONSENT_REQUIRED" });
  assert.equal(sent[1].crisis, true);
  assert.equal(sent[1].code, "HEALTH_CONSENT_REQUIRED");

  const ordinary = { statusCode: 403, json(body) { sent.push(body); return body; } };
  await new Promise((resolve) => crisisRefusedSave({
    method: "POST",
    path: "/api/journal",
    body: { title: "Walk", content: "Today I walked outside." },
  }, ordinary, resolve));
  ordinary.json({ ok: false, code: "EDUCATIONAL_ACK_REQUIRED" });
  assert.equal(sent[2].crisis, undefined);
});
