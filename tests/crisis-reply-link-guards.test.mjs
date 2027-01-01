import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crisisReplyLink } from "../client/src/lib/crisisReplyLinks.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("user companion bubbles stay plain text", () => {
  const companion = read("client/src/components/AICompanion.jsx");
  assert.match(
    companion,
    /msg\.role === "assistant" \|\| msg\.role === "system"\s*\?\s*<CrisisReplyText text=\{msg\.content\} \/>\s*:\s*<div className="whitespace-pre-wrap">\{msg\.content\}<\/div>/,
  );
  assert.doesNotMatch(companion, /<CrisisReplyText text=\{msg\.content\} \/>\s*\n\s*\{msg\.role === "assistant"/);
  const chat = read("client/src/components/chat/AIChatPanel.tsx");
  assert.match(chat, /m\.role === "assistant" \? <CrisisReplyText text=\{m\.content\} \/> : <div className="whitespace-pre-wrap">\{m\.content\}<\/div>/);
});

test("prototype key messages do not resolve to links", () => {
  for (const part of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    assert.equal(crisisReplyLink(part), null, part);
  }
  assert.equal(crisisReplyLink("988").href, "tel:988");
  assert.equal(crisisReplyLink("988lifeline.org").href, "https://988lifeline.org");
});

test("only exact AYUDA al 988 becomes a text link", () => {
  assert.equal(crisisReplyLink("988", "o envíe AYUDA al ").href, "sms:988?&body=AYUDA");
  assert.equal(crisisReplyLink("988", "pide ayuda al ").href, "tel:988");
  assert.equal(crisisReplyLink("988", "Call or text ").href, "tel:988");
});
