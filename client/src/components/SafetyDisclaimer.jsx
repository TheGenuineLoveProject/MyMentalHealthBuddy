/**
 * SafetyDisclaimer.jsx - Legal-safe wellness disclaimer component
 * 
 * Features:
 * - Not medical advice notice
 * - Crisis routing link
 * - Stop/pause messaging
 * - Trauma-informed, permission-based language
 */

import { Link } from 'wouter';
import { AlertTriangle, Phone, ExternalLink } from 'lucide-react';
import styles from './SafetyDisclaimer.module.css';
import { OfficialLumi } from "@/lumi-registry";
import CrisisCopyBlock from "@/components/CrisisNotice.jsx";

export function SafetyDisclaimer({
  variant = 'default',
  showCrisisLink = true,
  customMessage,
  className = ''
}) {
  const messages = {
    default: "This content is for educational and supportive purposes only, not medical advice. If you're experiencing a mental health crisis, please seek professional help.",
    practice: "These practices are supportive tools, not medical treatment. If you feel overwhelmed, it's okay to pause or stop.",
    content: "This information is educational and may not apply to everyone. Consider consulting a healthcare provider for personalized guidance."
  };

  return (
    <aside 
      className={`${styles.disclaimer} ${styles[variant]} ${className}`}
      role="complementary"
      aria-label="Important safety information"
    >
      <div
        className={styles.iconWrapper}
        aria-hidden="true"
        style={{
          flexShrink: 0,
          background: 'radial-gradient(circle at 50% 55%, var(--glp-sage-10, #e8efe8) 0%, transparent 72%)',
          borderRadius: '50%',
        }}
      >
        <OfficialLumi
          variant="LUMI_COMPANION"
          scene="safety-disclaimer-support"
          position="inline"
          widthPx={32}
          decorative
          motion="reduced"
          data-testid="img-disclaimer-lumi"
        />
      </div>
      
      <div className={styles.content}>
        <p className={styles.text}>
          {customMessage || messages[variant]}
        </p>
        
        {showCrisisLink && (
          <div className={styles.crisisLinks}>
            <Link href="/crisis" className={styles.crisisLink} data-testid="link-crisis-resources">
              <Phone className={styles.linkIcon} aria-hidden="true" />
              Crisis Resources
            </Link>
            <CrisisCopyBlock />
            <a 
              href="tel:988" 
              className={styles.crisisLink}
              data-testid="link-crisis-988"
            >
              <ExternalLink className={styles.linkIcon} aria-hidden="true" />
              Call 988
            </a>
            <a href="tel:911" className={styles.crisisLink}>
              Call 911
            </a>
          </div>
        )}
      </div>
    </aside>
  );
}

export function NotMedicalAdvice({ className = '' }) {
  return (
    <p className={`${styles.notMedicalAdvice} ${className}`}>
      <AlertTriangle className={styles.smallIcon} aria-hidden="true" />
      <span>Not medical advice. For informational purposes only.</span>
    </p>
  );
}

export function CrisisNotice({ className = '' }) {
  return (
    <div className={`${styles.crisisNotice} ${className}`}>
      <CrisisCopyBlock />
    </div>
  );
}

export default SafetyDisclaimer;
