import { useState } from "react";
import { Link } from "wouter";
import SEO from "@/components/SEO";

export default function EmailUnsubscribe() {
  const token = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") || "" : "";
  const [status, setStatus] = useState(token ? "confirm" : "missing");
  const [message, setMessage] = useState(
    token
      ? "Confirm that you want to stop optional emails. Opening this page does not change your settings."
      : "This unsubscribe link is missing its token. Open the link from the email, or use the preferences page.",
  );

  async function confirmUnsubscribe() {
    setStatus("working");
    setMessage("Stopping optional emails…");
    try {
      const res = await fetch(`/api/email/unsubscribe?token=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 503) {
        setStatus("error");
        setMessage("Unsubscribe is temporarily unavailable. Please try again later.");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Unsubscribe failed");
      setStatus("done");
      setMessage("Optional emails are off. Account emails such as billing notices can still be sent.");
    } catch {
      setStatus("error");
      setMessage("This unsubscribe link could not be used. Open the link from the email, or contact support.");
    }
  }

  return (
    <div className="min-h-screen px-4 py-10" style={{ background: "var(--glp-paper, #faf9f6)" }}>
      <SEO title="Unsubscribe" description="Stop optional MyMentalHealthBuddy emails." noIndex />
      <main className="mx-auto max-w-xl">
        <h1 className="text-3xl font-semibold" style={{ color: "var(--glp-sage-deep)" }}>Email unsubscribe</h1>
        <p className="mt-4" data-testid="unsubscribe-status">{message}</p>
        {status === "confirm" ? (
          <button
            type="button"
            className="mt-6 rounded-md px-4 py-2 text-white"
            style={{ background: "var(--glp-sage-deep)" }}
            onClick={confirmUnsubscribe}
            data-testid="button-confirm-unsubscribe"
          >
            Stop optional emails
          </button>
        ) : null}
        {status !== "working" && status !== "confirm" ? (
          <p className="mt-6">
            <Link href="/email-preferences" className="underline">Email preferences</Link>
          </p>
        ) : null}
      </main>
    </div>
  );
}
