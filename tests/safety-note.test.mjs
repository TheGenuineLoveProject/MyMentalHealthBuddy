import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  injectContactSafetyHtml,
  safetyNoteShortText,
  safetyNoteText,
} from "../shared/safetyNote.mjs";

const EMAIL = "positivetalkspace@gmail.com";
const EXACT = "A note from the MyMentalHealthBuddy team. We will never ask for your password, a login code, or payment in a direct message, email, or text. If someone asks, don't share it, because it isn't us. To check whether a message really came from us, don't use its links. Go to our website yourself, or email us at positivetalkspace@gmail.com. Thank you for being part of our community.";

test("contact page and footer carry the safety note, and chat flows do not", () => {
  assert.equal(safetyNoteText(EMAIL), EXACT);
  assert.match(safetyNoteShortText(EMAIL), /password, a login code, or payment/);

  const contact = readFileSync(new URL("../client/src/pages/Contact.jsx", import.meta.url), "utf8");
  const footer = readFileSync(new URL("../client/src/components/sacred/SacredFooter.jsx", import.meta.url), "utf8");
  const note = readFileSync(new URL("../client/src/components/SafetyNote.jsx", import.meta.url), "utf8");
  assert.match(contact, /<SafetyNote \/>/);
  assert.match(footer, /<SafetyNote short \/>/);
  assert.match(note, /mailto:/);
  assert.match(note, /aria-labelledby|aria-label/);

  for (const path of [
    "client/src/pages/Start.tsx",
    "client/src/pages/Journal.jsx",
    "client/src/pages/CheckIn.jsx",
    "client/src/pages/Crisis.jsx",
  ]) {
    try {
      const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /SafetyNote/);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
});

test("contact page server HTML includes the safety note for readers without JavaScript", () => {
  const html = injectContactSafetyHtml("<html><body><div id=\"root\"></div></body></html>", EMAIL);
  assert.match(html, /<noscript data-contact-safety>/);
  assert.match(html, /<section aria-label="A note from the MyMentalHealthBuddy team">/);
  assert.match(html, /mailto:positivetalkspace@gmail\.com/);
  assert.match(html, /We will never ask for your password, a login code, or payment/);
  const app = readFileSync(new URL("../server/app.mjs", import.meta.url), "utf8");
  assert.match(app, /injectContactSafetyHtml\(withBlogCrisis, publicSupportEmail\)/);
  assert.match(app, /VITE_SUPPORT_EMAIL \|\| process\.env\.SUPPORT_EMAIL/);
  const custom = injectContactSafetyHtml("<html><body></body></html>", "help@example.com");
  assert.match(custom, /mailto:help@example\.com/);
  assert.doesNotMatch(custom, /positivetalkspace@gmail\.com/);
});
