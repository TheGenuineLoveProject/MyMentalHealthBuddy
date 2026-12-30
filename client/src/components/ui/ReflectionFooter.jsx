/**
 * SafetyFooter - Unified safety messaging component
 * Variants: default, compact, prominent
 * 
 * Usage:
 *   <SafetyFooter /> - default variant
 *   <SafetyFooter variant="compact" /> - minimal for small tools
 *   <SafetyFooter variant="prominent" /> - highlighted for high-emotion pages
 */
import { Link } from 'wouter';
import NewsletterSignup from '../NewsletterSignup';

const DISCLAIMER = {
  default: "This tool supports self-reflection and emotional awareness. It is not therapy, medical advice, or crisis intervention. You can pause or stop at any time.",
  compact: "For reflection support, not clinical care. Stop anytime.",
  prominent: "Important: MyMentalHealthBuddy provides educational and reflective tools only. We do not diagnose, treat, or provide therapy. You are in control — skip any step that doesn't feel right, and pause or stop at any time. If you are experiencing a mental health crisis, please contact a professional or crisis service immediately."
};

export default function SafetyFooter({ 
  variant = "default", 
  showCrisis = true, 
  showDisclaimer = true,
  className = "" 
}) {
  const baseStyles = {
    default: "mt-8 p-4 bg-[var(--glp-sage-10)] rounded-lg text-sm text-[var(--glp-text-secondary)]",
    compact: "mt-4 p-2 text-xs text-[var(--glp-text-muted)] text-center",
    prominent: "mt-8 p-6 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl"
  };

  return (
    <footer 
      role="contentinfo" 
      aria-label="Safety information"
      data-testid="safety-footer"
      className={`${baseStyles[variant]} ${className}`}
    >
      {showDisclaimer && (
        <p className={variant === "prominent" ? "font-medium mb-3" : "mb-2"}>
          {DISCLAIMER[variant]}
        </p>
      )}
      
      {showCrisis && (
        <div className={`flex flex-wrap gap-4 mt-3 ${variant === "compact" ? "justify-center" : ""}`}>
          <span className="font-medium">Need support?</span>
          <a 
            href="tel:988"
            aria-label="Call 988, Suicide and Crisis Lifeline"
            className="safety-footer__crisis-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded"
            data-testid="crisis-988"
          >
            Call 988
          </a>
          <a
            href="sms:988"
            className="safety-footer__crisis-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded"
            aria-label="Text 988, Suicide and Crisis Lifeline"
            data-testid="crisis-text-988"
          >
            Text 988
          </a>
          <span className="text-[var(--glp-text-muted)]" aria-hidden="true">|</span>
          <a 
            href="sms:741741?&body=HOME"
            aria-label="Text HOME to 741741, Crisis Text Line"
            className="safety-footer__crisis-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded"
            data-testid="crisis-741741"
          >
            Text HOME to 741741
          </a>
        </div>
      )}
      
      {variant !== "compact" ? <NewsletterSignup variant="footer" source="footer" /> : null}
      <div className={`safety-footer__secondary mt-3 text-xs flex flex-wrap items-center gap-2 ${variant === "compact" ? "justify-center" : ""}`}>
        <Link href="/blog" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded" data-testid="link-footer-blog">
          Blog
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <Link href="/newsletter" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded" data-testid="link-footer-newsletter">
          Newsletter
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <Link href="/disclaimer" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded">
          Disclaimer
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <Link href="/privacy" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded">
          Privacy
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <Link href="/crisis" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded">
          Crisis Resources
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <Link href="/contact" className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded" data-testid="link-footer-contact">
          Contact
        </Link>
        <span className="safety-footer__secondary-sep" aria-hidden="true">·</span>
        <a
          href="https://www.facebook.com/thegenuineloveproject"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Facebook (opens in a new tab)"
          data-testid="footer-social-facebook"
          className="safety-footer__secondary-link hover:underline focus-visible:outline-none focus-visible:ring-2 rounded"
        >
          Facebook
        </a>
        <a href="mailto:positivetalkspace@gmail.com" className="safety-footer__secondary-link hover:underline">positivetalkspace@gmail.com</a>
      </div>
      <p className="mt-2 text-xs">MyMentalHealthBuddy is operated by Aaliyah Draws Art LLC. Not a substitute for professional care. In crisis, call or text 988.</p>
    </footer>
  );
}
