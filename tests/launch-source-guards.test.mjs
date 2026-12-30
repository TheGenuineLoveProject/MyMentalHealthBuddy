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

test('public support address is the shared Gmail inbox', () => {
  assert.equal(read('shared/supportEmail.mjs').includes('positivetalkspace@gmail.com'), true);
  assert.equal(read('client/src/config/supportEmail.ts').includes('positivetalkspace@gmail.com'), true);
  for (const file of [
    'client/src/pages/Contact.jsx',
    'client/src/pages/EliteOnboarding.jsx',
    'client/src/pages/SupportPage.tsx',
    'client/src/pages/LegalPage.jsx',
    'client/src/components/ui/Footer.jsx',
    'client/src/components/layout/Footer.tsx',
    'client/src/legal/PrivacyHighlights.tsx',
    'client/src/legal/legalContent.ts',
    'server/services/email.mjs',
    'server/services/newsletterSend.mjs',
    'server/utils/email.mjs',
    'PRIVACY.md',
    'ENV_CHECKLIST.md',
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /genuinelove\.project|support@thegenuineloveproject\.com|privacy@genuinelove|hello@genuineloveproject\.com|admin@genuineloveproject\.com|no-reply@example\.com/);
  }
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
