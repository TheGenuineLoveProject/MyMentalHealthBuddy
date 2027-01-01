import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/queryClient";
import { allowIntentionalLeave } from "@/lib/intentionalLeave";

const NOTICE_COPY = "Your last payment didn't go through. Update your card to keep Pro.";

export default function PastDueNotice() {
  const { billingFlag } = useAuth();
  const [opening, setOpening] = useState(false);
  const [portalError, setPortalError] = useState("");

  if (billingFlag !== "past_due") return null;

  const openPortal = async () => {
    if (opening) return;
    setOpening(true);
    setPortalError("");
    try {
      const data = await apiRequest("POST", "/api/billing/portal");
      const url = data?.url || data?.data?.url;
      if (url) {
        allowIntentionalLeave();
        window.location.href = url;
        return;
      }
      setPortalError("The billing page could not be opened. Please try again.");
    } catch {
      setPortalError("The billing page could not be opened. Please try again.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <div
      role="status"
      data-testid="past-due-notice"
      className="past-due-notice"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "0.75rem",
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        marginBottom: "1.25rem",
        padding: "0.875rem 1rem",
        borderRadius: "1rem",
        border: "1px solid var(--glp-sage-20, rgba(95, 138, 110, 0.2))",
        background: "var(--glp-paper, #F7F1E8)",
        color: "var(--glp-sage-deep, #2F5D5D)",
        overflowWrap: "anywhere",
      }}
    >
      <p
        style={{
          flex: "1 1 12rem",
          minWidth: 0,
          margin: 0,
          fontSize: "0.95rem",
          lineHeight: 1.5,
        }}
      >
        {NOTICE_COPY}
      </p>
      <button
        type="button"
        onClick={openPortal}
        disabled={opening}
        aria-busy={opening ? "true" : "false"}
        data-testid="button-update-card"
        style={{
          flex: "0 1 auto",
          minHeight: "44px",
          minWidth: "44px",
          padding: "0.625rem 1.125rem",
          border: "none",
          borderRadius: "999px",
          background: "var(--glp-sage-deep, #2F5D5D)",
          color: "#ffffff",
          fontWeight: 600,
          fontSize: "0.95rem",
          cursor: opening ? "wait" : "pointer",
        }}
      >
        {opening ? "Opening…" : "Update card"}
      </button>
      {portalError ? (
        <p
          style={{
            flex: "1 1 100%",
            margin: 0,
            fontSize: "0.875rem",
            lineHeight: 1.45,
          }}
        >
          {portalError}
        </p>
      ) : null}
    </div>
  );
}
