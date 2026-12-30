// Legal page content for /terms, /refund (and /help/billing), and /privacy.
// Source drafts: legal/terms.md, legal/refund.md, legal/privacy.md (keep them in sync).
// Inline syntax rendered by LegalDocument.tsx: **bold**, [label](/path), and {{CONTACT_EMAIL}}.
// Have a lawyer review this text before relying on it in production.
// Lawyer review is recommended. This comment is not shown on the public pages.

import { SUPPORT_EMAIL } from "@/config/supportEmail";

export const CONTACT_EMAIL = SUPPORT_EMAIL;

export type LegalSection = { id: string; heading: string; paragraphs?: string[]; bullets?: string[]; after?: string[] };
export type LegalDoc = { key: string; title: string; seoTitle: string; seoDescription: string; updated: string; summaryTitle: string; summary: string[]; sections: LegalSection[] };

export const TERMS: LegalDoc = {
  "key": "terms",
  "title": "Terms of Use",
  "seoTitle": "Terms of Use - MyMentalHealthBuddy",
  "seoDescription": "Terms of Use for MyMentalHealthBuddy, including subscription auto-renewal, cancellation, and refund terms.",
  "updated": "December 29, 2026",
  "summaryTitle": "The short version",
  "summary": [
    "MyMentalHealthBuddy offers educational wellness and self-reflection tools. It is not therapy or medical care.",
    "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).",
    "You must be 18 or older to use the app.",
    "**Paid subscriptions renew automatically** every month until you cancel. You can cancel anytime in [Account → Billing](/account/billing).",
    "Your first payment for a paid plan is covered by a 30-day money-back guarantee. See the [Refund Policy](/refund).",
    "California law governs these Terms."
  ],
  "sections": [
    {
      "id": "agreement",
      "heading": "1. Who we are and this agreement",
      "paragraphs": [
        "MyMentalHealthBuddy (the \"Service\"), available at mymentalhealthbuddy.com, is operated by **Aaliyah Draws Art LLC**, a California limited liability company (\"we,\" \"us,\" or \"our\"). The Service is part of MyMentalHealthBuddy family of brands.",
        "These Terms of Use (\"Terms\") are a legal agreement between you and Aaliyah Draws Art LLC. By creating an account, buying a plan, or using the Service, you agree to these Terms, our [Privacy Policy](/privacy), and our [Refund Policy](/refund). If you do not agree, please do not use the Service."
      ]
    },
    {
      "id": "eligibility",
      "heading": "2. You must be 18 or older",
      "paragraphs": [
        "The Service is only for adults. You must be at least 18 years old to create an account or use the Service. By using it, you confirm that you are 18 or older. If we learn that someone under 18 has an account, we will close it."
      ]
    },
    {
      "id": "not-medical-care",
      "heading": "3. Not a substitute for professional care",
      "paragraphs": [
        "The Service provides educational wellness content and self-reflection tools, such as mood check-ins, journaling, breathing exercises, and an AI companion called Lumi. **It is not therapy, counseling, medical care, diagnosis, or treatment, and it is not a substitute for care from a licensed professional.** Using the Service does not create a therapist-client, doctor-patient, or any other professional relationship.",
        "Lumi is software, not a person or a clinician. AI responses can be incomplete, wrong, or not right for your situation. Do not rely on the Service for medical, psychological, legal, or financial decisions. Any coaching or onboarding sessions included in a plan are educational and supportive only and are not therapy.",
        "Always talk to a qualified health professional about your physical or mental health, and do not delay or ignore professional advice because of something you read in the Service."
      ]
    },
    {
      "id": "crisis",
      "heading": "4. If you are in crisis",
      "paragraphs": [
        "The Service is not an emergency or crisis service and is not monitored in real time. If you are thinking about harming yourself or someone else, or you are in danger:"
      ],
      "bullets": [
        "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911.",
        "Or text HOME to 741741 (Crisis Text Line).",
        "**Call 911** or go to the nearest emergency room if there is immediate danger."
      ],
      "after": [
        "The Service may show crisis resources or pause certain features when it detects language that suggests risk. These safety features may not catch every situation, and they do not replace emergency help."
      ]
    },
    {
      "id": "account",
      "heading": "5. Your account",
      "paragraphs": [
        "You agree to give accurate information, keep your password private, and tell us right away at {{CONTACT_EMAIL}} if you think someone else has accessed your account. You are responsible for activity on your account. One person per account, please.",
        "The Service is only for adults 18 and older. By creating an account, you confirm that you are at least 18."
      ]
    },
    {
      "id": "plans",
      "heading": "6. Plans, prices, and payment",
      "paragraphs": [
        "Free costs $0. You can also subscribe to Pro. See the [Pricing page](/pricing) and checkout for current pricing."
      ],
      "bullets": [
        "**Pro:** $12.99/month, or $79.99/year. New Pro members get a 7-day free trial, cancel anytime before it ends.",
        "**Elite:** $29.99/month, coming soon and not available to buy yet."
      ],
      "after": [
        "Prices are in U.S. dollars and do not include any applicable taxes, which will be shown at checkout. Payments are processed by our payment provider, Stripe. We do not see or store your full card number. By buying a plan, you confirm that you are allowed to use the payment method you provide.",
        "If a payment fails, we or Stripe may retry it, and paid features may be paused until payment is made."
      ]
    },
    {
      "id": "auto-renewal",
      "heading": "7. Automatic renewal of subscriptions",
      "paragraphs": [
        "**Pro renews automatically until you cancel.** You authorize Stripe to charge the subscription price plus applicable tax on the first billing date shown at checkout and then monthly or yearly, depending on the plan you chose. A 7-day free trial, when offered, is not charged until the trial ends.",
        "Before you subscribe, we show you the price, how often you will be charged, that the subscription continues until you cancel, and how to cancel. After you subscribe, we will send you a confirmation by email that includes these terms and how to cancel.",
        "**Price changes.** If we change the price of your subscription, we will email you at least 7 days, and no more than 30 days, before the new price takes effect, and we will explain how to cancel. If you do not cancel before the change takes effect, the new price will apply starting with your next billing period."
      ]
    },
    {
      "id": "cancellation",
      "heading": "8. How to cancel",
      "paragraphs": [
        "You can cancel a subscription at any time, online, without contacting anyone:"
      ],
      "bullets": [
        "Sign in and go to [Account → Billing](/account/billing).",
        "Select **Manage Subscription**. This opens our secure billing portal, hosted by Stripe.",
        "Select **Cancel subscription** and confirm."
      ],
      "after": [
        "You can also cancel by emailing {{CONTACT_EMAIL}} from the email address on your account. There are no cancellation fees.",
        "When you cancel, no further renewal charges will be made. Your paid features stay active until the end of the billing period you already paid for, and then your account moves to the Free plan. Your journal entries and other content stay in your account unless you delete them. Canceling does not by itself give you a refund for the current period; see the [Refund Policy](/refund)."
      ]
    },
    {
      "id": "refunds",
      "heading": "9. Refunds",
      "paragraphs": [
        "Your first payment for any paid plan is covered by a **30-day money-back guarantee**. Our [Refund Policy](/refund) explains this guarantee, how renewal charges are handled, and how to ask for a refund. It is part of these Terms."
      ]
    },
    {
      "id": "your-content",
      "heading": "10. Your content",
      "paragraphs": [
        "You own what you write and upload, such as journal entries, mood check-ins, and messages (\"Your Content\"). You give us a limited permission to store, process, and display Your Content only as needed to run the Service for you, keep it safe and secure, and meet legal obligations. This includes sending relevant parts of Your Content to our service providers, such as our AI provider, when you use features that need them. Our [Privacy Policy](/privacy) explains this in detail.",
        "We do not sell Your Content and we do not use your journal or mood entries for advertising. If you post in a community area, such as an affirmation wall, other users can see that post."
      ]
    },
    {
      "id": "acceptable-use",
      "heading": "11. Acceptable use",
      "paragraphs": [
        "When using the Service, you agree not to:"
      ],
      "bullets": [
        "Break any law, or help anyone else break one.",
        "Harass, threaten, bully, or harm other people, or post hateful, sexually explicit, or violent content.",
        "Post content that encourages self-harm, suicide, or eating disorders, or that gives instructions for them.",
        "Pretend to be someone else, or share another person's private information without permission.",
        "Try to access another person's account or data, or any part of the Service you are not allowed to access.",
        "Probe, scan, or test our systems for weaknesses, or interfere with the Service, including by uploading malware or sending excessive automated requests.",
        "Scrape, copy, resell, or commercially use the Service or its content without our written permission.",
        "Use the Service to build a competing product, or to train AI models.",
        "Try to get the AI companion to produce harmful or illegal content."
      ],
      "after": [
        "We may remove content or limit, suspend, or close accounts that break these rules."
      ]
    },
    {
      "id": "ip",
      "heading": "12. Our content and intellectual property",
      "paragraphs": [
        "The Service, including its design, text, graphics, audio, software, and the names and logos of MyMentalHealthBuddy, Lumi, and MyMentalHealthBuddy, belongs to us or our licensors and is protected by law. We give you a personal, non-transferable, revocable permission to use the Service for your own non-commercial wellness use, following these Terms."
      ]
    },
    {
      "id": "third-parties",
      "heading": "13. Third-party services",
      "paragraphs": [
        "The Service relies on other companies, such as Stripe for payments, and may link to outside websites and resources. We are not responsible for third-party websites or services, and their own terms and privacy policies apply to your use of them."
      ]
    },
    {
      "id": "changes",
      "heading": "14. Changes to the Service or these Terms",
      "paragraphs": [
        "We may change, add, or remove features. If we make important changes to these Terms, we will let you know by email or in the app before they take effect. If you keep using the Service after changes take effect, you accept the updated Terms. Changes to the price of a subscription follow section 7."
      ]
    },
    {
      "id": "termination",
      "heading": "15. Closing your account",
      "paragraphs": [
        "You can stop using the Service and delete your account at any time. We may suspend or close your account if you break these Terms, if needed to protect you, other users, or the Service, or if required by law. If we close your account without a good reason related to your conduct, we will refund any prepaid fees for the time remaining in your billing period."
      ]
    },
    {
      "id": "disclaimers",
      "heading": "16. Disclaimers",
      "paragraphs": [
        "To the fullest extent the law allows, the Service is provided \"as is\" and \"as available.\" We do not promise that the Service will be uninterrupted, error-free, or always available, or that any content, including AI responses, is accurate, complete, or right for you. We do not promise any particular wellness, health, or emotional result."
      ]
    },
    {
      "id": "liability",
      "heading": "17. Limitation of liability",
      "paragraphs": [
        "To the fullest extent the law allows, Aaliyah Draws Art LLC and its owners, employees, and contractors will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost profits, lost data, or emotional distress, arising from or related to your use of the Service.",
        "To the fullest extent the law allows, our total liability for any claim related to the Service is limited to the greater of (a) the amount you paid us in the 12 months before the claim arose, or (b) $100.",
        "Nothing in these Terms limits liability that cannot be limited by law, such as liability for fraud, gross negligence, or willful misconduct, and nothing here takes away rights you have as a consumer that cannot be waived."
      ]
    },
    {
      "id": "indemnity",
      "heading": "18. Your responsibility",
      "paragraphs": [
        "To the extent the law allows, you agree to cover our reasonable costs, including reasonable legal fees, if a third party makes a claim against us because you broke these Terms or misused the Service."
      ]
    },
    {
      "id": "law",
      "heading": "19. Governing law and disputes",
      "paragraphs": [
        "These Terms are governed by the laws of the State of California, without regard to its conflict-of-law rules. Please contact us first at {{CONTACT_EMAIL}} so we can try to resolve any problem informally. Any dispute that we cannot resolve will be decided in the state or federal courts located in California, and you and we agree to the personal jurisdiction of those courts. Either of us may bring a qualifying claim in small claims court instead."
      ]
    },
    {
      "id": "general",
      "heading": "20. Other terms",
      "paragraphs": [
        "If any part of these Terms cannot be enforced, the rest stays in effect. If we do not enforce a part of these Terms right away, we can still enforce it later. You may not transfer your rights under these Terms. We may transfer ours, for example if the business is sold. These Terms, together with the Privacy Policy and Refund Policy, are the entire agreement between you and us about the Service."
      ]
    },
    {
      "id": "contact",
      "heading": "21. Contact us",
      "paragraphs": [
        "Aaliyah Draws Art LLC, California. Email: {{CONTACT_EMAIL}}."
      ]
    }
  ]
};

