import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/queryClient";

export default function HealthConsentControls() {
  const [enabled, setEnabled] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    apiRequest("GET", "/api/health-consent")
      .then((data) => setEnabled(Boolean(data?.healthDataConsent)))
      .catch(() => setEnabled(null));
  }, []);

  async function withdraw() {
    const data = await apiRequest("POST", "/api/health-consent/withdraw", {});
    setEnabled(Boolean(data?.healthDataConsent));
    setMessage("Health data consent is off. New journal, mood, and check-in entries will not be saved until you turn it back on. You can still export or delete existing data.");
  }

  async function grant() {
    const data = await apiRequest("POST", "/api/health-consent/grant", { healthDataConsent: true });
    setEnabled(Boolean(data?.healthDataConsent));
    setMessage("Health data consent is on.");
  }

  return (
    <div className="mt-4" data-testid="health-consent-controls">
      <p className="text-sm mb-2">
        Journal, mood, and check-in entries are health-related. You can withdraw consent at any time.
      </p>
      {enabled ? (
        <button type="button" className="underline" onClick={withdraw} data-testid="button-withdraw-health-consent">
          Withdraw health data consent
        </button>
      ) : (
        <button type="button" className="underline" onClick={grant} data-testid="button-grant-health-consent">
          Turn health data consent back on
        </button>
      )}
      {message ? <p className="text-sm mt-2" role="status">{message}</p> : null}
    </div>
  );
}
