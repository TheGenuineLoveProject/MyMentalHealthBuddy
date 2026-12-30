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
          Account emails such as welcome and billing notices stay available. Optional digest emails can be turned off in Email Digest settings after you sign in.
        </p>
        <p className="mt-3">
          Questions: <a href="mailto:positivetalkspace@gmail.com">positivetalkspace@gmail.com</a>
        </p>
        <p className="mt-6">
          <Link href="/settings/email-digest" className="underline">Open Email Digest settings</Link>
        </p>
      </main>
    </div>
  );
}
