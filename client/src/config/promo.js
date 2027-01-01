// Pro free trial, read from the server so the page always matches what checkout does.
// The server decides (PRO_TRIAL_DAYS, default 7). 0 means no trial.
import { useEffect, useState } from "react";

let cached = null;
let pending = null;

function fetchProTrialDays() {
  if (cached !== null) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch("/api/billing/plans", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const days = Number(data?.promo?.proTrialDays) || 0;
        cached = days > 0 ? days : 0;
        return cached;
      })
      .catch(() => {
        pending = null;
        return 0;
      });
  }
  return pending;
}

export function useProTrialDays() {
  const [days, setDays] = useState(cached ?? 0);
  useEffect(() => {
    let alive = true;
    fetchProTrialDays().then((d) => {
      if (alive) setDays(d);
    });
    return () => {
      alive = false;
    };
  }, []);
  return days;
}

// Distinguishes "not loaded yet" from a confirmed 0-day offer so sign-in
// copy does not claim there is no trial while /api/billing/plans is in flight.
export function useProTrialOffer() {
  const [offer, setOffer] = useState(() => (
    cached === null ? { days: 0, ready: false } : { days: cached, ready: true }
  ));
  useEffect(() => {
    let alive = true;
    fetchProTrialDays().then((days) => {
      if (!alive) return;
      setOffer({ days, ready: cached !== null });
    });
    return () => {
      alive = false;
    };
  }, []);
  return offer;
}

// 7 -> "7 days", 30 -> "1 month"
export function formatTrialLength(days) {
  if (days > 0 && days % 30 === 0) {
    const months = days / 30;
    return months === 1 ? "1 month" : `${months} months`;
  }
  return `${days} days`;
}
