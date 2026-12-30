const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class BlogAuthorError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

// Token-admin sessions have no user id. blog_posts.author_id is required.
export async function resolveBlogAuthorId(sessionUserId, { query, env = process.env } = {}) {
  if (sessionUserId && UUID_RE.test(String(sessionUserId))) return String(sessionUserId);

  const configured = String(env.BLOG_SYSTEM_AUTHOR_ID || "").trim();
  if (configured) {
    if (!UUID_RE.test(configured)) {
      throw new BlogAuthorError("BLOG_SYSTEM_AUTHOR_ID must be an existing user id.");
    }
    const found = await query("SELECT id FROM users WHERE id = $1 LIMIT 1", [configured]);
    if (!found.rows?.[0]?.id) {
      throw new BlogAuthorError("BLOG_SYSTEM_AUTHOR_ID must be an existing user id.");
    }
    return found.rows[0].id;
  }

  const admin = await query(
    "SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC, id ASC LIMIT 1",
  );
  if (admin.rows?.[0]?.id) return admin.rows[0].id;

  throw new BlogAuthorError(
    "No blog author is available for this admin session. Set BLOG_SYSTEM_AUTHOR_ID to an existing user id, or create an admin user.",
  );
}

export function isSystemBlogAuthor({ authorId, systemAuthorId, authorRole } = {}) {
  if (systemAuthorId && authorId && String(authorId) === String(systemAuthorId)) return true;
  return authorRole === "admin";
}
