import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('journal helpers always filter by owner id', () => {
  const helpers = read('server/db/helpers.mjs');
  assert.match(helpers, /getJournalById[\s\S]*eq\(journals\.userId, userId\)/);
  assert.match(helpers, /updateJournalEntry[\s\S]*eq\(journals\.userId, userId\)/);
  assert.match(helpers, /deleteJournalEntry[\s\S]*eq\(journals\.userId, userId\)/);
});

test('register and contact success paths stay fail-closed', () => {
  const auth = read('server/routes/auth.mjs');
  assert.match(auth, /acceptedAgeAndTerms !== true/);
  assert.match(auth, /terms_accepted_at/);
  const contact = read('server/routes/contact.mjs');
  assert.match(contact, /saved: true/);
  const page = read('client/src/pages/Contact.jsx');
  assert.match(page, /saved !== true/);
  const app = read('server/app.mjs');
  assert.match(app, /administratorNamespaceGuard/);
  assert.match(app, /\/api\/admin\/contact-messages/);
});

test('legal pages use the December 2026 legal content', () => {
  assert.match(read('client/src/pages/Terms.tsx'), /legalContent/);
  assert.match(read('client/src/pages/Privacy.jsx'), /legalContent/);
  assert.match(read('client/src/pages/help/RefundHelp.jsx'), /legalContent/);
  assert.doesNotMatch(read('client/src/pages/Terms.tsx'), /Draft summary/);
  const privacy = read('client/src/legal/legalContent.ts');
  assert.match(privacy, /\/\/ Lawyer review is recommended/);
  assert.doesNotMatch(privacy, /"Lawyer review is recommended before treating this CMIA language as final\."/);
});
