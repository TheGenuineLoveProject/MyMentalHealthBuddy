import { Link } from "wouter";
import SEO from "@/components/SEO";

export default function EmailPreferences() {
  return (
    <div className="min-h-screen px-4 py-10" style={{ background: "var(--glp-paper, #faf9f6)" }}>
      <SEO
        title="Email preferences"
        description="Manage MyMentalHealthBuddy email preferences."
        noIndex
      />
      <main className="mx-auto max-w-xl">
        <h1 className="text-3xl font-semibold" style={{ color: "var(--glp-sage-deep)" }}>Email preferences</h1>
        <p className="mt-4">
          Optional emails can be stopped with the unsubscribe link in the message. That link works without signing in.
        </p>
        <p className="mt-3">
          Questions: <a href="mailto:positivetalkspace@gmail.com">positivetalkspace@gmail.com</a>
        </p>
        <p className="mt-6">
          If you are signed in, you can also change digest settings in your account.
        </p>
      </main>
    </div>
  );
}
