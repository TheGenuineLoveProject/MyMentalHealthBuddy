import { CALL_988_HREF, TEXT_988_HREF, TEXT_HOME_HREF } from "@/lib/crisisLinks";
import { CRISIS_TEXT_LINE } from "@shared/crisisCopy.mjs";

export default function CrisisCtaLinks({ className = "" }) {
  return (
    <span className={`inline-flex flex-wrap gap-2 ${className}`} data-testid="crisis-cta-links">
      <a href={CALL_988_HREF} aria-label="Call 988, Suicide and Crisis Lifeline">
        Call 988
      </a>
      <a href={TEXT_988_HREF} aria-label="Text 988, Suicide and Crisis Lifeline">
        Text 988
      </a>
      <a href={TEXT_HOME_HREF} aria-label="Text HOME to 741741, Crisis Text Line">
        Text HOME to 741741
        <span className="sr-only">{CRISIS_TEXT_LINE}</span>
      </a>
      <a href="tel:911" aria-label="Call 911 for immediate danger">
        Call 911
      </a>
      <a href="/crisis" aria-label="Open crisis resources">
        Crisis resources
      </a>
    </span>
  );
}
