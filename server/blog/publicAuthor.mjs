const FIXTURE_AUTHOR_NAMES = new Set([
  "test fixture user",
  "test user",
  "fixture user",
  "fixture",
]);

const SLUG_AUTHORS = {
  "privacy-safety-commitments": "MyMentalHealthBuddy Team",
  "gentle-daily-practice": "MyMentalHealthBuddy Team",
  "why-this-exists": "Maria Landa",
  "how-to-use-this-platform-gently": "MyMentalHealthBuddy Team",
  "welcome-to-genuine-love": "Maria Landa",
  "breathing-exercises-for-anxiety": "MyMentalHealthBuddy Team",
  "power-of-daily-gratitude": "MyMentalHealthBuddy Team",
  "mindful-mornings-intention": "MyMentalHealthBuddy Team",
  "understanding-self-care-beyond-bubble-baths": "MyMentalHealthBuddy Team",
};

export function isFixtureAuthorName(name) {
  return FIXTURE_AUTHOR_NAMES.has(String(name || "").trim().toLowerCase());
}

export function publicAuthorName({ slug, authorName, authorRole, systemAuthor } = {}) {
  if (systemAuthor || authorRole === "admin") return "MyMentalHealthBuddy";
  if (slug && SLUG_AUTHORS[slug]) return SLUG_AUTHORS[slug];
  if (isFixtureAuthorName(authorName)) return "MyMentalHealthBuddy Team";
  const trimmed = String(authorName || "").trim();
  if (trimmed.includes("@")) return "MyMentalHealthBuddy";
  return trimmed || "MyMentalHealthBuddy Team";
}

export function isPublicFixturePost(post = {}) {
  const title = String(post.title || "").toLowerCase();
  const slug = String(post.slug || "").toLowerCase();
  return (
    title.includes("test fixture") ||
    slug.includes("test-fixture") ||
    slug.startsWith("fixture-")
  );
}
