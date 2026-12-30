import { useEffect, useState } from "react";
import { Link } from "wouter";
import SEO from "@/components/SEO";

export default function EmailUnsubscribe() {
  const [status, setStatus] = useState("working");
  const [message, setMessage] = useState("Stopping optional emails…");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!token) {
      setStatus("missing");
      setMessage("This unsubscribe link is missing its token. Open the link from the email, or use the preferences page.");
      return;
    }
    fetch(`/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Unsubscribe failed");
        setStatus("done");
        setMessage("Optional emails are off. Account emails such as billing notices can still be sent.");
      })
      .catch((error) => {
        setStatus("error");
        setMessage("This unsubscribe link could not be used. Open the link from the email, or contact support.");
      });
  }, []);

  return (
    <div className="min-h-screen px-4 py-10" style={{ background: "var(--glp-paper, #faf9f6)" }}>
      <SEO title="Unsubscribe" description="Stop optional MyMentalHealthBuddy emails." noIndex />
      <main className="mx-auto max-w-xl">
        <h1 className="text-3xl font-semibold" style={{ color: "var(--glp-sage-deep)" }}>Email unsubscribe</h1>
        <p className="mt-4" data-testid="unsubscribe-status">{message}</p>
        {status !== "working" ? (
          <p className="mt-6">
            <Link href="/email-preferences" className="underline">Email preferences</Link>
          </p>
        ) : null}
      </main>
    </div>
  );
}