export const REFUND: LegalDoc = {
  "key": "refund",
  "title": "Refund Policy",
  "seoTitle": "Refund Policy - MyMentalHealthBuddy",
  "seoDescription": "30-day money-back guarantee on your first payment, and how to request a refund from MyMentalHealthBuddy.",
  "updated": "December 29, 2026",
  "summaryTitle": "The short version",
  "summary": [
    "**30-day money-back guarantee:** if you are not happy, ask within 30 days of your first payment for a paid plan and we will refund it in full.",
    "Forgot to cancel? Ask within 7 days of a renewal charge and we will refund that renewal.",
    "To ask for a refund, email {{CONTACT_EMAIL}} from the email address on your account."
  ],
  "sections": [
    {
      "id": "first-payment",
      "heading": "1. 30-day money-back guarantee on your first payment",
      "paragraphs": [
        "If you are not satisfied, you can get a full refund of your **first payment** for a paid plan if you ask within **30 days** of that payment. You do not need to give a reason.",
        "This guarantee applies once per person. It covers the first payment on your account, not later renewals."
      ]
    },
    {
      "id": "renewals",
      "heading": "2. Renewal charges",
      "paragraphs": [
        "Subscriptions renew automatically until you cancel (see our [Terms of Use](/terms)). Renewal charges are generally not refundable, but if you forgot to cancel, email us within **7 days** of a renewal charge and we will refund that renewal and cancel your subscription.",
        "In other situations, such as a technical problem that kept you from using paid features, we may offer a full or partial (prorated) refund. Just ask."
      ]
    },
    {
      "id": "how-to-request",
      "heading": "3. How to ask for a refund",
      "bullets": [
        "Email {{CONTACT_EMAIL}} from the email address on your account.",
        "Use the subject line \"Refund request.\"",
        "Include the date and amount of the charge. If you can, add the receipt number from your Stripe receipt email or the last 4 digits of the card you used."
      ],
      "after": [
        "We will reply within 2 business days to confirm."
      ]
    },
    {
      "id": "what-happens",
      "heading": "4. What happens after a refund",
      "paragraphs": [
        "When we refund a subscription payment, we also cancel that subscription so you are not charged again, and paid features end when the refund is issued. Your account moves to the Free plan, and your journal entries and other content stay in your account.",
        "We send refunds back to the original payment method through Stripe, usually within 5 business days after we approve the request. Your bank or card company may take another 5 to 10 business days to show the credit."
      ]
    },
    {
      "id": "cancel-vs-refund",
      "heading": "5. Canceling is different from a refund",
      "paragraphs": [
        "Canceling stops future charges. You can cancel anytime in [Account → Billing](/account/billing) by selecting **Manage Subscription**. Canceling does not by itself refund a charge you already paid. To get money back, follow the steps above."
      ]
    },
    {
      "id": "disputes",
      "heading": "6. Before you dispute a charge",
      "paragraphs": [
        "If something looks wrong on your statement, please email us first. We can usually fix it faster than a bank dispute."
      ]
    },
    {
      "id": "rights",
      "heading": "7. Your legal rights",
      "paragraphs": [
        "This policy does not limit any refund rights you have under the law."
      ]
    },
    {
      "id": "contact",
      "heading": "8. Contact us",
      "paragraphs": [
        "Aaliyah Draws Art LLC, California. Email: {{CONTACT_EMAIL}}."
      ]
    }
  ]
};

