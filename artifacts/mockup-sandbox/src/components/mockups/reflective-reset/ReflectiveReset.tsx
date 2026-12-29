import { useEffect, useRef, useState, type FormEvent } from 'react';
import { trackPreviewEvent } from './_shared/analytics';
import './_group.css';

export function ReflectiveReset() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const pageViewed = useRef(false);
  const priceViewed = useRef(false);
  const interestStarted = useRef(false);
  const priceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pageViewed.current) {
      pageViewed.current = true;
      trackPreviewEvent('page_view');
    }
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !priceViewed.current) {
        priceViewed.current = true;
        trackPreviewEvent('pricing_view');
        observer.disconnect();
      }
    }, { threshold: 0.2 });
    if (priceRef.current) observer.observe(priceRef.current);
    return () => observer.disconnect();
  }, []);

  function completePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity() || !consent || !email.trim()) return;
    trackPreviewEvent('waitlist_completion');
    setEmail('');
    setConsent(false);
    setConfirmation('Preview complete. No email was sent or saved; you have not joined a live waitlist.');
  }

  return (
    <div className="rr" id="rr-top">
      <a className="rr-skip" href="#rr-main">Skip to content</a>
      <div className="rr-review">OWNER REVIEW · Unpublished preview. Checkout is disabled. Nothing is sent or saved.</div>
      <header className="rr-wrap rr-nav">
        <a href="#rr-top" className="rr-brand"><span aria-hidden="true" />Positive Talk Space</a>
        <nav className="rr-nav-links" aria-label="Page sections">
          <a href="#rr-inside">Inside the workbook</a>
          <a href="#rr-pilot">The pilot</a>
        </nav>
      </header>
      <main id="rr-main" tabIndex={-1}>
        <section className="rr-wrap rr-hero" aria-labelledby="rr-title">
          <div>
            <p className="rr-eyebrow">A little structure. Room to be yourself.</p>
            <h1 id="rr-title">Reflective Reset<br /><em>Starter Kit</em></h1>
            <p className="rr-lead">A self-paced, seven-day educational reflection workbook. A place to pause, put a few thoughts on paper, and choose a small next step.</p>
            <p className="rr-description">No pressure to disclose, perform, or heal. Your notes stay yours. Your pace is enough.</p>
            <a className="rr-button" href="#rr-inside">Take a look inside <span aria-hidden="true">↗</span></a>
            <p className="rr-hero-note">For adults · Self-directed · No subscription</p>
          </div>
          <figure className="rr-art">
            <div className="rr-book" aria-hidden="true">
              <div className="rr-book-brand">Positive Talk Space</div>
              <div className="rr-book-title">Reflective<br />Reset<br /><em>Starter Kit</em></div>
              <div className="rr-book-subtitle">Seven days. At your own pace.</div>
              <div className="rr-book-lines"><i /><i /><i /></div>
              <div className="rr-book-footer">AN EDUCATIONAL REFLECTION WORKBOOK</div>
            </div>
            <figcaption>Illustrative cover artwork — not the actual PDF.</figcaption>
          </figure>
        </section>
        <div className="rr-wrap rr-autonomy">
          <span>Permission to make it yours.</span>
          <p>Skip a prompt. Adapt the language. Take a break. Seven days is a format, not a deadline.</p>
        </div>
        <section id="rr-inside" className="rr-wrap rr-section rr-section-grid" aria-labelledby="rr-inside-title">
          <div>
            <p className="rr-eyebrow">Inside the workbook</p>
            <h2 id="rr-inside-title">Not more to do.<br />A little room to notice.</h2>
            <p className="rr-description">A proposed rhythm of reflection, private notes, and small actions you can observe in everyday life. You decide what feels useful — and what doesn’t.</p>
            <p className="rr-detail-note">The owner reports a review-ready, 21-page PDF created separately. It is not attached to this preview or inspected here. The contents below are proposed until matched to that PDF.</p>
          </div>
          <ol className="rr-includes">
            <li><span className="rr-number" aria-hidden="true">01</span><div><strong>Seven daily reflection sections</strong><p>A simple structure to return to, without a required pace or completion target.</p></div></li>
            <li><span className="rr-number" aria-hidden="true">02</span><div><strong>Space for private notes</strong><p>Write for yourself. There is no requirement to share your responses.</p></div></li>
            <li><span className="rr-number" aria-hidden="true">03</span><div><strong>Small, observable actions</strong><p>Choose something modest to try or notice, rather than chasing an outcome.</p></div></li>
            <li><span className="rr-number" aria-hidden="true">04</span><div><strong>Choice built into the process</strong><p>Skip, adapt, or stop. You know your context better than a workbook does.</p></div></li>
          </ol>
        </section>
        <section className="rr-fit" aria-labelledby="rr-fit-title">
          <div className="rr-wrap">
            <div className="rr-fit-grid">
              <div>
                <p className="rr-eyebrow">A thoughtful fit</p>
                <h2 id="rr-fit-title">For reflection.<br />Not for fixing you.</h2>
                <ul>
                  <li>For adults who want self-directed, educational reflection.</li>
                  <li>For people who appreciate structure without pressure to disclose.</li>
                  <li>For different backgrounds, beliefs, and ways of making meaning.</li>
                </ul>
              </div>
              <div className="rr-boundary">
                <h3>Know the boundaries</h3>
                <p><strong>Not therapy, diagnosis, treatment, or crisis care.</strong> This workbook is not a replacement for professional support.</p>
                <p>It is not clinically validated. Evidence is limited; there is no promise of healing or any particular outcome.</p>
                <p>No single prompt fits every culture or lived experience. Adapt what you choose, leave what you don’t, and seek qualified support when needed.</p>
              </div>
            </div>
            <aside className="rr-safety" aria-labelledby="rr-safety-title">
              <h3 id="rr-safety-title">If you need support right now</h3>
              <p>In the U.S., call or text 988 for the 988 Suicide &amp; Crisis Lifeline, 24/7. Outside the U.S., use local crisis or emergency services. In immediate danger, call your local emergency number.</p>
              <div className="rr-crisis-links">
                <a href="tel:988" rel="noreferrer">Call 988</a>
                <a href="sms:988" rel="noreferrer">Text 988</a>
                <a href="https://988lifeline.org/" target="_blank" rel="noreferrer">988 Lifeline website (new tab)</a>
              </div>
            </aside>
          </div>
        </section>
        <section id="rr-pilot" className="rr-wrap rr-section rr-section-grid rr-pilot" aria-labelledby="rr-pilot-title">
          <div className="rr-price">
            <p className="rr-eyebrow">Proposed pilot offer</p>
            <h2 id="rr-pilot-title">A workbook.<br />Not a commitment.</h2>
            <div className="rr-price-value" ref={priceRef}>$19<span>USD · pilot price</span></div>
            <p>Proposed one-time purchase. Not a subscription.<br />The actual PDF and delivery need owner review.</p>
            <button className="rr-button" type="button" disabled>Checkout unavailable — review only</button>
            <p className="rr-detail-note">No payment is available or required now. Refund terms are pending owner/legal review; no refund guarantee is offered in this preview.</p>
          </div>
          <div id="rr-interest">
            <p className="rr-eyebrow">Local form preview</p>
            <h3>Interested in the pilot?</h3>
            <p className="rr-description">Try the interest form with a test email. This is local review only: nothing is sent, stored, or added to a real waitlist.</p>
            <form onSubmit={completePreview}>
              <label className="rr-label" htmlFor="rr-email">Test email address</label>
              <input
                className="rr-input" id="rr-email" type="email" required maxLength={254}
                autoComplete="off" value={email} aria-describedby="rr-form-privacy"
                onChange={(event) => setEmail(event.target.value)}
                onFocus={() => {
                  if (!interestStarted.current) {
                    interestStarted.current = true;
                    trackPreviewEvent('waitlist_start');
                  }
                }}
              />
              <label className="rr-consent" htmlFor="rr-consent">
                <input id="rr-consent" type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>I agree to receive email about the Reflective Reset Starter Kit pilot. No unrelated marketing.</span>
              </label>
              <p className="rr-form-note" id="rr-form-privacy">This consent is a preview only. We do not ask for or collect health details. Please do not use a personal email for this test. Read the <a href="https://www.mymentalhealthbuddy.com/privacy" target="_blank" rel="noreferrer">existing privacy policy (new tab)</a>; owner review of its applicability is pending.</p>
              <button className="rr-button" type="submit">Test interest form <span aria-hidden="true">↗</span></button>
              <div className="rr-confirmation" role="status" aria-live="polite">{confirmation}</div>
            </form>
          </div>
        </section>
        <section className="rr-wrap rr-access" aria-label="Accessibility and privacy">
          <div>
            <h3>Access matters</h3>
            <p>This preview supports keyboard navigation, visible focus, responsive layouts, zoom, and reduced-motion preferences, with colors designed for AA contrast. PDF screen-reader tagging and fillable fields are not yet verified and need owner review, alongside an accessible alternative.</p>
          </div>
          <div>
            <h3>Privacy, plainly</h3>
            <p>No health details are asked for or collected. This local preview has no live signup or delivery. The <a href="https://www.mymentalhealthbuddy.com/privacy" target="_blank" rel="noreferrer">existing platform privacy policy (new tab)</a> is provided for reference; its applicability to Positive Talk Space requires owner legal review.</p>
          </div>
        </section>
        <aside className="rr-owner" aria-labelledby="rr-owner-title">
          <div className="rr-wrap">
            <p className="rr-eyebrow">Workspace review · Not a public launch</p>
            <h2 id="rr-owner-title">Owner review only — launch checklist</h2>
            <p className="rr-owner-intro">Checkout must not activate until all five gates are complete. All five gates are pending. Complete these steps in order before considering publication. This panel cannot enable checkout, and no purchases are required now.</p>
            <ol className="rr-checklist">
              <li><div className="rr-gate"><strong>Security secret rotation</strong><span className="rr-pending">Pending</span></div><p>Rotate inherited or exposed credentials with the responsible owner. Verify old secrets are revoked before any public synchronization.</p></li>
              <li><div className="rr-gate"><strong>Session invalidation</strong><span className="rr-pending">Pending</span></div><p>Invalidate affected sessions after rotation and verify that authorized users must sign in again.</p></li>
              <li><div className="rr-gate"><strong>Legal review: privacy, refund terms, and claims</strong><span className="rr-pending">Pending</span></div><p>Confirm policy applicability, email consent, refund terms, and educational claims. Match the proposed contents to the actual PDF.</p></li>
              <li><div className="rr-gate"><strong>Delivery testing: actual PDF and accessible alternative</strong><span className="rr-pending">Pending</span></div><p>Test the separately created file, delivery flow, screen-reader tagging, and any fillable fields. Verify an accessible alternative before release.</p></li>
              <li><div className="rr-gate"><strong>Explicit human approval</strong><span className="rr-pending">Pending</span></div><p>Record the owner’s approval after all earlier gates pass. Review the final public page and payment setup separately before publication.</p></li>
            </ol>
            <p className="rr-owner-intro"><strong>Do not carry this owner panel into the public page.</strong> Anyone with preview access can see this checklist. Hiding it is not access control. Production needs an authenticated admin surface for launch approvals.</p>
          </div>
        </aside>
      </main>
      <footer className="rr-wrap rr-footer">
        <span>Positive Talk Space · Reflective Reset Starter Kit</span>
        <a href="#rr-top">Back to the top ↑</a>
      </footer>
    </div>
  );
}
