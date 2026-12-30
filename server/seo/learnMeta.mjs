import { GUIDES, ARTICLES } from "../../client/src/content/learn.js";
import { TOPICS, BOOKS } from "../../client/src/content/library.js";

function clip(text, max = 158) {
  const value = String(text || "").replace(/\*+/g, "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export function publicOrigin() {
  const configured = String(process.env.CANONICAL_HOST || "").trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `https://${configured || "www.mymentalhealthbuddy.com"}`;
}

function page(path, title, description) {
  return {
    title,
    description: clip(description),
    canonical: `${publicOrigin()}${path}`,
    robots: "index, follow",
  };
}

const LEARN_META = new Map();

LEARN_META.set("/learn", page(
  "/learn",
  "Learn and Grow | MyMentalHealthBuddy",
  "Guides, articles, the Wellness Library, downloadable guides, and recommended books for educational self-reflection.",
));
LEARN_META.set("/learn/guides", page(
  "/learn/guides",
  "Healing Guides | MyMentalHealthBuddy",
  GUIDES.map((guide) => guide.description).filter(Boolean).join(" "),
));
LEARN_META.set("/learn/articles", page(
  "/learn/articles",
  "Wellness Articles | MyMentalHealthBuddy",
  ARTICLES.map((article) => article.excerpt).filter(Boolean).join(" "),
));
LEARN_META.set("/learn/library", page(
  "/learn/library",
  "Wellness Library | MyMentalHealthBuddy",
  "Free, plain-language lessons on stress, thinking patterns, emotions, self-compassion, and meaning. Every lesson shows how strong the evidence is and lists its sources.",
));
LEARN_META.set("/learn/downloads", page(
  "/learn/downloads",
  "Free Downloadable Guides | MyMentalHealthBuddy",
  "Free printable PDF slide guides on stress, the window of tolerance, and unhooking from overthinking. Educational, no sign-up needed.",
));
LEARN_META.set("/learn/courses", page(
  "/learn/courses",
  "Course Catalog | MyMentalHealthBuddy",
  "Explore micro-courses on self-love, emotional regulation, boundaries, and mindfulness.",
));
LEARN_META.set("/books", page(
  "/books",
  "Recommended Books | MyMentalHealthBuddy",
  `${BOOKS.length} well-regarded books on stress, CBT, DBT, ACT, trauma, self-compassion, philosophy, and meaning. Plain links, not affiliate links.`,
));

for (const guide of GUIDES) {
  LEARN_META.set(`/learn/guides/${guide.slug}`, page(
    `/learn/guides/${guide.slug}`,
    `${guide.title} | Healing Guides | MyMentalHealthBuddy`,
    guide.description,
  ));
}

for (const article of ARTICLES) {
  LEARN_META.set(`/learn/articles/${article.slug}`, page(
    `/learn/articles/${article.slug}`,
    `${article.title} | Wellness Articles | MyMentalHealthBuddy`,
    article.excerpt,
  ));
}

for (const topic of TOPICS) {
  LEARN_META.set(`/learn/library/${topic.slug}`, page(
    `/learn/library/${topic.slug}`,
    `${topic.title} | Wellness Library | MyMentalHealthBuddy`,
    topic.blurb,
  ));
  for (const concept of topic.concepts || []) {
    LEARN_META.set(`/learn/library/${topic.slug}/${concept.slug}`, page(
      `/learn/library/${topic.slug}/${concept.slug}`,
      `${concept.title} | ${topic.title} | MyMentalHealthBuddy`,
      [concept.summary, concept.explanation, concept.evidenceSummary].find((text) => String(text || "").trim().length > 40) || concept.summary,
    ));
  }
}

export function learnMetaForPath(pathname) {
  return LEARN_META.get(pathname) || null;
}

export function learnAndBookPaths() {
  return [...LEARN_META.keys()];
}
