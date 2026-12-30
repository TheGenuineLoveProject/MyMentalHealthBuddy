import { useEffect, useState } from "react";

const LABELS = {
  visit: "Visits",
  signup: "Signups",
  trial_start: "Trial starts",
  checkout_success: "Checkout successes",
  cancel: "Cancels",
};

export default function FunnelAdmin() {
  const [counts, setCounts] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/funnel/admin", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Unable to load funnel counts");
        return res.json();
      })
      .then((data) => setCounts(data.counts || {}))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Funnel counts</h1>
      <p className="mt-2 text-sm">First-party counts only. No journal or health content is stored.</p>
      {error ? <p className="mt-4" role="alert">{error}</p> : null}
      <ul className="mt-6 space-y-2">
        {Object.entries(LABELS).map(([key, label]) => (
          <li key={key} className="flex justify-between rounded-lg border px-4 py-3">
            <span>{label}</span>
            <strong>{counts ? counts[key] || 0 : "…"}</strong>
          </li>
        ))}
      </ul>
    </main>
  );
}
