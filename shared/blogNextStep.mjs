export const BLOG_CRISIS_LINE =
  "In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911.";
export const BLOG_CRISIS_TEXT_LINE = "or text HOME to 741741";
export const BLOG_PRO_TRIAL_NOTE = "A card is required to start. Cancel anytime before the trial ends.";
export const BLOG_PRO_TRIAL_LABEL = "Try MMHB Pro free for 7 days";

export function blogProTrialEnabled(value = "") {
  return String(value || "").trim().toLowerCase() === "true";
}

export function freeLessonForSlug(slug = "") {
  const key = String(slug || "").toLowerCase();
  const parts = key.split("-").filter(Boolean);
  if (parts.includes("dbt") || parts.includes("tipp")) {
    return {
      href: "/learn/library/dbt-emotion-regulation/tipp-and-accepts",
      label: "Distress Tolerance: TIPP and ACCEPTS",
    };
  }
  if (parts.includes("cbt") || key.includes("thought-record")) {
    return {
      href: "/learn/library/cbt/cognitive-triangle",
      label: "The Cognitive Triangle",
    };
  }
  return {
    href: "/learn/library",
    label: "Wellness Library",
  };
}

export function proTrialUrlForSlug(slug = "") {
  const campaign = encodeURIComponent(String(slug || "").trim());
  return `/pricing?utm_source=mmhb_blog&utm_medium=blog&utm_campaign=${campaign}`;
}

export function blogCrisisHtml() {
  return `<noscript data-blog-crisis><p>${BLOG_CRISIS_LINE} Or text HOME to 741741.</p></noscript>`;
}

export function injectBlogCrisisHtml(html) {
  const source = String(html || "");
  if (source.includes("data-blog-crisis")) return source;
  if (source.includes("</body>")) return source.replace("</body>", `${blogCrisisHtml()}\n</body>`);
  return `${source}${blogCrisisHtml()}`;
}
