import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CRISIS_SPANISH_LINE, CRISIS_VETERANS_SPANISH_LINE } from "../shared/crisisCopy.mjs";
import { TEXT_AYUDA_HREF, crisis988Href, isAyudaTextTarget } from "../client/src/lib/crisisReplyLinks.mjs";

const TOKEN_RE = /(988lifeline\.org|838255|741741|\b988\b|\b911\b)/g;

function hrefsFor(text) {
  const parts = String(text).split(TOKEN_RE);
  return parts.flatMap((part, index) => (
    part === "988" ? [crisis988Href(parts[index - 1] || "")] : []
  ));
}

test("AYUDA al 988 is a text link with the AYUDA body", () => {
  assert.equal(TEXT_AYUDA_HREF, "sms:988?&body=AYUDA");
  assert.equal(isAyudaTextTarget(" y oprima 2, o envíe AYUDA al "), true);
  assert.deepEqual(hrefsFor(CRISIS_SPANISH_LINE), ["tel:988", TEXT_AYUDA_HREF]);
  assert.deepEqual(hrefsFor(CRISIS_VETERANS_SPANISH_LINE), ["tel:988", "tel:988", TEXT_AYUDA_HREF]);
});

test("ordinary ayuda wording keeps 988 as a call", () => {
  assert.equal(isAyudaTextTarget("Si necesitas ayuda, llama al "), false);
  assert.equal(crisis988Href("Si necesitas ayuda, llama al "), "tel:988");
  assert.equal(crisis988Href("Need ayuda? Call or text "), "tel:988");
  assert.equal(crisis988Href("En español: llame al "), "tel:988");
  assert.equal(isAyudaTextTarget("pide ayuda al "), false);
  assert.equal(crisis988Href("pide ayuda al "), "tel:988");
  assert.equal(isAyudaTextTarget("envíe ayuda al "), false);
  assert.deepEqual(hrefsFor("pide ayuda al 988"), ["tel:988"]);
});

test("crisis reply surfaces use the AYUDA text href", () => {
  const reply = readFileSync(new URL("../client/src/components/CrisisReplyText.jsx", import.meta.url), "utf8");
  const copy = readFileSync(new URL("../client/src/components/CrisisCopyBlock.jsx", import.meta.url), "utf8");
  assert.match(reply, /crisisReplyLink/);
  assert.match(copy, /crisis988Href/);
  assert.doesNotMatch(reply, /\/ayuda\/i/);
});
