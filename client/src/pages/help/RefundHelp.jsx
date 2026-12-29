import LegalDocument from "@/legal/LegalDocument";
import { REFUND } from "@/legal/legalContent";

// Served at /refund and /help/billing.
export default function RefundHelp() {
  return <LegalDocument doc={REFUND} />;
}
