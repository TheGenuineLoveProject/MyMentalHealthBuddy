import { useEffect } from "react";
import { recordFunnelEvent } from "@/lib/funnel";

export default function FunnelBeacon() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    recordFunnelEvent("visit");
    if (params.get("billing") === "success") recordFunnelEvent("checkout_success");
    if (params.get("canceled") === "true") recordFunnelEvent("cancel");
  }, []);
  return null;
}
