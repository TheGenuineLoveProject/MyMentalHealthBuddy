# Reflective Reset Starter Kit — owner review

This is an unpublished preview, not a live shop, mailing list, or delivered product.
Do not publish this sandbox. Noindex is a crawler instruction, not access control.
Anyone granted workspace/preview access can see its owner checklist.

## Review now, without activating services
1. Open the Reflective Reset review frame in Preview. Read the audience, educational
   disclaimer, $19 USD pilot price, crisis guidance, and refund placeholder.
2. Review the phone-width layout and tab through the controls. Use only a test
   email such as reviewer@example.com. Consent starts unchecked and is required.
   Completion clears the fields; no email is sent or saved.
3. Compare every proposed inclusion against the actual separately created 21-page
   PDF. No PDF was supplied to this implementation; its contents, tagging,
   reading order, fillable fields, and delivery are not verified.
4. Have the owner and qualified legal reviewer approve the refund policy, scope
   of the existing platform privacy policy for Positive Talk Space, consent text,
   educational claims, and any applicable tax/consumer requirements.
5. Keep checkout and real lead collection off while the launch gates below remain
   incomplete. Checkbox changes or URL parameters must never activate checkout.

## Mandatory launch gates — all pending, not performed by this preview
- Security secret rotation: inventory affected providers, rotate/revoke exposed
  credentials through approved secret-management/provider controls, and verify
  old credentials no longer work. Never paste secret values into chat or evidence.
- Session invalidation: revoke affected sessions/refresh tokens and address
  outstanding access-token validity; verify old sessions cannot access accounts.
- Legal review: approve claims, privacy/retention/deletion rules, consent,
  final refund terms, and product scope before collecting live leads or money.
- Delivery testing: use approved test mode to verify the final PDF, accessible
  alternative, receipt, delivery, failed-delivery handling, and refund process.
- Explicit human approval: record the responsible owner's release decision and
  evidence for the gates above. A later implementation and separate publishing
  approval are required; this preview contains no enable-checkout mechanism.

## Analytics contract
Five event names are defined: page_view, pricing_view, waitlist_start,
waitlist_completion, external_checkout_click. Only in-memory event-name counts
are kept. No identifiers, email, free text, health details, URLs, referrers,
timestamps, cookies, persistent browser storage, or analytics provider calls.
Do Not Track / Global Privacy Control disable even those local counts.
Completion means only a successful **local form rehearsal**, not a subscriber.
External checkout counts remain zero while payment is disabled.
Do not wire a real analytics provider without a separate consent/privacy review.

## Tests
From the workspace root:

```sh
node --test artifacts/mockup-sandbox/tests/reflective-reset.test.mjs
```

The preview server must be running for the browser tests. Tests use synthetic
input, block external traffic, and do not contact the main application.

## Cost and evidence
No paid service, advertising, payment processor, or production mailing list was
activated for this preview. Platform usage is not a promise of zero total cost.
The $19 amount is a proposed pilot price, not revenue or a promise of earnings.
Do not rush launch gates to meet a next-day revenue target.

U.S. crisis guidance checked against https://988lifeline.org/ on 2026-10-08:
call or text 988; outside the U.S., use local crisis/emergency services.
