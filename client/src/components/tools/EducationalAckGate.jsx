import { useEffect, useState } from "react";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { markEducationalAck } from "@/lib/educationalAckStatus";
import CrisisCtaLinks from "@/components/CrisisCtaLinks";
import SelfCheckAckGate, { SELF_CHECK_NOTICE } from "@/components/tools/SelfCheckAckGate";

export const EDUCATIONAL_NOTICE_VERSION = "2026-12-30.1";

export default function EducationalAckGate({ children }) {
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest("GET", "/api/educational-ack")
      .then((data) => {
        if (cancelled) return;
        const current = data?.acknowledged === true && data?.noticeVersion === EDUCATIONAL_NOTICE_VERSION;
        markEducationalAck(current);
        setStatus(current ? "ready" : "needed");
      })
      .catch(() => {
        if (!cancelled) setStatus("needed");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function acknowledge() {
    setError("");
    try {
      const data = await apiRequest("POST", "/api/educational-ack", {
        acknowledged: true,
        noticeVersion: EDUCATIONAL_NOTICE_VERSION,
      });
      if (data?.acknowledged === true && data?.noticeVersion === EDUCATIONAL_NOTICE_VERSION) {
        markEducationalAck(true);
        setStatus("ready");
        return;
      }
      setStatus("needed");
    } catch (err) {
      setError(err.message || "The acknowledgement could not be saved. Please try again.");
      setStatus("needed");
    }
  }

  if (status === "ready") return children;

  return (
    <div className="min-h-screen v28-paper-bg">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link href="/crisis" className="text-sm font-medium text-rose-700 underline" data-testid="link-gate-crisis">
            Crisis support
          </Link>
          <CrisisCtaLinks />
          <a href="tel:911" aria-label="Call 911 for immediate danger">Call 911</a>
        </div>
        {status === "loading" ? (
          <p className="text-sm text-slate-600" data-testid="educational-ack-loading">Checking acknowledgement…</p>
        ) : (
          <>
            <SelfCheckAckGate testidPrefix="educational" onStart={acknowledge} />
            {error ? <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p> : null}
            <p className="sr-only">{SELF_CHECK_NOTICE}</p>
          </>
        )}
      </div>
    </div>
  );
}
