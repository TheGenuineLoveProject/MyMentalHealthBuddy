import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Calendar, Mail, Sparkles } from "lucide-react";
import SEO from "../components/SEO";
import SafetyFooter from "../components/ui/ReflectionFooter";
import { SUPPORT_EMAIL } from "@/config/supportEmail";

const OWNER_EMAIL = SUPPORT_EMAIL;

export default function EliteOnboarding() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["/api/billing/elite-onboarding"],
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F1E8)" }}>
        <main className="container mx-auto max-w-3xl px-4 py-12">
          <p>Checking Elite access…</p>
        </main>
      </div>
    );
  }

  if (error || data?.allowed !== true) {
    return (
      <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F1E8)" }}>
        <SEO title="Elite onboarding - MyMentalHealthBuddy" description="Elite onboarding is available to active Elite members." />
        <main className="container mx-auto max-w-3xl px-4 py-12">
          <h1 className="text-3xl font-bold" style={{ color: "var(--glp-sage-deep)" }}>Elite onboarding</h1>
          <p className="mt-4">This booking page is available to active Elite members.</p>
          <p className="mt-6 text-sm">
            <Link href="/account/billing" className="underline" style={{ color: "var(--glp-sage-deep)" }}>
              Back to billing
            </Link>
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "var(--glp-paper, #F7F1E8)" }}>
      <SEO
        title="Elite onboarding - MyMentalHealthBuddy"
        description="Book your Elite 1-on-1 onboarding and human coaching session."
      />
      <main className="container mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-medium" style={{ color: "var(--glp-sage-deep)" }}>Elite</p>
        <h1 className="mt-2 text-3xl font-bold" style={{ color: "var(--glp-sage-deep)" }}>
          Book your 1-on-1 onboarding
        </h1>
        <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--glp-ink)" }}>
          Elite includes unlimited AI companion messages plus a human coaching and onboarding session with Maria Landa.
          Use the steps below to book that session.
        </p>

        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm" style={{ border: "1px solid var(--glp-sage-20)" }}>
          <h2 className="flex items-center gap-2 text-xl font-semibold" style={{ color: "var(--glp-sage-deep)" }}>
            <Calendar className="h-5 w-5" aria-hidden="true" />
            How to book
          </h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed" style={{ color: "var(--glp-ink)" }}>
            <li>Email {OWNER_EMAIL} with the subject line “Elite onboarding”.</li>
            <li>Include the email on your MyMentalHealthBuddy account and two or three times that work for you.</li>
            <li>Maria will reply to confirm a 1-on-1 onboarding session and the coaching follow-up.</li>
          </ol>
          <a
            href={`mailto:${OWNER_EMAIL}?subject=${encodeURIComponent("Elite onboarding")}`}
            className="mt-6 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white"
            style={{ background: "var(--glp-sage-deep)" }}
            data-testid="link-elite-book"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            Email to book onboarding
          </a>
        </section>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm" style={{ border: "1px solid var(--glp-sage-20)" }}>
          <h2 className="flex items-center gap-2 text-xl font-semibold" style={{ color: "var(--glp-sage-deep)" }}>
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            What Elite includes today
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm" style={{ color: "var(--glp-ink)" }}>
            <li>Unlimited AI companion messages</li>
            <li>Voice affirmations</li>
            <li>1-on-1 onboarding and human coaching with Maria</li>
          </ul>
        </section>

        <p className="mt-8 text-sm">
          <Link href="/account/billing" className="underline" style={{ color: "var(--glp-sage-deep)" }}>
            Back to billing
          </Link>
        </p>
      </main>
      <SafetyFooter />
    </div>
  );
}
