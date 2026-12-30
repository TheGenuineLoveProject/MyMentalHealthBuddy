import {
  CALL_911_HREF,
  CALL_988_HREF,
  CRISIS_LINE,
  CRISIS_TEXT_LINE,
  TEXT_988_HREF,
  TEXT_HOME_HREF,
} from "@shared/crisisCopy.mjs";

export default function CrisisNotice({ className = "" }) {
  return (
    <div className={className} data-testid="crisis-notice">
      <p>{CRISIS_LINE}</p>
      <p>{CRISIS_TEXT_LINE}</p>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        <a href={CALL_988_HREF} aria-label="Call 988, Suicide and Crisis Lifeline">Call 988</a>
        <a href={TEXT_988_HREF} aria-label="Text 988, Suicide and Crisis Lifeline">Text 988</a>
        <a href={TEXT_HOME_HREF} aria-label="Text HOME to 741741, Crisis Text Line">Text HOME to 741741</a>
        <a href={CALL_911_HREF} aria-label="Call 911 for immediate danger">Call 911</a>
        <a href="/crisis" aria-label="Open crisis resources">Crisis resources</a>
      </p>
    </div>
  );
}
