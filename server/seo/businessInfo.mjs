/** Static business facts for reviewers that read the initial HTML. */

export const BUSINESS_INFO_PATHS = new Set(["/", "/pricing"]);

export const BUSINESS_INFO_HTML = `<section data-business-info>
<h2>MyMentalHealthBuddy</h2>
<p>MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC.</p>
<h2>Plans</h2>
<ul>
<li>Free costs $0.</li>
<li>Pro: $12.99/month, or $79.99/year. New Pro members get a 7-day free trial, cancel anytime before it ends. A card is required to start the free trial. 7-day free trial, then $12.99/mo or $79.99/yr, renews until cancelled, cancel online anytime in Account &gt; Billing.</li>
<li>Elite: $29.99/month, coming soon and not available to buy yet.</li>
</ul>
<p>Your first payment for a paid plan is covered by a 30-day money-back guarantee. You can cancel a subscription at any time, online, without contacting anyone, in Account &gt; Billing. If you cancel, paid access continues until the end of the current paid period. Canceling stops future charges and does not by itself refund a charge you already paid.</p>
<p><a href="/terms">Terms of Use</a> · <a href="/privacy">Privacy Policy</a> · <a href="/refund">Refund Policy</a></p>
<p>Contact: <a href="mailto:positivetalkspace@gmail.com">positivetalkspace@gmail.com</a></p>
<p>MyMentalHealthBuddy is an educational and self-help wellness tool, not therapy, medical care, or crisis support. In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line).</p>
</section>`;

export function businessInfoForPath(pathname) {
  return BUSINESS_INFO_PATHS.has(pathname) ? BUSINESS_INFO_HTML : "";
}