export const PRIVACY: LegalDoc = {
  "key": "privacy",
  "title": "Privacy Policy",
  "seoTitle": "Privacy Policy - MyMentalHealthBuddy",
  "seoDescription": "How MyMentalHealthBuddy collects, uses, shares, and protects your information, including journal and mood data, and your California privacy rights.",
  "updated": "December 29, 2026",
  "summaryTitle": "The short version",
  "summary": [
    "We collect what we need to run the app: your account details, what you choose to write or track, and basic technical data.",
    "Your journal and mood entries are private to your account. We do not use them for advertising.",
    "**We do not sell or share your personal information** for cross-context behavioral advertising.",
    "We use a small number of service providers, such as Stripe for payments and OpenAI for AI companion replies.",
    "You can access, export, correct, or delete your data. California residents have extra rights, described below."
  ],
  "sections": [
    {
      "id": "who-we-are",
      "heading": "1. Who we are",
      "paragraphs": [
        "MyMentalHealthBuddy (the \"Service\") is operated by **Aaliyah Draws Art LLC**, a California limited liability company (\"we,\" \"us,\" or \"our\"). We are responsible for the personal information described in this policy. Contact: {{CONTACT_EMAIL}}.",
        "We are not a healthcare provider, and the Service is not therapy or medical care. Because of this, HIPAA, the federal health-privacy law for healthcare providers and insurers, generally does not apply to the Service. We still treat your wellness information as sensitive and protect it as described here.",
        "There are no advertising trackers on the Service. We do not use advertising cookies or cross-site advertising pixels."
      ]
    },
    {
      "id": "what-we-collect",
      "heading": "2. Information we collect",
      "paragraphs": [
        "**Information you give us:**"
      ],
      "bullets": [
        "**Account details:** email address, display name, and password. We store passwords only in a scrambled (hashed) form that we cannot read. If you turn on two-step sign-in, we store the settings needed for it.",
        "**Wellness content:** mood check-ins, journal entries, reflections, goals, saved items, and similar things you choose to enter.",
        "**AI companion conversations:** the messages you send to Lumi and Lumi's replies.",
        "**Community posts:** anything you post in shared areas, such as an affirmation wall.",
        "**Messages to us:** support requests, contact form messages, feedback, and newsletter sign-ups.",
        "**Purchase details:** your plan, payment status, and a customer ID from Stripe. Stripe collects your card details directly. We never see or store your full card number.",
        "**Optional connected data:** if you choose to connect a supported health or fitness app or device, the data you allow it to share."
      ],
      "after": [
        "**Information collected automatically:** device and browser type, IP address, approximate location based on IP address, pages and features used, dates and times, and security and error logs. We use cookies and similar browser storage to keep you signed in, remember your settings and consent choices, and keep the Service secure. We do not use advertising cookies, advertising pixels, or cross-site tracking. If first-party analytics is turned on, we count visits, signups, trial starts, checkout successes, and cancellations. Those counts do not include journal entries, mood notes, or other health content."
      ]
    },
    {
      "id": "how-we-use",
      "heading": "3. How we use your information",
      "bullets": [
        "To provide the Service, including your journal, mood history, insights, and AI companion replies.",
        "To keep you safe, for example by showing crisis resources when your words suggest you may be at risk.",
        "To process payments, manage subscriptions, and send receipts, renewal reminders, and other account emails.",
        "To answer your questions and support requests.",
        "To protect accounts, prevent fraud and abuse, and fix errors.",
        "To understand how the Service is used and improve it, using combined or de-identified information where possible.",
        "To follow the law and enforce our [Terms of Use](/terms)."
      ],
      "after": [
        "We do not use your journal entries, mood data, or AI conversations for advertising, and we do not sell them."
      ]
    },
    {
      "id": "wellness-data",
      "heading": "4. Your journal and mood data",
      "paragraphs": [
        "Under California law, information about your mental or emotional health is \"sensitive personal information.\" We use it only to provide the Service you ask for, keep the Service safe and secure, and meet legal obligations. We do not use it to infer things about you for any other purpose.",
        "Your journal and mood entries are private to your account and are not shown to other users unless you choose to share them. Access by our team is limited to what is needed for support you request, safety, security, or legal reasons. When you use an AI feature, the relevant parts of your content are sent to our AI provider so it can generate a reply (see section 5)."
      ]
    },
    {
      "id": "cmia",
      "heading": "4a. California medical information privacy (CMIA)",
      "paragraphs": [
        "California's Confidentiality of Medical Information Act (CMIA) protects \"medical information.\" MyMentalHealthBuddy is a wellness and reflection tool, not a clinic or licensed health care provider.",
        "If a court or regulator treated this Service as a \"provider of health care\" for CMIA purposes, that would not make the Service a health care provider under other laws, and it would not make the Service medical care."
        // Lawyer review is recommended before treating this CMIA language as final.
      ]
    },
    {
      "id": "who-we-share-with",
      "heading": "5. Who we share information with",
      "paragraphs": [
        "We share personal information only with service providers that help us run the Service. They are allowed to use it only to provide their services to us:"
      ],
      "bullets": [
        "**Stripe:** payment processing, subscriptions, and the billing portal.",
        "**OpenAI:** generating AI companion replies. Your messages and relevant context are sent to OpenAI to create a response. OpenAI states that it does not use data sent through its business API to train its models by default. OpenAI may retain API data for up to 30 days for abuse monitoring, unless a zero-retention arrangement is approved.",
        "**Resend:** sending account, receipt, and other service emails.",
        "**Replit:** hosting the Service, including its database (provided through Neon) and file storage.",
        "**Error-monitoring and backup providers:** to find and fix technical problems and to keep secure backups of the Service."
      ],
      "after": [
        "We may also share information if the law requires it, to protect someone's safety in an emergency, to protect our rights, or as part of a business sale or merger, in which case this policy will continue to apply to your information."
      ]
    },
    {
      "id": "no-sale",
      "heading": "6. We do not sell or share your information",
      "paragraphs": [
        "We do not sell your personal information, and we do not \"share\" it for cross-context behavioral advertising, as those terms are defined under California law. We have not done so in the past 12 months. We treat a Global Privacy Control (GPC) browser signal as a request to opt out of sale and sharing."
      ]
    },
    {
      "id": "retention",
      "heading": "7. How long we keep information",
      "paragraphs": [
        "We keep your account information and content for as long as your account is open. If you delete your account, we delete or de-identify your personal information within 30 days, except:"
      ],
      "bullets": [
        "Copies in secure backups, which are deleted as the backups are replaced on a rolling schedule.",
        "Payment and tax records, which we and Stripe must keep for the time required by law.",
        "Limited security logs, and information we must keep to resolve disputes, prevent fraud, or follow the law."
      ]
    },
    {
      "id": "your-rights",
      "heading": "8. Your privacy rights",
      "paragraphs": [
        "Everyone can export or delete their data and close their account. California residents have these rights under the California Consumer Privacy Act (CCPA), as amended by the CPRA:"
      ],
      "bullets": [
        "**Know and access:** ask what personal information we collect, use, and disclose, and get a copy of it.",
        "**Delete:** ask us to delete your personal information, with some legal exceptions.",
        "**Correct:** ask us to fix inaccurate personal information.",
        "**Portability:** get your information in a usable format, for example by exporting your journal.",
        "**Opt out of sale or sharing:** we do not sell or share personal information.",
        "**Limit use of sensitive personal information:** we already use it only for the purposes allowed by law.",
        "**No discrimination:** we will not treat you differently for using your privacy rights."
      ],
      "after": [
        "**How to make a request:** use the export and delete options in your account settings, or email {{CONTACT_EMAIL}} from the email address on your account. We will verify your request, usually by confirming you control that email address, and respond within 45 days. You can use an authorized agent; we may ask for proof that the agent has your permission. California residents may also ask about disclosures to third parties for direct marketing (California's \"Shine the Light\" law); we do not make such disclosures."
      ]
    },
    {
      "id": "cmia",
      "heading": "California medical information",
      "paragraphs": [
        "For California residents, we treat journal entries, mood check-ins, and chat messages as medical information under the California Confidentiality of Medical Information Act. We do not sell this information. We do not disclose it to anyone without your authorization, except to service providers that help us run the feature you asked for, or when the law requires it."
      ]
    },
    {
      "id": "washington-health",
      "heading": "Washington consumer health data",
      "paragraphs": [
        "Washington residents can read the separate [Washington Consumer Health Data Privacy Policy](/washington-health-privacy)."
      ]
    },
    {
      "id": "security",
      "heading": "9. Security",
      "paragraphs": [
        "We use reasonable safeguards to protect your information, including encrypted connections (HTTPS), hashed passwords, access controls, and secure hosting. No system is perfectly secure, so please use a strong, unique password and turn on two-step sign-in if it is available to you."
      ]
    },
    {
      "id": "age",
      "heading": "10. Adults only",
      "paragraphs": [
        "The Service is only for people 18 and older. We do not knowingly collect personal information from anyone under 18. If we learn that we have, we will delete it."
      ]
    },
    {
      "id": "location",
      "heading": "11. Where we store information",
      "paragraphs": [
        "We are based in the United States, and your information is stored and processed in the United States."
      ]
    },
    {
      "id": "changes",
      "heading": "12. Changes to this policy",
      "paragraphs": [
        "If we make important changes to this policy, we will let you know by email or in the app before they take effect, and we will update the date at the top."
      ]
    },
    {
      "id": "contact",
      "heading": "13. Contact us",
      "paragraphs": [
        "Aaliyah Draws Art LLC, California. Email: {{CONTACT_EMAIL}}."
      ]
    }
  ]
};
