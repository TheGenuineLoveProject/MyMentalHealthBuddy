import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const CALL_988_HREF = "tel:988";
const TEXT_988_HREF = "sms:988";
const TEXT_HOME_HREF = "sms:741741?&body=HOME";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("crisis call and text actions use tel and sms links", () => {
  const source = read("client/src/lib/crisisLinks.ts");
  assert.match(source, new RegExp(`CALL_988_HREF = "${CALL_988_HREF}"`));
  assert.match(source, new RegExp(`TEXT_988_HREF = "${TEXT_988_HREF}"`));
  assert.match(source, /TEXT_HOME_HREF = "sms:741741\?&body=HOME"/);

  const links = read("client/src/components/CrisisCtaLinks.jsx");
  assert.match(links, /CALL_988_HREF/);
  assert.match(links, /TEXT_988_HREF/);
  assert.match(links, /TEXT_HOME_HREF/);
  assert.match(links, /aria-label="Call 988, Suicide and Crisis Lifeline"/);
  assert.match(links, /aria-label="Text 988, Suicide and Crisis Lifeline"/);
  assert.match(links, /aria-label="Text HOME to 741741, Crisis Text Line"/);
  assert.match(links, /href="tel:911"/);
  assert.match(links, /href="\/crisis"/);
  assert.match(read("client/src/components/CrisisReplyText.jsx"), /crisisReplyLink/);
  assert.match(read("client/src/lib/crisisReplyLinks.mjs"), /sms:988\?&body=AYUDA/);
  assert.match(read("client/src/components/AICompanion.jsx"), /CrisisReplyText/);

  const crisis = read("client/src/pages/CrisisResources.jsx");
  assert.match(crisis, /CALL_988_HREF/);
  assert.match(crisis, /TEXT_988_HREF/);
  assert.match(crisis, /TEXT_HOME_HREF/);
  assert.match(crisis, /Call 988/);
  assert.match(crisis, /Text 988/);
  assert.match(crisis, /Text HOME to 741741/);
  assert.match(crisis, /CrisisCopyBlock/);
  const copyBlock = read("client/src/components/CrisisCopyBlock.jsx");
  assert.match(copyBlock, /CALL_988_HREF|crisis988Href/);
  assert.match(copyBlock, /TEXT_HOME_HREF/);
  assert.match(copyBlock, /CHAT_988_HREF/);
  assert.match(copyBlock, /CRISIS_LINES/);

  for (const path of [
    "client/src/pages/Start.tsx",
    "client/src/components/chat/AIChatPanel.tsx",
    "client/src/components/AICompanion.jsx",
    "client/src/pages/Start.tsx",
  ]) {
    if (path.endsWith("Start.tsx")) {
      assert.match(read(path), /href="tel:988"/);
      assert.match(read(path), /href="sms:988"/);
      assert.match(read(path), /href="sms:741741\?&body=HOME"/);
      assert.match(read(path), /underline/);
      assert.match(read(path), /focus-visible:ring-2/);
      continue;
    }
    assert.match(read(path), /CrisisCtaLinks/, path);
  }
});
