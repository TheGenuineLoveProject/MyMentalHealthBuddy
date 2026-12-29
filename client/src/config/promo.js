// Pro free-period promo, read from the server so the page always matches what checkout does.
// The server decides (PRO_TRIAL_DAYS and PRO_TRIAL_END_DATE secrets). 0 means no promo.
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

// 90 -> "3 months", 14 -> "14 days"
export function formatTrialLength(days) {
  if (days > 0 && days % 30 === 0) {
    const months = days / 30;
    return months === 1 ? "1 month" : `${months} months`;
  }
  return `${days} days`;
}
