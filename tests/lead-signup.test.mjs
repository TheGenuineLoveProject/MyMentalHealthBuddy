import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leads = readFileSync(new URL("../server/routes/leads.mjs", import.meta.url), "utf8");
const form = readFileSync(new URL("../client/src/components/NewsletterSignup.jsx", import.meta.url), "utf8");

test("lead signup uses double opt-in, a honeypot, and an unsubscribe link", () => {
  assert.match(leads, /company/);
  assert.match(leads, /confirmToken/);
  assert.match(leads, /consent_at/);
  assert.match(leads, /consent_at = COALESCE\(consent_at, NOW\(\)\)/);
  assert.match(readFileSync(new URL("../server/routes/newsletter.mjs", import.meta.url), "utf8"), /\/api\/leads\/confirm/);
  assert.match(leads, /unsubscribe/);
  assert.match(leads, /MAILING_ADDRESS/);
  assert.match(leads, /RESEND_FROM_EMAIL|sendTransactionalEmail/);
  assert.match(form, /name="company"/);
  assert.match(form, /\/crisis/);
  assert.match(form, /\/api\/leads\/config/);
  assert.match(leads, /confirm_sent_at/);
  assert.match(leads, /48 \* 60 \* 60 \* 1000/);
  assert.match(leads, /mailingConfigured/);
  const newsletter = readFileSync(new URL("../server/routes/newsletter.mjs", import.meta.url), "utf8");
  assert.match(newsletter, /mailingConfigured/);
  assert.match(newsletter, /consent: z\.literal\(true\)/);
  assert.match(newsletter, /CONSENT_REQUIRED/);
  assert.match(readFileSync(new URL("../client/src/pages/CanvaLanding.jsx", import.meta.url), "utf8"), /NewsletterSignup/);
  assert.match(readFileSync(new URL("../client/src/components/ui/ReflectionFooter.jsx", import.meta.url), "utf8"), /NewsletterSignup/);
});
