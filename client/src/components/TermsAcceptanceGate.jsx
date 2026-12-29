import { useState } from "react";
import { Link } from "wouter";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../lib/queryClient";

export default function TermsAcceptanceGate({ children }) {
  const { user, isAuthenticated, login, token } = useAuth();
  const signedIn = typeof isAuthenticated === "function" ? isAuthenticated() : Boolean(isAuthenticated);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!signedIn || user?.termsAcceptedAt) return children;

  async function onAccept(event) {
    event.preventDefault();
    if (!checked || saving) {
      setError("Confirm that you are 18 or older and agree to the Terms and Privacy Policy.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await apiRequest("POST", "/api/auth/accept-terms", { acceptedAgeAndTerms: true });
      if (!data?.ok || !data?.user) throw new Error("Acceptance was not saved");
      login(token, data.user);
    } catch (err) {
      setError(err?.message || "Could not save your acceptance. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: "var(--glp-paper, #faf9f7)" }}>
      <form onSubmit={onAccept} className="w-full max-w-md rounded-2xl p-6" style={{ background: "#fff", border: "1px solid var(--glp-sage-20, #d8e6d3)" }}>
        <h1 className="text-xl font-bold mb-3" style={{ color: "var(--glp-sage-deep, #2f6b4f)" }}>Before you continue</h1>
        <p className="text-sm mb-4">MyMentalHealthBuddy is for adults. Please confirm the following to use your account.</p>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            data-testid="checkbox-age-terms-gate"
            style={{ marginTop: "0.2rem", width: "1.15rem", height: "1.15rem", minHeight: "1.15rem", flexShrink: 0 }}
          />
          <span>
            I am 18 or older and agree to the{" "}
            <Link href="/terms" className="underline">Terms</Link>
            {" "}and{" "}
            <Link href="/privacy" className="underline">Privacy Policy</Link>
          </span>
        </label>
        {error && <p className="text-xs mt-2" style={{ color: "#b13c3c" }} role="alert">{error}</p>}
        <button type="submit" disabled={saving} className="mt-4 w-full rounded-lg py-3 font-semibold text-white" style={{ background: "var(--glp-sage-deep, #2f6b4f)" }}>
          {saving ? "Saving…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
