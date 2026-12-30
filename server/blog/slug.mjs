export function generateSlug(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .substring(0, 100) + "-" + Date.now().toString(36);
}

export function normalizeRequestedSlug(value) {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 100);
  return slug || "";
}

// Keep a post's slug once it has one. Title edits, approval, and publish
// must not mint a new URL for a post that already has a slug.
export function slugForExistingPost(existingSlug, title, requestedSlug) {
  const current = String(existingSlug || "").trim();
  if (current) return current;
  const requested = normalizeRequestedSlug(requestedSlug);
  if (requested) return requested;
  return generateSlug(title);
}

export function slugForNewPost(title, requestedSlug) {
  const requested = normalizeRequestedSlug(requestedSlug);
  if (requested) return requested;
  return generateSlug(title);
}
