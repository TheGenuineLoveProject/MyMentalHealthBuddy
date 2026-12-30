export function isBillingSuccessSearch(search = "") {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return params.get("billing") === "success";
}

export function formatPlanDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function buildProSuccessState({
  plan = "pro",
  status = "active",
  trialEnd = null,
  currentPeriodEnd = null,
} = {}) {
  const trialDate = formatPlanDate(trialEnd);
  const periodDate = formatPlanDate(currentPeriodEnd);
  const trialing = status === "trialing" || Boolean(trialDate);
  return {
    title: "Your Pro plan is on",
    summary: "Pro removes the daily limit on AI companion messages. Everything in Free stays included.",
    includes: [
      "Unlimited AI companion messages",
      "Mood tracking, journaling, daily reflection, and guided journaling",
      "Calming Scenes, check-ins, and crisis resources",
    ],
    trialLine: trialing
      ? (trialDate
        ? `Your free trial ends on ${trialDate}. After that, Pro is $12.99/month or $79.99/year unless you cancel.`
        : "Your 7-day free trial is active. Cancel anytime before it ends in Account → Billing → Manage subscription.")
      : (periodDate
        ? `Your current Pro period runs through ${periodDate}.`
        : "Your Pro plan is active."),
    chargeLine: trialing
      ? (trialDate
        ? `The first charge is on ${trialDate} if you stay subscribed. A $0 trial invoice does not send a separate payment receipt.`
        : "A card is required for the trial. The first charge happens when the trial ends unless you cancel.")
      : "Manage payment details and receipts in Account → Billing.",
    manageLine: "Manage or cancel anytime in Account → Billing → Manage subscription.",
    startHere: [
      { href: "/chat", label: "AI companion" },
      { href: "/journal", label: "Journal" },
      { href: "/calming-scenes", label: "Calming Scenes" },
      { href: "/anxiety", label: "A learning topic" },
      { href: "/state", label: "Check-in" },
    ],
    plan,
  };
}

export const FREE_START_HERE = [
  { href: "/chat", label: "AI companion", detail: "3 free messages per day" },
  { href: "/journal", label: "Journal", detail: "Write privately at your pace" },
  { href: "/calming-scenes", label: "Calming Scenes", detail: "Look at a quiet scene and pause anytime" },
  { href: "/anxiety", label: "A learning topic", detail: "Short educational reading" },
  { href: "/state", label: "Check-in", detail: "Name how you feel today" },
];

export const PRO_START_HERE = [
  { href: "/chat", label: "AI companion", detail: "Unlimited messages on Pro" },
  { href: "/journal", label: "Journal", detail: "Write privately at your pace" },
  { href: "/calming-scenes", label: "Calming Scenes", detail: "Look at a quiet scene and pause anytime" },
  { href: "/anxiety", label: "A learning topic", detail: "Short educational reading" },
  { href: "/state", label: "Check-in", detail: "Name how you feel today" },
];
