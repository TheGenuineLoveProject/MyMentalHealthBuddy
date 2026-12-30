import {
  BLOG_CRISIS_LINE,
  BLOG_CRISIS_TEXT_LINE,
  BLOG_PRO_TRIAL_LABEL,
  BLOG_PRO_TRIAL_NOTE,
  blogProTrialEnabled,
  freeLessonForSlug,
  proTrialUrlForSlug,
} from "@shared/blogNextStep.mjs";

const linkClass =
  "text-[var(--glp-sage-deep)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-sage-deep)] focus-visible:ring-offset-2 rounded";

export default function NextStep({ slug, showProTrial = blogProTrialEnabled(import.meta.env.VITE_BLOG_PRO_TRIAL_CTA) }) {
  const lesson = freeLessonForSlug(slug);
  return (
    <section
      className="mt-10 pt-8 border-t border-[rgba(143,191,159,0.25)]"
      data-testid="blog-next-step"
      aria-labelledby="blog-next-step-title"
    >
      <h2 id="blog-next-step-title" className="text-xl font-semibold text-[var(--glp-sage-deep)]">
        Next step
      </h2>
      <ol className="mt-4 space-y-4 text-[var(--glp-ink)]">
        <li>
          <p className="font-medium">Free lesson</p>
          <a className={linkClass} href={lesson.href} data-testid="blog-next-step-lesson">
            {lesson.label}
          </a>
        </li>
        {showProTrial ? (
          <li data-testid="blog-next-step-pro">
            <p>
              <a
                className="inline-flex items-center rounded-xl bg-[var(--glp-sage-deep)] px-5 py-3 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glp-sage-deep)] focus-visible:ring-offset-2"
                href={proTrialUrlForSlug(slug)}
                data-testid="blog-next-step-pro-link"
              >
                {BLOG_PRO_TRIAL_LABEL}
              </a>
            </p>
            <p className="mt-2 text-sm text-[var(--glp-ink)]">{BLOG_PRO_TRIAL_NOTE}</p>
          </li>
        ) : null}
      </ol>
      <p className="mt-6 text-sm text-[var(--glp-ink)]" data-testid="blog-next-step-crisis">
        {BLOG_CRISIS_LINE} {BLOG_CRISIS_TEXT_LINE}
      </p>
    </section>
  );
}
